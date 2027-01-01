import { useQA } from '../context/QAContext';
import { useSettings } from '../context/SettingsContext';
import { useWorkspace } from '../context/WorkspaceContext';
import { AppRole } from '../types';

export interface WorkspaceAccess {
  role: string | null;
  isOwner: boolean;
  canEdit: boolean;
  manageSettings: boolean;
  viewTestCases: boolean;
  viewDefects: boolean;
}

// Keep in step with 05_workspace_roles.sql, which enforces the same rules.
export function accessFor(role: string | undefined, roles: AppRole[]): WorkspaceAccess {
  const name = role?.toLowerCase();
  const isOwner = role === 'owner';
  const custom = name && !['owner', 'member', 'viewer'].includes(name)
    ? roles.find(r => r.name.toLowerCase() === name)?.permissions
    : undefined;
  return {
    role: role || null,
    isOwner,
    canEdit: !!name && name !== 'viewer',
    manageSettings: isOwner || custom?.manageSettings === true,
    viewTestCases: custom?.viewTestCases !== false,
    viewDefects: custom?.viewDefects !== false,
  };
}

/** What the signed-in person can do, based on their role in each workspace. */
export function useWorkspaceRole(releaseId?: string) {
  const { myRoles, activeTeam, teams, loading } = useWorkspace();
  const { roles } = useSettings();
  const { projects, releases } = useQA();

  const forTeam = (teamId?: string) => accessFor(teamId ? myRoles[teamId] : undefined, roles);

  const release = releaseId ? releases.find(r => r.id === releaseId) : undefined;
  const teamId = releaseId
    ? projects.find(p => p.id === release?.projectId)?.teamId
    : activeTeam?.id;
  const all = (Object.values(myRoles) as string[]).map(role => accessFor(role, roles));

  return {
    ...forTeam(teamId),
    loading,
    forTeam,
    ownedTeams: teams.filter(t => myRoles[t.id] === 'owner'),
    editableTeams: teams.filter(t => forTeam(t.id).canEdit),
    canManageAnySettings: all.some(a => a.manageSettings),
  };
}
