-- 1. Create Teams Table
CREATE TABLE IF NOT EXISTS public.teams (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  "createdAt" timestamptz DEFAULT now()
);

-- 2. Create Team Members Table (Associates Users to Teams)
CREATE TABLE IF NOT EXISTS public.team_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "teamId" uuid REFERENCES public.teams(id) ON DELETE CASCADE,
  "userId" uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  role text DEFAULT 'member', -- e.g., 'owner', 'member'
  "createdAt" timestamptz DEFAULT now(),
  UNIQUE("teamId", "userId")
);

-- 3. Add teamId to Projects
-- First add the column (allowing nulls initially to avoid breaking existing data)
ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS "teamId" uuid REFERENCES public.teams(id) ON DELETE CASCADE;

-- (Optional) If you want to automatically migrate existing projects to a default team:
-- INSERT INTO public.teams (name) VALUES ('Default Workspace') RETURNING id;
-- UPDATE public.projects SET team_id = (SELECT id FROM public.teams LIMIT 1) WHERE team_id IS NULL;

-- 4. Enable Row Level Security
ALTER TABLE public.teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.team_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.releases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."testCases" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.defects ENABLE ROW LEVEL SECURITY;

-- 5. RLS Policies (SELECT, INSERT, UPDATE, DELETE)

-- TEAMS
CREATE POLICY "View joined teams" ON public.teams FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.team_members WHERE "teamId" = public.teams.id AND "userId" = auth.uid())
);
CREATE POLICY "Insert teams" ON public.teams FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);
CREATE POLICY "Update teams" ON public.teams FOR UPDATE USING (
  EXISTS (SELECT 1 FROM public.team_members WHERE "teamId" = public.teams.id AND "userId" = auth.uid() AND role = 'owner')
);
CREATE POLICY "Delete teams" ON public.teams FOR DELETE USING (
  EXISTS (SELECT 1 FROM public.team_members WHERE "teamId" = public.teams.id AND "userId" = auth.uid() AND role = 'owner')
);

-- TEAM MEMBERS
CREATE POLICY "View teammates" ON public.team_members FOR SELECT USING (
  "teamId" IN (SELECT "teamId" FROM public.team_members WHERE "userId" = auth.uid())
);
CREATE POLICY "Insert team members" ON public.team_members FOR INSERT WITH CHECK (
  "teamId" IN (SELECT "teamId" FROM public.team_members WHERE "userId" = auth.uid() AND role = 'owner')
);
CREATE POLICY "Update team members" ON public.team_members FOR UPDATE USING (
  "teamId" IN (SELECT "teamId" FROM public.team_members WHERE "userId" = auth.uid() AND role = 'owner')
);
CREATE POLICY "Delete team members" ON public.team_members FOR DELETE USING (
  "teamId" IN (SELECT "teamId" FROM public.team_members WHERE "userId" = auth.uid() AND role = 'owner') OR "userId" = auth.uid()
);

-- PROJECTS
CREATE POLICY "View team projects" ON public.projects FOR SELECT USING (
  "teamId" IN (SELECT "teamId" FROM public.team_members WHERE "userId" = auth.uid())
);
CREATE POLICY "Insert team projects" ON public.projects FOR INSERT WITH CHECK (
  "teamId" IN (SELECT "teamId" FROM public.team_members WHERE "userId" = auth.uid())
);
CREATE POLICY "Update team projects" ON public.projects FOR UPDATE USING (
  "teamId" IN (SELECT "teamId" FROM public.team_members WHERE "userId" = auth.uid())
);
CREATE POLICY "Delete team projects" ON public.projects FOR DELETE USING (
  "teamId" IN (SELECT "teamId" FROM public.team_members WHERE "userId" = auth.uid())
);

-- RELEASES
CREATE POLICY "View team releases" ON public.releases FOR SELECT USING (
  "projectId" IN (SELECT id FROM public.projects WHERE "teamId" IN (SELECT "teamId" FROM public.team_members WHERE "userId" = auth.uid()))
);
CREATE POLICY "Insert team releases" ON public.releases FOR INSERT WITH CHECK (
  "projectId" IN (SELECT id FROM public.projects WHERE "teamId" IN (SELECT "teamId" FROM public.team_members WHERE "userId" = auth.uid()))
);
CREATE POLICY "Update team releases" ON public.releases FOR UPDATE USING (
  "projectId" IN (SELECT id FROM public.projects WHERE "teamId" IN (SELECT "teamId" FROM public.team_members WHERE "userId" = auth.uid()))
);
CREATE POLICY "Delete team releases" ON public.releases FOR DELETE USING (
  "projectId" IN (SELECT id FROM public.projects WHERE "teamId" IN (SELECT "teamId" FROM public.team_members WHERE "userId" = auth.uid()))
);

-- TEST CASES
CREATE POLICY "View team test cases" ON public."testCases" FOR SELECT USING (
  "releaseId" IN (SELECT id FROM public.releases WHERE "projectId" IN (SELECT id FROM public.projects WHERE "teamId" IN (SELECT "teamId" FROM public.team_members WHERE "userId" = auth.uid())))
);
CREATE POLICY "Insert team test cases" ON public."testCases" FOR INSERT WITH CHECK (
  "releaseId" IN (SELECT id FROM public.releases WHERE "projectId" IN (SELECT id FROM public.projects WHERE "teamId" IN (SELECT "teamId" FROM public.team_members WHERE "userId" = auth.uid())))
);
CREATE POLICY "Update team test cases" ON public."testCases" FOR UPDATE USING (
  "releaseId" IN (SELECT id FROM public.releases WHERE "projectId" IN (SELECT id FROM public.projects WHERE "teamId" IN (SELECT "teamId" FROM public.team_members WHERE "userId" = auth.uid())))
);
CREATE POLICY "Delete team test cases" ON public."testCases" FOR DELETE USING (
  "releaseId" IN (SELECT id FROM public.releases WHERE "projectId" IN (SELECT id FROM public.projects WHERE "teamId" IN (SELECT "teamId" FROM public.team_members WHERE "userId" = auth.uid())))
);

-- DEFECTS
CREATE POLICY "View team defects" ON public.defects FOR SELECT USING (
  "releaseId" IN (SELECT id FROM public.releases WHERE "projectId" IN (SELECT id FROM public.projects WHERE "teamId" IN (SELECT "teamId" FROM public.team_members WHERE "userId" = auth.uid())))
);
CREATE POLICY "Insert team defects" ON public.defects FOR INSERT WITH CHECK (
  "releaseId" IN (SELECT id FROM public.releases WHERE "projectId" IN (SELECT id FROM public.projects WHERE "teamId" IN (SELECT "teamId" FROM public.team_members WHERE "userId" = auth.uid())))
);
CREATE POLICY "Update team defects" ON public.defects FOR UPDATE USING (
  "releaseId" IN (SELECT id FROM public.releases WHERE "projectId" IN (SELECT id FROM public.projects WHERE "teamId" IN (SELECT "teamId" FROM public.team_members WHERE "userId" = auth.uid())))
);
CREATE POLICY "Delete team defects" ON public.defects FOR DELETE USING (
  "releaseId" IN (SELECT id FROM public.releases WHERE "projectId" IN (SELECT id FROM public.projects WHERE "teamId" IN (SELECT "teamId" FROM public.team_members WHERE "userId" = auth.uid())))
);
