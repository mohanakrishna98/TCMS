-- Fix Foreign Keys to Cascade Deletes

DO $$ 
DECLARE
  r RECORD;
BEGIN
  -- 1. team_members -> teams
  FOR r IN (SELECT conname FROM pg_constraint WHERE conrelid = 'public.team_members'::regclass AND confrelid = 'public.teams'::regclass) LOOP
    EXECUTE 'ALTER TABLE public.team_members DROP CONSTRAINT ' || r.conname;
  END LOOP;
  ALTER TABLE public.team_members ADD CONSTRAINT team_members_teamId_fkey FOREIGN KEY ("teamId") REFERENCES public.teams(id) ON DELETE CASCADE;

  -- 2. projects -> teams
  FOR r IN (SELECT conname FROM pg_constraint WHERE conrelid = 'public.projects'::regclass AND confrelid = 'public.teams'::regclass) LOOP
    EXECUTE 'ALTER TABLE public.projects DROP CONSTRAINT ' || r.conname;
  END LOOP;
  ALTER TABLE public.projects ADD CONSTRAINT projects_teamId_fkey FOREIGN KEY ("teamId") REFERENCES public.teams(id) ON DELETE CASCADE;

  -- 3. releases -> projects
  FOR r IN (SELECT conname FROM pg_constraint WHERE conrelid = 'public.releases'::regclass AND confrelid = 'public.projects'::regclass) LOOP
    EXECUTE 'ALTER TABLE public.releases DROP CONSTRAINT ' || r.conname;
  END LOOP;
  ALTER TABLE public.releases ADD CONSTRAINT releases_projectId_fkey FOREIGN KEY ("projectId") REFERENCES public.projects(id) ON DELETE CASCADE;

  -- 4. testCases -> releases
  FOR r IN (SELECT conname FROM pg_constraint WHERE conrelid = 'public."testCases"'::regclass AND confrelid = 'public.releases'::regclass) LOOP
    EXECUTE 'ALTER TABLE public."testCases" DROP CONSTRAINT ' || r.conname;
  END LOOP;
  ALTER TABLE public."testCases" ADD CONSTRAINT testCases_releaseId_fkey FOREIGN KEY ("releaseId") REFERENCES public.releases(id) ON DELETE CASCADE;

  -- 5. defects -> releases
  FOR r IN (SELECT conname FROM pg_constraint WHERE conrelid = 'public.defects'::regclass AND confrelid = 'public.releases'::regclass) LOOP
    EXECUTE 'ALTER TABLE public.defects DROP CONSTRAINT ' || r.conname;
  END LOOP;
  ALTER TABLE public.defects ADD CONSTRAINT defects_releaseId_fkey FOREIGN KEY ("releaseId") REFERENCES public.releases(id) ON DELETE CASCADE;
END $$;
