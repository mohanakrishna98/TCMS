-- Workspace roles. Run this in the Supabase SQL Editor after files 01 to 04.
-- It changes who may do what, not your data, and is safe to run again. If you
-- re-run file 02, run files 04 and 05 again afterwards.
--
-- What someone can do in a workspace depends only on their role there:
--   owner        everything, including members and settings
--   member       view and edit projects, releases, test cases and defects
--   viewer       view only
--   custom role  view and edit, limited by its permissions in the roles table

-- 1. New accounts are ordinary users, not admins
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.users (id, email, "displayName", role)
  VALUES (new.id, new.email, new.raw_user_meta_data->>'displayName', 'user')
  ON CONFLICT (id) DO NOTHING;
  RETURN new;
END;
$$;

-- People can edit their own profile, but not give themselves another role.
CREATE OR REPLACE FUNCTION public.protect_user_role()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NOT NULL THEN
    new.role := old.role;
    new."roleId" := old."roleId";
  END IF;
  RETURN new;
END;
$$;

DROP TRIGGER IF EXISTS protect_user_role ON public.users;
CREATE TRIGGER protect_user_role BEFORE UPDATE ON public.users
  FOR EACH ROW EXECUTE FUNCTION public.protect_user_role();

-- 2. Helpers
CREATE OR REPLACE FUNCTION public.can_edit_team(t_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.team_members
    WHERE "teamId" = t_id AND "userId" = auth.uid() AND lower(role) <> 'viewer'
  );
$$;

-- perm is viewTestCases or viewDefects. Only custom roles can switch these off.
CREATE OR REPLACE FUNCTION public.can_view_in_team(t_id uuid, perm text)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.team_members m
    LEFT JOIN public.roles r
      ON lower(r.name) = lower(m.role) AND lower(m.role) NOT IN ('owner', 'member', 'viewer')
    WHERE m."teamId" = t_id AND m."userId" = auth.uid()
      AND coalesce(r.permissions ->> perm, 'true') <> 'false'
  );
$$;

CREATE OR REPLACE FUNCTION public.can_manage_settings()
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.team_members m
    LEFT JOIN public.roles r
      ON lower(r.name) = lower(m.role) AND lower(m.role) NOT IN ('owner', 'member', 'viewer')
    WHERE m."userId" = auth.uid()
      AND (m.role = 'owner' OR r.permissions ->> 'manageSettings' = 'true')
  );
$$;

CREATE OR REPLACE FUNCTION public.shares_team_with(u_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.team_members mine
    JOIN public.team_members theirs ON theirs."teamId" = mine."teamId"
    WHERE mine."userId" = auth.uid() AND theirs."userId" = u_id
  );
$$;

-- 3. Replace the old policies on these tables
DO $$
DECLARE
  pol record;
BEGIN
  FOR pol IN
    SELECT policyname, tablename FROM pg_policies
    WHERE schemaname = 'public' AND (
      tablename IN ('projects', 'releases', 'testCases', 'defects', 'roles', 'settings')
      OR (tablename = 'users' AND (cmd IN ('SELECT', 'ALL') OR policyname = 'Users Update'))
    )
  LOOP
    EXECUTE format('DROP POLICY %I ON public.%I', pol.policyname, pol.tablename);
  END LOOP;
END $$;

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.settings ENABLE ROW LEVEL SECURITY;

-- Names and emails are visible to people in the same workspace, not to everyone
CREATE POLICY "Users Select" ON public.users FOR SELECT TO authenticated
  USING (id = auth.uid() OR public.shares_team_with(id));
CREATE POLICY "Users Update" ON public.users FOR UPDATE TO authenticated
  USING (id = auth.uid()) WITH CHECK (id = auth.uid());

CREATE POLICY "Projects Select" ON public.projects FOR SELECT TO authenticated
  USING ("teamId" IN (SELECT public.get_user_teams()));
CREATE POLICY "Projects Insert" ON public.projects FOR INSERT TO authenticated
  WITH CHECK (public.can_edit_team("teamId"));
CREATE POLICY "Projects Update" ON public.projects FOR UPDATE TO authenticated
  USING (public.can_edit_team("teamId")) WITH CHECK (public.can_edit_team("teamId"));
CREATE POLICY "Projects Delete" ON public.projects FOR DELETE TO authenticated
  USING (public.can_edit_team("teamId"));

CREATE POLICY "Releases Select" ON public.releases FOR SELECT TO authenticated
  USING ("projectId" IN (SELECT id FROM public.projects));
CREATE POLICY "Releases Insert" ON public.releases FOR INSERT TO authenticated
  WITH CHECK ("projectId" IN (SELECT id FROM public.projects WHERE public.can_edit_team("teamId")));
CREATE POLICY "Releases Update" ON public.releases FOR UPDATE TO authenticated
  USING ("projectId" IN (SELECT id FROM public.projects WHERE public.can_edit_team("teamId")))
  WITH CHECK ("projectId" IN (SELECT id FROM public.projects WHERE public.can_edit_team("teamId")));
CREATE POLICY "Releases Delete" ON public.releases FOR DELETE TO authenticated
  USING ("projectId" IN (SELECT id FROM public.projects WHERE public.can_edit_team("teamId")));

-- Test cases and defects follow the same rules
DO $$
DECLARE
  t text;
  perm text;
  in_team text := '"releaseId" IN (SELECT r.id FROM public.releases r JOIN public.projects p ON p.id = r."projectId" WHERE %s)';
  can_view text;
  can_edit text;
BEGIN
  FOREACH t IN ARRAY ARRAY['testCases', 'defects'] LOOP
    perm := CASE t WHEN 'testCases' THEN 'viewTestCases' ELSE 'viewDefects' END;
    can_view := format(in_team, format('public.can_view_in_team(p."teamId", %L)', perm));
    can_edit := format(in_team, format('public.can_edit_team(p."teamId") AND public.can_view_in_team(p."teamId", %L)', perm));
    EXECUTE format('CREATE POLICY "Workspace Select" ON public.%I FOR SELECT TO authenticated USING (%s)', t, can_view);
    EXECUTE format('CREATE POLICY "Workspace Insert" ON public.%I FOR INSERT TO authenticated WITH CHECK (%s)', t, can_edit);
    EXECUTE format('CREATE POLICY "Workspace Update" ON public.%I FOR UPDATE TO authenticated USING (%s) WITH CHECK (%s)', t, can_edit, can_edit);
    EXECUTE format('CREATE POLICY "Workspace Delete" ON public.%I FOR DELETE TO authenticated USING (%s)', t, can_edit);
  END LOOP;
END $$;

CREATE POLICY "Roles Select" ON public.roles FOR SELECT TO authenticated USING (true);
CREATE POLICY "Roles Manage" ON public.roles FOR ALL TO authenticated
  USING (public.can_manage_settings()) WITH CHECK (public.can_manage_settings());
CREATE POLICY "Settings Select" ON public.settings FOR SELECT TO authenticated USING (true);
CREATE POLICY "Settings Manage" ON public.settings FOR ALL TO authenticated
  USING (public.can_manage_settings()) WITH CHECK (public.can_manage_settings());
