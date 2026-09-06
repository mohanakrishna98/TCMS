-- This script is optional. Run this if your existing projects disappeared after enabling RLS.
-- It will create a "Default Workspace" and assign all existing orphan projects to it.

DO $$
DECLARE
  default_team_id uuid;
  first_user_id uuid;
BEGIN
  -- 1. Create a default team if none exists
  INSERT INTO public.teams (name) VALUES ('Default Workspace') 
  RETURNING id INTO default_team_id;

  -- 2. Find the first admin/user to make them the owner
  SELECT id INTO first_user_id FROM auth.users ORDER BY created_at ASC LIMIT 1;
  
  IF first_user_id IS NOT NULL THEN
    INSERT INTO public.team_members ("teamId", "userId", role) 
    VALUES (default_team_id, first_user_id, 'owner')
    ON CONFLICT DO NOTHING;
  END IF;

  -- 3. Assign all orphan projects to this default team
  UPDATE public.projects 
  SET "teamId" = default_team_id 
  WHERE "teamId" IS NULL;

END $$;
