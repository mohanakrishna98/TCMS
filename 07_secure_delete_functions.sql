-- Secure the delete functions. Run this in the Supabase SQL Editor after files
-- 01 to 06. It changes who may delete, not your data, and is safe to run again.

CREATE OR REPLACE FUNCTION public.delete_project_force(project_id_to_delete uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  -- People outside the workspace have no matching row, so they are refused
  IF NOT EXISTS (
    SELECT 1 FROM public.projects p
    JOIN public.team_members m ON m."teamId" = p."teamId"
    WHERE p.id = project_id_to_delete AND m."userId" = auth.uid()
      AND m.role IN ('admin', 'super_admin', 'owner', 'manager')
  ) THEN
    RAISE EXCEPTION 'You do not have permission to delete this project.';
  END IF;

  DELETE FROM public."testCases" WHERE "releaseId" IN (SELECT id FROM public.releases WHERE "projectId" = project_id_to_delete);
  DELETE FROM public.defects WHERE "releaseId" IN (SELECT id FROM public.releases WHERE "projectId" = project_id_to_delete);
  DELETE FROM public.releases WHERE "projectId" = project_id_to_delete;
  DELETE FROM public.projects WHERE id = project_id_to_delete;
END;
$$;

CREATE OR REPLACE FUNCTION public.delete_release_force(release_id_to_delete uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.releases r
    JOIN public.projects p ON p.id = r."projectId"
    JOIN public.team_members m ON m."teamId" = p."teamId"
    WHERE r.id = release_id_to_delete AND m."userId" = auth.uid()
      AND m.role IN ('admin', 'super_admin', 'owner', 'manager')
  ) THEN
    RAISE EXCEPTION 'You do not have permission to delete this release.';
  END IF;

  DELETE FROM public."testCases" WHERE "releaseId" = release_id_to_delete;
  DELETE FROM public.defects WHERE "releaseId" = release_id_to_delete;
  DELETE FROM public.releases WHERE id = release_id_to_delete;
END;
$$;

-- The workspace function already refuses people who are not the owner
ALTER FUNCTION public.delete_workspace_force(uuid) SET search_path = public, pg_temp;

-- Only signed-in people may call these
REVOKE EXECUTE ON FUNCTION public.delete_project_force(uuid), public.delete_release_force(uuid), public.delete_workspace_force(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_project_force(uuid), public.delete_release_force(uuid), public.delete_workspace_force(uuid) TO authenticated;
