-- Fix missing Foreign Key for team_members -> users

DO $$ 
DECLARE
  r RECORD;
BEGIN
  -- Check if the foreign key already exists
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint 
    WHERE conrelid = 'public.team_members'::regclass 
    AND confrelid = 'public.users'::regclass
  ) THEN
    -- Try to add the foreign key
    ALTER TABLE public.team_members 
    ADD CONSTRAINT team_members_userId_fkey 
    FOREIGN KEY ("userId") REFERENCES public.users(id) ON DELETE CASCADE;
  END IF;
  
  -- Notify PostgREST to reload the schema cache so the API immediately recognizes the new foreign key
  NOTIFY pgrst, 'reload schema';
END $$;
