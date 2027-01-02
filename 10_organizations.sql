-- Organizations. Run this in the Supabase SQL Editor after files 01 to 09.
--   * Every workspace belongs to an organization.
--   * An organization's admins are Owners of all its workspaces, including ones
--     that other people create. The rules for workspaces then cover the rest.
--   * Anyone who joins a workspace becomes a member of its organization.
-- Existing workspaces are put in an organization run by their owner. It keeps
-- your data and is safe to run again. If you re-run file 05, 06 or 08, run this
-- file again afterwards.

BEGIN;

-- 1. Tables ----------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.organizations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 100),
  -- Settings and custom roles that new workspaces start with
  defaults jsonb,
  "createdAt" timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.organization_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "organizationId" uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  "userId" uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'member' CHECK (role IN ('admin', 'member')),
  "createdAt" timestamptz NOT NULL DEFAULT now(),
  UNIQUE ("organizationId", "userId")
);
CREATE INDEX IF NOT EXISTS organization_members_user ON public.organization_members ("userId");

ALTER TABLE public.teams ADD COLUMN IF NOT EXISTS "organizationId" uuid REFERENCES public.organizations(id);
CREATE INDEX IF NOT EXISTS teams_organization ON public.teams ("organizationId");

-- 2. Who belongs where -------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.get_user_organizations()
RETURNS SETOF uuid
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT "organizationId" FROM public.organization_members WHERE "userId" = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.is_organization_admin(o_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.organization_members
    WHERE "organizationId" = o_id AND "userId" = auth.uid() AND role = 'admin'
  );
$$;

-- Admins also see members who are not in any workspace right now
CREATE OR REPLACE FUNCTION public.administers(u_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.organization_members mine
    JOIN public.organization_members theirs ON theirs."organizationId" = mine."organizationId"
    WHERE mine."userId" = auth.uid() AND mine.role = 'admin' AND theirs."userId" = u_id
  );
$$;

REVOKE EXECUTE ON FUNCTION public.get_user_organizations(), public.is_organization_admin(uuid), public.administers(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_user_organizations(), public.is_organization_admin(uuid), public.administers(uuid) TO authenticated;

-- 3. Workspaces ------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.set_team_organization()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF auth.uid() IS NULL THEN -- the SQL Editor
    RETURN new;
  END IF;
  IF TG_OP = 'UPDATE' THEN
    IF new."organizationId" IS DISTINCT FROM old."organizationId" THEN
      RAISE EXCEPTION 'A workspace can''t be moved to another organization.';
    END IF;
    RETURN new;
  END IF;

  IF new."organizationId" IS NULL THEN
    SELECT "organizationId" INTO new."organizationId" FROM public.organization_members
    WHERE "userId" = auth.uid() ORDER BY role = 'admin' DESC, "createdAt", id LIMIT 1;
  ELSIF new."organizationId" NOT IN (SELECT public.get_user_organizations()) THEN
    RAISE EXCEPTION 'You are not in this organization.';
  END IF;
  IF new."organizationId" IS NULL THEN
    new."organizationId" := public.create_organization(new.name);
  END IF;
  RETURN new;
END;
$$;

-- Creator and admins become Owners, and the organization's defaults are applied
CREATE OR REPLACE FUNCTION public.fill_team()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_defaults jsonb;
BEGIN
  IF new."organizationId" IS NULL THEN
    RETURN NULL;
  END IF;

  INSERT INTO public.organization_members ("organizationId", "userId")
    SELECT new."organizationId", m."userId" FROM public.team_members m
    JOIN public.users u ON u.id = m."userId" WHERE m."teamId" = new.id
    ON CONFLICT DO NOTHING;
  UPDATE public.team_members m SET role = 'owner'
    FROM public.organization_members o
    WHERE m."teamId" = new.id AND o."organizationId" = new."organizationId" AND o."userId" = m."userId"
      AND o.role = 'admin' AND m.role IS DISTINCT FROM 'owner';
  INSERT INTO public.team_members ("teamId", "userId", role)
    SELECT new.id, o."userId", 'owner' FROM public.organization_members o
    WHERE o."organizationId" = new."organizationId"
      AND (o.role = 'admin' OR (TG_OP = 'INSERT' AND o."userId" = auth.uid()));

  IF TG_OP = 'INSERT' THEN
    SELECT defaults INTO v_defaults FROM public.organizations WHERE id = new."organizationId";
    IF v_defaults IS NOT NULL THEN
      PERFORM public.apply_workspace_settings(new.id, v_defaults);
    END IF;
  END IF;
  RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION public.apply_workspace_settings(p_team_id uuid, p_from jsonb)
RETURNS void
LANGUAGE sql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  INSERT INTO public.settings (type, data, "teamId")
    SELECT 'workspace', p_from -> 'settings', p_team_id WHERE jsonb_typeof(p_from -> 'settings') = 'object'
    ON CONFLICT ("teamId") DO UPDATE SET data = EXCLUDED.data;
  INSERT INTO public.roles (name, permissions, "teamId")
    SELECT r ->> 'name', r -> 'permissions', p_team_id FROM jsonb_array_elements(p_from -> 'roles') r
    ON CONFLICT ("teamId", lower(name)) DO UPDATE SET permissions = EXCLUDED.permissions;
$$;

-- Keeps workspace members in step with the organization
CREATE OR REPLACE FUNCTION public.guard_team_member()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_admin boolean;
  v_row public.team_members := CASE WHEN TG_OP = 'INSERT' THEN new ELSE old END;
BEGIN
  -- While a whole workspace or person is being deleted, this finds nothing
  SELECT EXISTS (
    SELECT 1 FROM public.teams t
    JOIN public.organization_members o ON o."organizationId" = t."organizationId" AND o.role = 'admin'
    JOIN public.users u ON u.id = o."userId"
    WHERE t.id = v_row."teamId" AND o."userId" = v_row."userId"
  ) INTO v_admin;

  IF TG_OP = 'INSERT' THEN
    IF EXISTS (SELECT 1 FROM public.team_members WHERE "teamId" = new."teamId" AND "userId" = new."userId") THEN
      RETURN NULL; -- already in the workspace
    END IF;
    IF v_admin THEN
      new.role := 'owner';
    END IF;
    RETURN new;
  END IF;

  IF v_admin AND (TG_OP = 'DELETE' OR new.role IS DISTINCT FROM 'owner'
      OR new."teamId" <> old."teamId" OR new."userId" <> old."userId") THEN
    RAISE EXCEPTION 'This person is an admin of the organization, so they are an Owner of every workspace. Change that on the Organization page first.';
  END IF;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN old ELSE new END;
END;
$$;

CREATE OR REPLACE FUNCTION public.join_organization()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  INSERT INTO public.organization_members ("organizationId", "userId")
    SELECT t."organizationId", new."userId" FROM public.teams t
    WHERE t.id = new."teamId" AND t."organizationId" IS NOT NULL
      AND EXISTS (SELECT 1 FROM public.users u WHERE u.id = new."userId")
    ON CONFLICT DO NOTHING;
  RETURN NULL;
END;
$$;

-- 4. Organization members -----------------------------------------------------------

CREATE OR REPLACE FUNCTION public.guard_organization_member()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND (new."organizationId" <> old."organizationId" OR new."userId" <> old."userId") THEN
    RAISE EXCEPTION 'Only the role can be changed.';
  END IF;
  IF old.role = 'admin' AND (TG_OP = 'DELETE' OR new.role <> 'admin')
    AND EXISTS (SELECT 1 FROM public.users WHERE id = old."userId") THEN
    -- One change at a time, so two admins can't remove each other together
    PERFORM 1 FROM public.organizations WHERE id = old."organizationId" FOR UPDATE;
    IF FOUND AND NOT EXISTS (
      SELECT 1 FROM public.organization_members
      WHERE "organizationId" = old."organizationId" AND role = 'admin' AND id <> old.id
    ) THEN
      RAISE EXCEPTION 'An organization needs at least one admin. Make someone else an admin first.';
    END IF;
  END IF;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN old ELSE new END;
END;
$$;

CREATE OR REPLACE FUNCTION public.sync_organization_member()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM public.team_members WHERE "userId" = old."userId"
      AND "teamId" IN (SELECT id FROM public.teams WHERE "organizationId" = old."organizationId");
    DELETE FROM public.workspace_invites i USING public.users u
      WHERE u.id = old."userId" AND i.email = lower(u.email)
        AND i."teamId" IN (SELECT id FROM public.teams WHERE "organizationId" = old."organizationId");
  ELSIF new.role = 'admin' THEN
    UPDATE public.team_members SET role = 'owner' WHERE "userId" = new."userId" AND role IS DISTINCT FROM 'owner'
      AND "teamId" IN (SELECT id FROM public.teams WHERE "organizationId" = new."organizationId");
    INSERT INTO public.team_members ("teamId", "userId", role)
      SELECT t.id, new."userId", 'owner' FROM public.teams t WHERE t."organizationId" = new."organizationId";
  ELSIF TG_OP = 'UPDATE' AND old.role = 'admin' THEN
    UPDATE public.team_members SET role = 'member' WHERE "userId" = new."userId" AND role = 'owner'
      AND "teamId" IN (SELECT id FROM public.teams WHERE "organizationId" = new."organizationId");
  END IF;
  RETURN NULL;
END;
$$;

-- 5. What the app calls -----------------------------------------------------------

-- Returns the organization this person already runs, if there is one
CREATE OR REPLACE FUNCTION public.create_organization(p_name text)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_id uuid;
  v_email text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sign in first.';
  END IF;
  IF length(trim(coalesce(p_name, ''))) NOT BETWEEN 1 AND 100 THEN
    RAISE EXCEPTION 'Enter a name of up to 100 characters.';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtext('create_organization' || auth.uid()::text));
  SELECT "organizationId" INTO v_id FROM public.organization_members
    WHERE "userId" = auth.uid() AND role = 'admin' ORDER BY "createdAt", id LIMIT 1;
  IF v_id IS NOT NULL THEN
    RETURN v_id;
  END IF;

  SELECT lower(email) INTO v_email FROM auth.users WHERE id = auth.uid();
  INSERT INTO public.users (id, email, "displayName", role)
    VALUES (auth.uid(), v_email, split_part(v_email, '@', 1), 'user') ON CONFLICT (id) DO NOTHING;
  INSERT INTO public.organizations (name) VALUES (trim(p_name)) RETURNING id INTO v_id;
  INSERT INTO public.organization_members ("organizationId", "userId", role) VALUES (v_id, auth.uid(), 'admin');
  RETURN v_id;
END;
$$;

-- Copies one workspace's settings and custom roles to all others, and to new ones.
-- Returns how many other workspaces were changed.
CREATE OR REPLACE FUNCTION public.share_workspace_settings(p_team_id uuid)
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_org uuid := (SELECT "organizationId" FROM public.teams WHERE id = p_team_id);
  v_from jsonb;
  v_team uuid;
  v_count integer := 0;
BEGIN
  IF v_org IS NULL OR NOT public.is_organization_admin(v_org) THEN
    RAISE EXCEPTION 'Only an admin of the organization can do this.';
  END IF;
  v_from := jsonb_build_object(
    'settings', (SELECT data FROM public.settings WHERE "teamId" = p_team_id),
    'roles', (SELECT coalesce(jsonb_agg(jsonb_build_object('name', name, 'permissions', permissions)), '[]')
              FROM public.roles WHERE "teamId" = p_team_id));
  UPDATE public.organizations SET defaults = v_from WHERE id = v_org;
  FOR v_team IN SELECT id FROM public.teams WHERE "organizationId" = v_org AND id <> p_team_id LOOP
    PERFORM public.apply_workspace_settings(v_team, v_from);
    v_count := v_count + 1;
  END LOOP;
  RETURN v_count;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.create_organization(text), public.share_workspace_settings(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_organization(text), public.share_workspace_settings(uuid) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.apply_workspace_settings(uuid, jsonb) FROM PUBLIC, anon, authenticated;

-- 6. Triggers ---------------------------------------------------------------------

DROP TRIGGER IF EXISTS set_team_organization ON public.teams;
CREATE TRIGGER set_team_organization BEFORE INSERT OR UPDATE ON public.teams
  FOR EACH ROW EXECUTE FUNCTION public.set_team_organization();
DROP TRIGGER IF EXISTS fill_team ON public.teams;
CREATE TRIGGER fill_team AFTER INSERT OR UPDATE OF "organizationId" ON public.teams
  FOR EACH ROW EXECUTE FUNCTION public.fill_team();
DROP TRIGGER IF EXISTS guard_team_member ON public.team_members;
CREATE TRIGGER guard_team_member BEFORE INSERT OR UPDATE OR DELETE ON public.team_members
  FOR EACH ROW EXECUTE FUNCTION public.guard_team_member();
DROP TRIGGER IF EXISTS join_organization ON public.team_members;
CREATE TRIGGER join_organization AFTER INSERT ON public.team_members
  FOR EACH ROW EXECUTE FUNCTION public.join_organization();
DROP TRIGGER IF EXISTS guard_organization_member ON public.organization_members;
CREATE TRIGGER guard_organization_member BEFORE UPDATE OR DELETE ON public.organization_members
  FOR EACH ROW EXECUTE FUNCTION public.guard_organization_member();
DROP TRIGGER IF EXISTS sync_organization_member ON public.organization_members;
CREATE TRIGGER sync_organization_member AFTER INSERT OR UPDATE OR DELETE ON public.organization_members
  FOR EACH ROW EXECUTE FUNCTION public.sync_organization_member();

-- 7. Access rules -----------------------------------------------------------------

ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organization_members ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.organizations, public.organization_members FROM PUBLIC, anon, authenticated;
GRANT SELECT, UPDATE (name) ON public.organizations TO authenticated;
GRANT SELECT, UPDATE (role), DELETE ON public.organization_members TO authenticated;

DROP POLICY IF EXISTS "Organizations Select" ON public.organizations;
CREATE POLICY "Organizations Select" ON public.organizations FOR SELECT TO authenticated
  USING (id IN (SELECT public.get_user_organizations()));
DROP POLICY IF EXISTS "Organizations Update" ON public.organizations;
CREATE POLICY "Organizations Update" ON public.organizations FOR UPDATE TO authenticated
  USING (public.is_organization_admin(id)) WITH CHECK (public.is_organization_admin(id));
DROP POLICY IF EXISTS "Organization Members Select" ON public.organization_members;
CREATE POLICY "Organization Members Select" ON public.organization_members FOR SELECT TO authenticated
  USING ("userId" = auth.uid() OR public.is_organization_admin("organizationId"));
DROP POLICY IF EXISTS "Organization Members Update" ON public.organization_members;
CREATE POLICY "Organization Members Update" ON public.organization_members FOR UPDATE TO authenticated
  USING (public.is_organization_admin("organizationId"));
DROP POLICY IF EXISTS "Organization Members Delete" ON public.organization_members;
CREATE POLICY "Organization Members Delete" ON public.organization_members FOR DELETE TO authenticated
  USING (public.is_organization_admin("organizationId"));

DROP POLICY IF EXISTS "Users Select" ON public.users;
CREATE POLICY "Users Select" ON public.users FOR SELECT TO authenticated
  USING (id = auth.uid() OR public.shares_team_with(id) OR public.administers(id));

-- Two-step sign-in, as in file 09
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['organizations', 'organization_members'] LOOP
    EXECUTE format('DROP POLICY IF EXISTS "Two-step sign-in" ON public.%I', t);
    EXECUTE format('CREATE POLICY "Two-step sign-in" ON public.%I AS RESTRICTIVE FOR ALL TO authenticated USING ((SELECT public.two_step_ok())) WITH CHECK ((SELECT public.two_step_ok()))', t);
    EXECUTE format('DROP TRIGGER IF EXISTS require_two_step ON public.%I', t);
    EXECUTE format('CREATE TRIGGER require_two_step BEFORE INSERT OR UPDATE OR DELETE ON public.%I FOR EACH STATEMENT EXECUTE FUNCTION public.require_two_step()', t);
  END LOOP;
END $$;

-- 8. Audit log --------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.audit_organization_change()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_member boolean := TG_TABLE_NAME = 'organization_members';
  was jsonb := CASE WHEN TG_OP <> 'INSERT' THEN to_jsonb(old) END;
  is_now jsonb := CASE WHEN TG_OP <> 'DELETE' THEN to_jsonb(new) END;
  row_data jsonb := coalesce(is_now, was);
  info jsonb;
BEGIN
  IF was = is_now THEN
    RETURN NULL;
  END IF;
  info := jsonb_strip_nulls(jsonb_build_object(
    'organizationId', CASE WHEN v_member THEN row_data -> 'organizationId' ELSE row_data -> 'id' END,
    'name', row_data -> 'name',
    'role', row_data -> 'role',
    'email', (SELECT u.email FROM public.users u WHERE u.id::text = row_data ->> 'userId')));
  IF TG_OP = 'UPDATE' THEN
    info := info || (
      SELECT jsonb_build_object('changed', jsonb_agg(k))
        || coalesce(jsonb_object_agg(k, jsonb_build_object('from', was -> k, 'to', is_now -> k)) FILTER (WHERE k IN ('name', 'role')), '{}')
      FROM jsonb_object_keys(is_now) k WHERE is_now -> k IS DISTINCT FROM was -> k);
  END IF;
  PERFORM public.audit_append(NULL,
    CASE WHEN v_member
      THEN 'ORGANIZATION_MEMBER_' || CASE TG_OP WHEN 'INSERT' THEN 'ADDED' WHEN 'DELETE' THEN 'REMOVED' ELSE 'ROLE_UPDATED' END
      ELSE 'ORGANIZATION_' || CASE TG_OP WHEN 'INSERT' THEN 'CREATED' WHEN 'DELETE' THEN 'DELETED' ELSE 'UPDATED' END END,
    'access_control', CASE TG_OP WHEN 'INSERT' THEN 'info' ELSE 'warn' END,
    'organization', row_data ->> 'id', info, NULL, 'database');
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS audit_change ON public.organizations;
CREATE TRIGGER audit_change AFTER INSERT OR UPDATE OR DELETE ON public.organizations
  FOR EACH ROW EXECUTE FUNCTION public.audit_organization_change();
DROP TRIGGER IF EXISTS audit_change ON public.organization_members;
CREATE TRIGGER audit_change AFTER INSERT OR UPDATE OR DELETE ON public.organization_members
  FOR EACH ROW EXECUTE FUNCTION public.audit_organization_change();

-- Organization entries are only for its own admins
DROP POLICY IF EXISTS "Audit Select" ON public.audit_logs;
CREATE POLICY "Audit Select" ON public.audit_logs FOR SELECT TO authenticated USING (
  "actorId" = auth.uid()
  OR EXISTS (SELECT 1 FROM public.team_members m
             WHERE m."teamId" = audit_logs."teamId" AND m."userId" = auth.uid() AND m.role = 'owner')
  OR CASE WHEN "resourceType" = 'organization'
       THEN public.is_organization_admin((details ->> 'organizationId')::uuid)
       ELSE "teamId" IS NULL AND (public.owns_team_with("actorId") OR public.administers("actorId")) END
);

CREATE OR REPLACE FUNCTION public.security_status()
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'log', public.verify_audit_log(),
    'logLocked', (SELECT count(*) = 2 FROM pg_trigger
      WHERE tgrelid = 'public.audit_logs'::regclass AND tgname IN ('audit_no_change', 'audit_no_truncate') AND tgenabled <> 'D'),
    'tablesNotRecorded', (SELECT coalesce(jsonb_agg(t ORDER BY t), '[]') FROM unnest(ARRAY[
        'teams', 'team_members', 'workspace_invites', 'projects', 'releases', 'testCases', 'defects', 'roles', 'settings', 'users',
        'organizations', 'organization_members']) t
      WHERE NOT EXISTS (SELECT 1 FROM pg_trigger g JOIN pg_class c ON c.oid = g.tgrelid
        WHERE c.relnamespace = 'public'::regnamespace AND c.relname = t AND g.tgname = 'audit_change' AND g.tgenabled <> 'D')),
    'tablesWithoutRules', (SELECT coalesce(jsonb_agg(c.relname ORDER BY c.relname), '[]') FROM pg_class c
      WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r', 'p') AND NOT c.relrowsecurity)
  );
$$;

-- 9. Deleting your account ----------------------------------------------------------
-- As in file 08, and an organization must not be left without an admin.

CREATE OR REPLACE FUNCTION public.delete_my_account()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_email text;
  v_names text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sign in first.';
  END IF;

  SELECT string_agg(t.name, ', ' ORDER BY t.name) INTO v_names
  FROM public.teams t
  WHERE EXISTS (SELECT 1 FROM public.team_members m WHERE m."teamId" = t.id AND m."userId" = v_uid AND m.role = 'owner')
    AND NOT EXISTS (SELECT 1 FROM public.team_members m WHERE m."teamId" = t.id AND m."userId" <> v_uid AND m.role = 'owner');
  IF v_names IS NOT NULL THEN
    RAISE EXCEPTION 'You are the only owner of: %. Make someone else an owner or delete the workspace first.', v_names;
  END IF;

  SELECT string_agg(o.name, ', ' ORDER BY o.name) INTO v_names
  FROM public.organizations o
  WHERE EXISTS (SELECT 1 FROM public.organization_members m WHERE m."organizationId" = o.id AND m."userId" = v_uid AND m.role = 'admin')
    AND NOT EXISTS (SELECT 1 FROM public.organization_members m WHERE m."organizationId" = o.id AND m."userId" <> v_uid AND m.role = 'admin')
    AND (EXISTS (SELECT 1 FROM public.organization_members m WHERE m."organizationId" = o.id AND m."userId" <> v_uid)
      OR EXISTS (SELECT 1 FROM public.teams t WHERE t."organizationId" = o.id));
  IF v_names IS NOT NULL THEN
    RAISE EXCEPTION 'You are the only admin of: %. Make someone else an admin first.', v_names;
  END IF;

  SELECT lower(email) INTO v_email FROM auth.users WHERE id = v_uid;

  UPDATE public."testCases" SET "assignedTo" = NULL WHERE lower("assignedTo"::text) IN (v_uid::text, v_email)
    AND "releaseId" IN (SELECT r.id FROM public.releases r JOIN public.projects p ON p.id = r."projectId" WHERE p."teamId" IN (SELECT public.get_user_teams()));
  UPDATE public.defects SET "assignedTo" = NULL WHERE lower("assignedTo"::text) IN (v_uid::text, v_email)
    AND "releaseId" IN (SELECT r.id FROM public.releases r JOIN public.projects p ON p.id = r."projectId" WHERE p."teamId" IN (SELECT public.get_user_teams()));
  DELETE FROM public.workspace_invites WHERE lower(email) = v_email;
  -- Organizations with nobody and nothing else in them
  DELETE FROM public.organizations o
    WHERE EXISTS (SELECT 1 FROM public.organization_members m WHERE m."organizationId" = o.id AND m."userId" = v_uid AND m.role = 'admin')
      AND NOT EXISTS (SELECT 1 FROM public.organization_members m WHERE m."organizationId" = o.id AND m."userId" <> v_uid)
      AND NOT EXISTS (SELECT 1 FROM public.teams t WHERE t."organizationId" = o.id);
  DELETE FROM public.organization_members WHERE "userId" = v_uid;
  DELETE FROM public.team_members WHERE "userId" = v_uid;
  DELETE FROM public.users WHERE id = v_uid;
  DELETE FROM auth.users WHERE id = v_uid;
END;
$$;

-- 10. Put existing workspaces in an organization ---------------------------------------
-- It is run by the workspace's owner. If there are several, by the one who owns most,
-- and then by the one with the oldest account.

DO $$
DECLARE
  t record;
  v_owner uuid;
  v_org uuid;
BEGIN
  FOR t IN SELECT id, name FROM public.teams WHERE "organizationId" IS NULL ORDER BY name, id LOOP
    v_org := NULL;
    SELECT m."userId" INTO v_owner FROM public.team_members m
      JOIN public.users u ON u.id = m."userId"
      LEFT JOIN auth.users a ON a.id = m."userId"
      WHERE m."teamId" = t.id AND m.role = 'owner'
      ORDER BY (SELECT count(*) FROM public.team_members x WHERE x."userId" = m."userId" AND x.role = 'owner') DESC, a.created_at, m."userId"
      LIMIT 1;
    IF v_owner IS NOT NULL THEN
      SELECT "organizationId" INTO v_org FROM public.organization_members
        WHERE "userId" = v_owner AND role = 'admin' ORDER BY "createdAt", id LIMIT 1;
    END IF;
    IF v_org IS NULL THEN
      INSERT INTO public.organizations (name)
        SELECT left(coalesce((SELECT coalesce(nullif(trim(u."displayName"), ''), split_part(u.email, '@', 1)) || '''s Organization'
          FROM public.users u WHERE u.id = v_owner), nullif(trim(t.name), ''), 'Organization'), 100)
        RETURNING id INTO v_org;
      IF v_owner IS NOT NULL THEN
        INSERT INTO public.organization_members ("organizationId", "userId", role) VALUES (v_org, v_owner, 'admin');
      END IF;
    END IF;
    UPDATE public.teams SET "organizationId" = v_org WHERE id = t.id;
  END LOOP;
END $$;

COMMIT;

-- Each organization with its admins and number of workspaces
SELECT o.name AS organization,
  (SELECT string_agg(u.email, ', ') FROM public.organization_members m JOIN public.users u ON u.id = m."userId"
    WHERE m."organizationId" = o.id AND m.role = 'admin') AS admins,
  (SELECT count(*) FROM public.teams t WHERE t."organizationId" = o.id) AS workspaces
FROM public.organizations o ORDER BY o.name;
