-- Two-step sign-in. Run this in the Supabase SQL Editor after files 01 to 08.
-- Once someone turns on two-step sign-in, the database gives them nothing until
-- they have entered their code. A stolen password alone is then not enough, even
-- for someone who goes around the app. People without it are not affected.
-- It keeps your data and is safe to run again. If you re-run file 02, 05 or 08,
-- run this file again afterwards.

BEGIN;

CREATE OR REPLACE FUNCTION public.two_step_ok()
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
    OR NOT EXISTS (SELECT 1 FROM auth.mfa_factors f WHERE f.user_id = auth.uid() AND f.status = 'verified');
$$;
REVOKE EXECUTE ON FUNCTION public.two_step_ok() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.two_step_ok() TO authenticated;

-- Also stops the functions that are allowed to skip the access rules, such as
-- inviting a member or deleting a workspace
CREATE OR REPLACE FUNCTION public.require_two_step()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.two_step_ok() THEN
    RAISE EXCEPTION 'Enter your two-step sign-in code first.';
  END IF;
  RETURN NULL;
END;
$$;

DO $$
DECLARE
  t text;
BEGIN
  FOR t IN SELECT c.relname FROM pg_class c
    WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r', 'p')
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS "Two-step sign-in" ON public.%I', t);
    EXECUTE format('CREATE POLICY "Two-step sign-in" ON public.%I AS RESTRICTIVE FOR ALL TO authenticated USING ((SELECT public.two_step_ok())) WITH CHECK ((SELECT public.two_step_ok()))', t);
    -- The audit log stays writable, so that a wrong code can be recorded
    IF t <> 'audit_logs' THEN
      EXECUTE format('DROP TRIGGER IF EXISTS require_two_step ON public.%I', t);
      EXECUTE format('CREATE TRIGGER require_two_step BEFORE INSERT OR UPDATE OR DELETE ON public.%I FOR EACH STATEMENT EXECUTE FUNCTION public.require_two_step()', t);
    END IF;
  END LOOP;
END $$;

DROP POLICY IF EXISTS "Two-step sign-in" ON storage.objects;
CREATE POLICY "Two-step sign-in" ON storage.objects AS RESTRICTIVE FOR ALL TO authenticated
  USING ((SELECT public.two_step_ok())) WITH CHECK ((SELECT public.two_step_ok()));

-- Used by the security check on the Compliance page: tables that are not covered
CREATE OR REPLACE FUNCTION public.tables_without_two_step()
RETURNS text[]
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT coalesce(array_agg(c.relname::text ORDER BY c.relname), '{}') FROM pg_class c
  WHERE c.relkind IN ('r', 'p')
    AND (c.relnamespace = 'public'::regnamespace OR c.oid = 'storage.objects'::regclass)
    AND NOT EXISTS (SELECT 1 FROM pg_policy p
      WHERE p.polrelid = c.oid AND p.polname = 'Two-step sign-in' AND NOT p.polpermissive);
$$;
REVOKE EXECUTE ON FUNCTION public.tables_without_two_step() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.tables_without_two_step() TO authenticated;

COMMIT;
