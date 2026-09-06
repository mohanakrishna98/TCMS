DO $$
DECLARE
  fk_name text;
BEGIN
  -- team_members -> teams
  SELECT constraint_name INTO fk_name FROM information_schema.key_column_usage WHERE table_name = 'team_members' AND column_name = 'teamId';
  IF fk_name IS NOT NULL THEN
    EXECUTE 'ALTER TABLE public.team_members DROP CONSTRAINT ' || fk_name;
  END IF;
  ALTER TABLE public.team_members ADD CONSTRAINT team_members_teamId_fkey FOREIGN KEY ("teamId") REFERENCES public.teams(id) ON DELETE CASCADE;
END $$;
