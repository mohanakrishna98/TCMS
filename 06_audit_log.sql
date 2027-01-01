-- Audit log protected with SHA-256. Run this in the Supabase SQL Editor after
-- files 01 to 05. It adds new things only, and is safe to run again.
--
-- The database itself records every change, so the app can't skip or fake one.
-- Each entry holds a SHA-256 hash of its content plus the previous entry's
-- hash. Changing or removing an older entry breaks the chain, and
-- verify_audit_log() reports where.

CREATE TABLE IF NOT EXISTS public.audit_logs (
  seq bigint PRIMARY KEY,
  id uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  "createdAt" timestamptz NOT NULL,
  "teamId" uuid,
  "actorId" uuid,
  "actorEmail" text,
  "actorRole" text,
  action text NOT NULL,
  category text NOT NULL,
  severity text NOT NULL,
  "resourceType" text,
  "resourceId" text,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  "userAgent" text,
  source text NOT NULL, -- 'database' or 'app'
  "prevHash" text NOT NULL,
  hash text NOT NULL
);
CREATE INDEX IF NOT EXISTS audit_logs_team ON public.audit_logs ("teamId", seq DESC);
CREATE INDEX IF NOT EXISTS audit_logs_actor ON public.audit_logs ("actorId", seq DESC);

-- 1. Entries can be added, never changed or removed
CREATE OR REPLACE FUNCTION public.audit_block_change()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'The audit log cannot be changed or deleted';
END;
$$;

DROP TRIGGER IF EXISTS audit_no_change ON public.audit_logs;
CREATE TRIGGER audit_no_change BEFORE UPDATE OR DELETE ON public.audit_logs
  FOR EACH ROW EXECUTE FUNCTION public.audit_block_change();
DROP TRIGGER IF EXISTS audit_no_truncate ON public.audit_logs;
CREATE TRIGGER audit_no_truncate BEFORE TRUNCATE ON public.audit_logs
  FOR EACH STATEMENT EXECUTE FUNCTION public.audit_block_change();

-- 2. Hashing and writing
CREATE OR REPLACE FUNCTION public.audit_hash(r public.audit_logs)
RETURNS text
LANGUAGE sql STABLE
SET search_path = public
AS $$
  SELECT encode(sha256(convert_to(jsonb_build_array(
    r."prevHash", r.seq, r.id,
    to_char(r."createdAt" AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
    r."teamId", r."actorId", r."actorEmail", r."actorRole", r.action, r.category, r.severity,
    r."resourceType", r."resourceId", r.details, r."userAgent", r.source
  )::text, 'UTF8')), 'hex');
$$;

CREATE OR REPLACE FUNCTION public.audit_append(
  p_team_id uuid, p_action text, p_category text, p_severity text,
  p_resource_type text, p_resource_id text, p_details jsonb, p_user_agent text, p_source text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  r public.audit_logs;
BEGIN
  -- One writer at a time, so the chain never forks
  PERFORM pg_advisory_xact_lock(hashtext('public.audit_logs'));
  SELECT a.seq, a.hash INTO r.seq, r."prevHash" FROM public.audit_logs a ORDER BY a.seq DESC LIMIT 1;

  r.seq := coalesce(r.seq, 0) + 1;
  r."prevHash" := coalesce(r."prevHash", '');
  r.id := gen_random_uuid();
  r."createdAt" := clock_timestamp();
  r."teamId" := p_team_id;
  r."actorId" := auth.uid();
  SELECT u.email INTO r."actorEmail" FROM auth.users u WHERE u.id = auth.uid();
  SELECT m.role INTO r."actorRole" FROM public.team_members m
    WHERE m."teamId" = p_team_id AND m."userId" = auth.uid() LIMIT 1;
  r.action := p_action;
  r.category := p_category;
  r.severity := p_severity;
  r."resourceType" := p_resource_type;
  r."resourceId" := p_resource_id;
  r.details := coalesce(p_details, '{}'::jsonb);
  r."userAgent" := left(p_user_agent, 300);
  r.source := p_source;
  r.hash := public.audit_hash(r);
  INSERT INTO public.audit_logs SELECT r.*;
END;
$$;

-- 3. Record every change to these tables
CREATE OR REPLACE FUNCTION public.audit_row_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  kind text := TG_ARGV[0];
  was jsonb := CASE WHEN TG_OP <> 'INSERT' THEN to_jsonb(old) END;
  is_now jsonb := CASE WHEN TG_OP <> 'DELETE' THEN to_jsonb(new) END;
  row_data jsonb := coalesce(is_now, was);
  info jsonb;
  changed jsonb;
  team uuid;
  verb text;
BEGIN
  info := jsonb_strip_nulls(jsonb_build_object(
    'name', coalesce(row_data->>'title', row_data->>'name'),
    'displayId', row_data->'displayId',
    'email', row_data->'email'
  ));
  IF kind = 'MEMBER' THEN
    info := info || jsonb_strip_nulls(jsonb_build_object(
      'role', row_data->'role',
      'email', (SELECT u.email FROM public.users u WHERE u.id::text = row_data->>'userId')));
  ELSIF kind = 'INVITE' THEN
    info := info || jsonb_build_object('role', row_data->'role');
  END IF;

  IF TG_OP = 'UPDATE' THEN
    SELECT jsonb_agg(n.key ORDER BY n.key) INTO changed
      FROM jsonb_each(is_now) n
      WHERE n.key NOT IN ('updatedAt', 'createdAt') AND n.value IS DISTINCT FROM was->n.key;
    IF changed IS NULL THEN
      RETURN NULL;
    END IF;
    -- Old and new values only for these short fields, never for long text
    info := info || jsonb_build_object('changed', changed) || coalesce((
      SELECT jsonb_object_agg(k, jsonb_build_object('from', was->k, 'to', is_now->k))
      FROM jsonb_array_elements_text(changed) k
      WHERE k IN ('status', 'severity', 'priority', 'role', 'name', 'isArchived', 'teamId', 'permissions')
    ), '{}'::jsonb);
  END IF;

  team := CASE
    WHEN kind = 'WORKSPACE' THEN (row_data->>'id')::uuid
    WHEN kind IN ('PROJECT', 'MEMBER', 'INVITE') THEN (row_data->>'teamId')::uuid
    WHEN kind = 'RELEASE' THEN (SELECT p."teamId" FROM public.projects p WHERE p.id::text = row_data->>'projectId')
    WHEN kind IN ('TESTCASE', 'DEFECT') THEN (
      SELECT p."teamId" FROM public.releases r JOIN public.projects p ON p.id = r."projectId"
      WHERE r.id::text = row_data->>'releaseId')
  END;
  verb := CASE
    WHEN kind = 'MEMBER' THEN CASE TG_OP WHEN 'INSERT' THEN 'ADDED' WHEN 'DELETE' THEN 'REMOVED' ELSE 'ROLE_UPDATED' END
    ELSE CASE TG_OP WHEN 'INSERT' THEN 'CREATED' WHEN 'DELETE' THEN 'DELETED' ELSE 'UPDATED' END
  END;

  PERFORM public.audit_append(
    team, kind || '_' || verb,
    CASE WHEN kind IN ('MEMBER', 'INVITE', 'ROLE', 'USER') THEN 'access_control'
         WHEN kind = 'SETTINGS' THEN 'security_policy' ELSE 'data_mutation' END,
    CASE WHEN TG_OP = 'DELETE' OR kind IN ('ROLE', 'SETTINGS') OR (kind = 'MEMBER' AND TG_OP = 'UPDATE')
         THEN 'warn' ELSE 'info' END,
    lower(kind), row_data->>'id', info, NULL, 'database');
  RETURN NULL;
END;
$$;

DO $$
DECLARE
  t record;
BEGIN
  FOR t IN SELECT * FROM (VALUES
    ('teams', 'WORKSPACE'), ('team_members', 'MEMBER'), ('workspace_invites', 'INVITE'),
    ('projects', 'PROJECT'), ('releases', 'RELEASE'), ('testCases', 'TESTCASE'), ('defects', 'DEFECT'),
    ('roles', 'ROLE'), ('settings', 'SETTINGS'), ('users', 'USER')) AS v(tbl, kind)
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS audit_change ON public.%I', t.tbl);
    EXECUTE format('CREATE TRIGGER audit_change AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.audit_row_change(%L)', t.tbl, t.kind);
  END LOOP;
END $$;

-- 4. Sign-ins and similar events, which only the app knows about
CREATE OR REPLACE FUNCTION public.log_app_event(
  p_action text, p_category text, p_severity text, p_details jsonb, p_user_agent text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sign in first';
  END IF;
  IF p_action !~ '^(AUTH|SESSION|GDPR|COMPLIANCE)_[A-Z_]{1,50}$'
    OR p_category NOT IN ('authentication', 'access_control', 'compliance', 'security_policy')
    OR p_severity NOT IN ('info', 'warn', 'critical')
    OR length(coalesce(p_details::text, '')) > 2000 THEN
    RAISE EXCEPTION 'Not a valid app event';
  END IF;
  PERFORM public.audit_append(NULL, p_action, p_category, p_severity, 'session', auth.uid()::text, p_details, p_user_agent, 'app');
END;
$$;

-- 5. Who can read it: your own entries, plus everything in workspaces you own
CREATE OR REPLACE FUNCTION public.owns_team_with(u_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.team_members mine
    JOIN public.team_members theirs ON theirs."teamId" = mine."teamId"
    WHERE mine."userId" = auth.uid() AND mine.role = 'owner' AND theirs."userId" = u_id
  );
$$;

ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Audit Select" ON public.audit_logs;
CREATE POLICY "Audit Select" ON public.audit_logs FOR SELECT TO authenticated USING (
  "actorId" = auth.uid()
  OR EXISTS (SELECT 1 FROM public.team_members m
             WHERE m."teamId" = audit_logs."teamId" AND m."userId" = auth.uid() AND m.role = 'owner')
  OR ("teamId" IS NULL AND public.owns_team_with("actorId"))
);

-- 6. Checks used by the Compliance page
CREATE OR REPLACE FUNCTION public.verify_audit_log()
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  WITH c AS (
    SELECT a.seq, a.hash,
      a.hash = public.audit_hash(a)
        AND a."prevHash" = coalesce(lag(a.hash) OVER (ORDER BY a.seq), '')
        AND a.seq = row_number() OVER (ORDER BY a.seq) AS good
    FROM public.audit_logs a
  )
  SELECT jsonb_build_object(
    'valid', count(*) FILTER (WHERE NOT good) = 0,
    'checked', count(*),
    'firstProblem', min(seq) FILTER (WHERE NOT good),
    'latestHash', (SELECT hash FROM c ORDER BY seq DESC LIMIT 1)
  ) FROM c;
$$;

CREATE OR REPLACE FUNCTION public.security_status()
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'log', public.verify_audit_log(),
    'logLocked', (SELECT count(*) = 2 FROM pg_trigger
      WHERE tgrelid = 'public.audit_logs'::regclass AND tgname IN ('audit_no_change', 'audit_no_truncate') AND tgenabled <> 'D'),
    'tablesNotRecorded', (SELECT coalesce(jsonb_agg(t ORDER BY t), '[]') FROM unnest(ARRAY[
        'teams', 'team_members', 'workspace_invites', 'projects', 'releases', 'testCases', 'defects', 'roles', 'settings', 'users']) t
      WHERE NOT EXISTS (SELECT 1 FROM pg_trigger g JOIN pg_class c ON c.oid = g.tgrelid
        WHERE c.relnamespace = 'public'::regnamespace AND c.relname = t AND g.tgname = 'audit_change' AND g.tgenabled <> 'D')),
    'tablesWithoutRules', (SELECT coalesce(jsonb_agg(c.relname ORDER BY c.relname), '[]') FROM pg_class c
      WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r', 'p') AND NOT c.relrowsecurity)
  );
$$;

REVOKE ALL ON public.audit_logs FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.audit_logs TO authenticated;
REVOKE ALL ON FUNCTION public.audit_append(uuid, text, text, text, text, text, jsonb, text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.log_app_event(text, text, text, jsonb, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.verify_audit_log() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.security_status() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.log_app_event(text, text, text, jsonb, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.verify_audit_log() TO authenticated;
GRANT EXECUTE ON FUNCTION public.security_status() TO authenticated;
