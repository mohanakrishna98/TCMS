DO $$ 
BEGIN
  -- Add foreign key from team_members.userId to public.users.id if not exists
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'team_members_userId_fkey'
  ) THEN
    ALTER TABLE public.team_members 
    ADD CONSTRAINT team_members_userId_fkey 
    FOREIGN KEY ("userId") REFERENCES public.users(id) ON DELETE CASCADE;
  END IF;
END $$;
