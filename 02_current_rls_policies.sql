-- ultimate_rls_fix.sql
-- Run this ENTIRE script in your Supabase SQL Editor.
-- It absolutely guarantees no infinite recursion by wiping ALL existing policies first.

-- 1. Wipe ALL existing policies on ALL tables in the public schema to ensure no old recursive policies remain.
DO $$ 
DECLARE
  pol RECORD;
BEGIN
  FOR pol IN 
    SELECT policyname, tablename 
    FROM pg_policies 
    WHERE schemaname = 'public'
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', pol.policyname, pol.tablename);
  END LOOP;
END $$;

-- 2. Create Security Definer functions to bypass infinite recursion safely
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

-- 3. Re-enable RLS on all tables to be safe
ALTER TABLE public.teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.team_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.releases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."testCases" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.defects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;

-- 4. Create Simplified, Non-Recursive Policies
-- USERS
CREATE POLICY "Users Select" ON public.users FOR SELECT USING (true);
CREATE POLICY "Users Update" ON public.users FOR UPDATE USING (id = auth.uid());

-- TEAMS
CREATE POLICY "Teams Select" ON public.teams FOR SELECT USING (id IN (SELECT public.get_user_teams()));
CREATE POLICY "Teams Insert" ON public.teams FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);
CREATE POLICY "Teams Update" ON public.teams FOR UPDATE USING (public.is_team_owner(id));
CREATE POLICY "Teams Delete" ON public.teams FOR DELETE USING (public.is_team_owner(id));

-- TEAM MEMBERS
CREATE POLICY "Team Members Select" ON public.team_members FOR SELECT USING (
  "teamId" IN (SELECT public.get_user_teams())
);
CREATE POLICY "Team Members Insert" ON public.team_members FOR INSERT WITH CHECK (
  public.is_team_owner("teamId") OR ("userId" = auth.uid() AND public.is_team_empty("teamId"))
);
CREATE POLICY "Team Members Update" ON public.team_members FOR UPDATE USING (
  public.is_team_owner("teamId")
);
CREATE POLICY "Team Members Delete" ON public.team_members FOR DELETE USING (
  public.is_team_owner("teamId") OR "userId" = auth.uid()
);

-- PROJECTS
CREATE POLICY "Projects All Access" ON public.projects FOR ALL USING (
  "teamId" IN (SELECT public.get_user_teams())
);
-- RELEASES
CREATE POLICY "Releases All Access" ON public.releases FOR ALL USING (
  "projectId" IN (SELECT id FROM public.projects WHERE "teamId" IN (SELECT public.get_user_teams()))
);
-- TEST CASES
CREATE POLICY "Test Cases All Access" ON public."testCases" FOR ALL USING (
  "releaseId" IN (
    SELECT id FROM public.releases WHERE "projectId" IN (
      SELECT id FROM public.projects WHERE "teamId" IN (SELECT public.get_user_teams())
    )
  )
);
-- DEFECTS
CREATE POLICY "Defects All Access" ON public.defects FOR ALL USING (
  "releaseId" IN (
    SELECT id FROM public.releases WHERE "projectId" IN (
      SELECT id FROM public.projects WHERE "teamId" IN (SELECT public.get_user_teams())
    )
  )
);

-- 5. FIX EXISTING ORPHANED DATA
-- This block ensures any manually entered projects are attached to a team, and that you are an owner of that team.
DO $$
DECLARE
  default_team_id uuid;
  u_record RECORD;
BEGIN
  -- Check if a team exists, if not create 'Default Workspace'
  SELECT id INTO default_team_id FROM public.teams LIMIT 1;
  
  IF default_team_id IS NULL THEN
    INSERT INTO public.teams (name) VALUES ('Default Workspace') RETURNING id INTO default_team_id;
  END IF;

  -- Ensure ALL existing auth users are owners of this default team so they can see the data
  FOR u_record IN SELECT id FROM auth.users LOOP
    INSERT INTO public.team_members ("teamId", "userId", role) 
    VALUES (default_team_id, u_record.id, 'owner')
    ON CONFLICT ("teamId", "userId") DO NOTHING;
  END LOOP;

  -- Ensure the teamId column exists on projects
  ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS "teamId" uuid REFERENCES public.teams(id) ON DELETE CASCADE;

  -- Attach any orphaned projects (teamId IS NULL) to the default team
  UPDATE public.projects 
  SET "teamId" = default_team_id 
  WHERE "teamId" IS NULL;
  
END $$;
