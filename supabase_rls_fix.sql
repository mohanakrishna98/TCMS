-- 1. Create Security Definer functions to bypass infinite recursion
CREATE OR REPLACE FUNCTION public.get_user_teams()
RETURNS SETOF uuid
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT "teamId" FROM public.team_members WHERE "userId" = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.is_team_owner(t_id uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.team_members 
    WHERE "teamId" = t_id AND "userId" = auth.uid() AND role = 'owner'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_team_empty(t_id uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT NOT EXISTS (
    SELECT 1 FROM public.team_members WHERE "teamId" = t_id
  );
$$;

-- 2. Drop all old policies
DROP POLICY IF EXISTS "View joined teams" ON public.teams;
DROP POLICY IF EXISTS "Insert teams" ON public.teams;
DROP POLICY IF EXISTS "Update teams" ON public.teams;
DROP POLICY IF EXISTS "Delete teams" ON public.teams;

DROP POLICY IF EXISTS "View teammates" ON public.team_members;
DROP POLICY IF EXISTS "Insert team members" ON public.team_members;
DROP POLICY IF EXISTS "Update team members" ON public.team_members;
DROP POLICY IF EXISTS "Delete team members" ON public.team_members;

DROP POLICY IF EXISTS "View team projects" ON public.projects;
DROP POLICY IF EXISTS "Insert team projects" ON public.projects;
DROP POLICY IF EXISTS "Update team projects" ON public.projects;
DROP POLICY IF EXISTS "Delete team projects" ON public.projects;

DROP POLICY IF EXISTS "View team releases" ON public.releases;
DROP POLICY IF EXISTS "Insert team releases" ON public.releases;
DROP POLICY IF EXISTS "Update team releases" ON public.releases;
DROP POLICY IF EXISTS "Delete team releases" ON public.releases;

DROP POLICY IF EXISTS "View team test cases" ON public."testCases";
DROP POLICY IF EXISTS "Insert team test cases" ON public."testCases";
DROP POLICY IF EXISTS "Update team test cases" ON public."testCases";
DROP POLICY IF EXISTS "Delete team test cases" ON public."testCases";

DROP POLICY IF EXISTS "View team defects" ON public.defects;
DROP POLICY IF EXISTS "Insert team defects" ON public.defects;
DROP POLICY IF EXISTS "Update team defects" ON public.defects;
DROP POLICY IF EXISTS "Delete team defects" ON public.defects;

-- 3. Create Simplified, Non-Recursive Policies

-- TEAMS
DROP POLICY IF EXISTS "Teams Select" ON public.teams;
CREATE POLICY "Teams Select" ON public.teams FOR SELECT USING (id IN (SELECT public.get_user_teams()));

DROP POLICY IF EXISTS "Teams Insert" ON public.teams;
CREATE POLICY "Teams Insert" ON public.teams FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "Teams Update" ON public.teams;
CREATE POLICY "Teams Update" ON public.teams FOR UPDATE USING (public.is_team_owner(id));

DROP POLICY IF EXISTS "Teams Delete" ON public.teams;
CREATE POLICY "Teams Delete" ON public.teams FOR DELETE USING (public.is_team_owner(id));

-- TEAM MEMBERS
DROP POLICY IF EXISTS "Team Members Select" ON public.team_members;
CREATE POLICY "Team Members Select" ON public.team_members FOR SELECT USING (
  "teamId" IN (SELECT public.get_user_teams())
);

DROP POLICY IF EXISTS "Team Members Insert" ON public.team_members;
CREATE POLICY "Team Members Insert" ON public.team_members FOR INSERT WITH CHECK (
  public.is_team_owner("teamId") OR ("userId" = auth.uid() AND public.is_team_empty("teamId"))
);

DROP POLICY IF EXISTS "Team Members Update" ON public.team_members;
CREATE POLICY "Team Members Update" ON public.team_members FOR UPDATE USING (
  public.is_team_owner("teamId")
);

DROP POLICY IF EXISTS "Team Members Delete" ON public.team_members;
CREATE POLICY "Team Members Delete" ON public.team_members FOR DELETE USING (
  public.is_team_owner("teamId") OR "userId" = auth.uid()
);

-- PROJECTS
DROP POLICY IF EXISTS "Projects All Access" ON public.projects;
CREATE POLICY "Projects All Access" ON public.projects FOR ALL USING (
  "teamId" IN (SELECT public.get_user_teams())
);

-- RELEASES
DROP POLICY IF EXISTS "Releases All Access" ON public.releases;
CREATE POLICY "Releases All Access" ON public.releases FOR ALL USING (
  "projectId" IN (SELECT id FROM public.projects WHERE "teamId" IN (SELECT public.get_user_teams()))
);

-- TEST CASES
DROP POLICY IF EXISTS "Test Cases All Access" ON public."testCases";
CREATE POLICY "Test Cases All Access" ON public."testCases" FOR ALL USING (
  "releaseId" IN (
    SELECT id FROM public.releases WHERE "projectId" IN (
      SELECT id FROM public.projects WHERE "teamId" IN (SELECT public.get_user_teams())
    )
  )
);

-- DEFECTS
DROP POLICY IF EXISTS "Defects All Access" ON public.defects;
CREATE POLICY "Defects All Access" ON public.defects FOR ALL USING (
  "releaseId" IN (
    SELECT id FROM public.releases WHERE "projectId" IN (
      SELECT id FROM public.projects WHERE "teamId" IN (SELECT public.get_user_teams())
    )
  )
);
