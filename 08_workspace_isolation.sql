-- Workspace isolation. Run this in the Supabase SQL Editor after files 01 to 07.
--   1. Each workspace gets its own roles and settings
--   2. People can really delete their account
--   3. Uploaded images are private to the workspace they belong to
-- It keeps your data and is safe to run again. If you re-run file 02 or 05, run
-- this file again straight afterwards, because they restore the old shared rules.

BEGIN;

-- 1. Roles and settings for each workspace --------------------------------------

ALTER TABLE public.roles ADD COLUMN IF NOT EXISTS "teamId" uuid REFERENCES public.teams(id) ON DELETE CASCADE;
ALTER TABLE public.settings ADD COLUMN IF NOT EXISTS "teamId" uuid REFERENCES public.teams(id) ON DELETE CASCADE;

-- Names only need to be unique inside a workspace now
DO $$
DECLARE
  c record;
BEGIN
  FOR c IN SELECT conname, conrelid::regclass AS tbl FROM pg_constraint
    WHERE contype = 'u' AND conrelid IN ('public.roles'::regclass, 'public.settings'::regclass)
  LOOP
    EXECUTE format('ALTER TABLE %s DROP CONSTRAINT %I', c.tbl, c.conname);
  END LOOP;
END $$;
CREATE UNIQUE INDEX IF NOT EXISTS roles_team_name ON public.roles ("teamId", lower(name));
CREATE UNIQUE INDEX IF NOT EXISTS settings_team ON public.settings ("teamId");
CREATE UNIQUE INDEX IF NOT EXISTS settings_shared_type ON public.settings (type) WHERE "teamId" IS NULL;

-- Give every workspace its own copy of the shared custom roles and settings
INSERT INTO public.roles (name, permissions, "teamId")
  SELECT r.name, r.permissions, t.id FROM public.roles r CROSS JOIN public.teams t
  WHERE r."teamId" IS NULL AND lower(r.name) NOT IN ('owner', 'member', 'viewer', 'admin', 'user', 'manager')
  ON CONFLICT DO NOTHING;
DELETE FROM public.roles
  WHERE "teamId" IS NULL AND lower(name) NOT IN ('owner', 'member', 'viewer', 'admin', 'user', 'manager');
INSERT INTO public.settings (type, data, "teamId")
  SELECT 'workspace', s.data - 'archivedWorkspaces' - 'archivedProjects' - 'archivedReleases', t.id
  FROM public.settings s CROSS JOIN public.teams t
  WHERE s."teamId" IS NULL AND s.type = 'global'
  ON CONFLICT DO NOTHING;

-- A custom role can't pass itself off as a built-in one
ALTER TABLE public.roles DROP CONSTRAINT IF EXISTS roles_reserved_names;
ALTER TABLE public.roles ADD CONSTRAINT roles_reserved_names CHECK (
  "teamId" IS NULL OR lower(trim(name)) NOT IN ('', 'owner', 'member', 'viewer', 'admin', 'super_admin', 'user', 'manager'));

CREATE OR REPLACE FUNCTION public.can_view_in_team(t_id uuid, perm text)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.team_members m
    LEFT JOIN public.roles r
      ON (r."teamId" = m."teamId" OR r."teamId" IS NULL) AND lower(r.name) = lower(m.role) AND lower(m.role) NOT IN ('owner', 'member', 'viewer')
    WHERE m."teamId" = t_id AND m."userId" = auth.uid()
      AND coalesce(r.permissions ->> perm, 'true') <> 'false'
  );
$$;

CREATE OR REPLACE FUNCTION public.can_manage_team_settings(t_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.team_members m
    LEFT JOIN public.roles r
      ON (r."teamId" = m."teamId" OR r."teamId" IS NULL) AND lower(r.name) = lower(m.role) AND lower(m.role) NOT IN ('owner', 'member', 'viewer')
    WHERE m."teamId" = t_id AND m."userId" = auth.uid()
      AND (m.role = 'owner' OR r.permissions ->> 'manageSettings' = 'true')
  );
$$;

DO $$
DECLARE
  pol record;
BEGIN
  FOR pol IN SELECT policyname, tablename FROM pg_policies
    WHERE schemaname = 'public' AND tablename IN ('roles', 'settings')
  LOOP
    EXECUTE format('DROP POLICY %I ON public.%I', pol.policyname, pol.tablename);
  END LOOP;
END $$;
DROP FUNCTION IF EXISTS public.can_manage_settings();

-- Rows without a workspace are read-only defaults
CREATE POLICY "Roles Select" ON public.roles FOR SELECT TO authenticated
  USING ("teamId" IS NULL OR "teamId" IN (SELECT public.get_user_teams()));
CREATE POLICY "Roles Manage" ON public.roles FOR ALL TO authenticated
  USING (public.can_manage_team_settings("teamId")) WITH CHECK (public.can_manage_team_settings("teamId"));
CREATE POLICY "Settings Select" ON public.settings FOR SELECT TO authenticated
  USING ("teamId" IS NULL OR "teamId" IN (SELECT public.get_user_teams()));
CREATE POLICY "Settings Manage" ON public.settings FOR ALL TO authenticated
  USING (public.can_manage_team_settings("teamId")) WITH CHECK (public.can_manage_team_settings("teamId"));

-- 2. Delete your own account, including the login --------------------------------
-- The audit log keeps its entries: it can't be edited, and it has to stay complete.

-- The app uses this column, but the earlier files never add it
ALTER TABLE public.defects ADD COLUMN IF NOT EXISTS "assignedTo" text;

CREATE OR REPLACE FUNCTION public.delete_my_account()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_email text;
  v_only_owner text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sign in first.';
  END IF;

  -- A workspace must not be left without an owner
  SELECT string_agg(t.name, ', ' ORDER BY t.name) INTO v_only_owner
  FROM public.teams t
  WHERE EXISTS (SELECT 1 FROM public.team_members m WHERE m."teamId" = t.id AND m."userId" = v_uid AND m.role = 'owner')
    AND NOT EXISTS (SELECT 1 FROM public.team_members m WHERE m."teamId" = t.id AND m."userId" <> v_uid AND m.role = 'owner');
  IF v_only_owner IS NOT NULL THEN
    RAISE EXCEPTION 'You are the only owner of: %. Make someone else an owner or delete the workspace first.', v_only_owner;
  END IF;

  SELECT lower(email) INTO v_email FROM auth.users WHERE id = v_uid;

  UPDATE public."testCases" SET "assignedTo" = NULL WHERE lower("assignedTo"::text) IN (v_uid::text, v_email)
    AND "releaseId" IN (SELECT r.id FROM public.releases r JOIN public.projects p ON p.id = r."projectId" WHERE p."teamId" IN (SELECT public.get_user_teams()));
  UPDATE public.defects SET "assignedTo" = NULL WHERE lower("assignedTo"::text) IN (v_uid::text, v_email)
    AND "releaseId" IN (SELECT r.id FROM public.releases r JOIN public.projects p ON p.id = r."projectId" WHERE p."teamId" IN (SELECT public.get_user_teams()));
  DELETE FROM public.workspace_invites WHERE lower(email) = v_email;
  DELETE FROM public.team_members WHERE "userId" = v_uid;
  DELETE FROM public.users WHERE id = v_uid;
  DELETE FROM auth.users WHERE id = v_uid;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.delete_my_account() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_my_account() TO authenticated;

-- 3. Private images ------------------------------------------------------------
-- New images are stored as <workspace id>/<defects or test_cases>/<file>. Older
-- ones have no workspace in their name, so this table remembers it for them.

CREATE TABLE IF NOT EXISTS public.older_images (
  name text NOT NULL,
  "teamId" uuid NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
  PRIMARY KEY (name, "teamId")
);
ALTER TABLE public.older_images ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.older_images FROM PUBLIC, anon, authenticated;

-- Only while the images are still public, so that nobody can claim one later by
-- putting its address in their own defect
INSERT INTO public.older_images (name, "teamId")
  SELECT DISTINCT split_part(split_part(u.url, '/storage/v1/object/public/images/', 2), '?', 1), p."teamId"
  FROM (SELECT "releaseId", to_jsonb("imageUrls") AS urls FROM public.defects
        UNION ALL SELECT "releaseId", to_jsonb("imageUrls") FROM public."testCases") i
  CROSS JOIN LATERAL jsonb_array_elements_text(CASE WHEN jsonb_typeof(i.urls) = 'array' THEN i.urls ELSE '[]' END) AS u(url)
  JOIN public.releases r ON r.id = i."releaseId"
  JOIN public.projects p ON p.id = r."projectId"
  WHERE u.url LIKE 'http%/storage/v1/object/public/images/_%' AND p."teamId" IS NOT NULL
    AND EXISTS (SELECT 1 FROM storage.buckets WHERE id = 'images' AND public)
  ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION public.can_use_image(p_name text, p_edit boolean)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.team_members m
    WHERE m."userId" = auth.uid()
      AND (m."teamId"::text = split_part(p_name, '/', 1)
           OR EXISTS (SELECT 1 FROM public.older_images o WHERE o.name = p_name AND o."teamId" = m."teamId"))
      AND (NOT p_edit OR public.can_edit_team(m."teamId"))
      AND public.can_view_in_team(m."teamId",
        CASE WHEN 'defects' IN (split_part(p_name, '/', 1), split_part(p_name, '/', 2)) THEN 'viewDefects' ELSE 'viewTestCases' END)
  );
$$;
REVOKE EXECUTE ON FUNCTION public.can_use_image(text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_use_image(text, boolean) TO authenticated;

DROP POLICY IF EXISTS "Allow authenticated uploads" ON storage.objects;
DROP POLICY IF EXISTS "Allow public viewing" ON storage.objects;
DROP POLICY IF EXISTS "Workspace images view" ON storage.objects;
DROP POLICY IF EXISTS "Workspace images add" ON storage.objects;
DROP POLICY IF EXISTS "Workspace images delete" ON storage.objects;
CREATE POLICY "Workspace images view" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'images' AND public.can_use_image(name, false));
CREATE POLICY "Workspace images add" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'images' AND public.can_use_image(name, true));
CREATE POLICY "Workspace images delete" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'images' AND public.can_use_image(name, true));

UPDATE storage.buckets SET public = false WHERE id = 'images';

COMMIT;

-- Only the three "Workspace images" rules should be listed. Any other rule that
-- covers the images bucket would let people around them.
SELECT policyname, cmd, roles, coalesce(qual, with_check) AS rule
FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' ORDER BY policyname;
