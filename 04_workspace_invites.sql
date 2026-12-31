-- Workspace invites. Run this in the Supabase SQL Editor after files 01 to 03.
-- It only adds things, and is safe to run again. If you re-run file 02, which
-- drops every policy, run this file again afterwards.

-- 1. Invites waiting for someone to create an account
CREATE TABLE IF NOT EXISTS public.workspace_invites (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  "teamId" UUID NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'member',
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE ("teamId", email)
);

ALTER TABLE public.workspace_invites ENABLE ROW LEVEL SECURITY;

-- Owners can see and cancel invites. There is no insert or update policy:
-- invites are only created by invite_workspace_member below.
DROP POLICY IF EXISTS "Workspace Invites Select" ON public.workspace_invites;
DROP POLICY IF EXISTS "Workspace Invites Delete" ON public.workspace_invites;
CREATE POLICY "Workspace Invites Select" ON public.workspace_invites
  FOR SELECT TO authenticated USING (public.is_team_owner("teamId"));
CREATE POLICY "Workspace Invites Delete" ON public.workspace_invites
  FOR DELETE TO authenticated USING (public.is_team_owner("teamId"));

REVOKE ALL ON public.workspace_invites FROM anon;
GRANT SELECT, DELETE ON public.workspace_invites TO authenticated;

-- 2. Invite someone. Returns 'added', 'already_member' or 'invited'.
-- The email is checked against auth.users, not public.users, because people can
-- edit their own row in public.users.
CREATE OR REPLACE FUNCTION public.invite_workspace_member(p_team_id uuid, p_email text, p_role text)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_email text := lower(trim(p_email));
  v_role text := coalesce(nullif(trim(p_role), ''), 'member');
  v_user_id uuid;
BEGIN
  IF NOT public.is_team_owner(p_team_id) THEN
    RAISE EXCEPTION 'Only a workspace owner can invite members.';
  END IF;
  IF v_email IS NULL OR v_email NOT LIKE '%_@_%' THEN
    RAISE EXCEPTION 'Please enter a valid email address.';
  END IF;

  SELECT id INTO v_user_id FROM auth.users
  WHERE lower(email) = v_email AND email_confirmed_at IS NOT NULL
  LIMIT 1;

  IF v_user_id IS NULL THEN
    INSERT INTO public.workspace_invites ("teamId", email, role)
    VALUES (p_team_id, v_email, v_role)
    ON CONFLICT ("teamId", email) DO UPDATE SET role = EXCLUDED.role;
    RETURN 'invited';
  END IF;

  DELETE FROM public.workspace_invites WHERE "teamId" = p_team_id AND email = v_email;

  IF EXISTS (SELECT 1 FROM public.team_members WHERE "teamId" = p_team_id AND "userId" = v_user_id) THEN
    RETURN 'already_member';
  END IF;

  INSERT INTO public.users (id, email, "displayName", role)
  VALUES (v_user_id, v_email, split_part(v_email, '@', 1), 'user')
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.team_members ("teamId", "userId", role)
  VALUES (p_team_id, v_user_id, v_role);
  RETURN 'added';
END;
$$;

-- 3. Accept invites for the signed-in user. The app calls this at sign-in.
-- Nothing happens until the user has confirmed their email address.
CREATE OR REPLACE FUNCTION public.claim_workspace_invites()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_email text;
  v_count integer;
BEGIN
  SELECT lower(email) INTO v_email FROM auth.users
  WHERE id = auth.uid() AND email_confirmed_at IS NOT NULL;

  IF v_email IS NULL OR NOT EXISTS (SELECT 1 FROM public.workspace_invites WHERE email = v_email) THEN
    RETURN 0;
  END IF;

  INSERT INTO public.users (id, email, "displayName", role)
  VALUES (auth.uid(), v_email, split_part(v_email, '@', 1), 'user')
  ON CONFLICT (id) DO NOTHING;

  WITH claimed AS (
    DELETE FROM public.workspace_invites WHERE email = v_email RETURNING "teamId", role
  )
  INSERT INTO public.team_members ("teamId", "userId", role)
  SELECT c."teamId", auth.uid(), c.role FROM claimed c
  WHERE NOT EXISTS (
    SELECT 1 FROM public.team_members m WHERE m."teamId" = c."teamId" AND m."userId" = auth.uid()
  );
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

REVOKE ALL ON FUNCTION public.invite_workspace_member(uuid, text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.claim_workspace_invites() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.invite_workspace_member(uuid, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.claim_workspace_invites() TO authenticated;
