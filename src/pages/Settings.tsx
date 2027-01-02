import React, { useState, useEffect, useMemo } from 'react';
import { useSettings } from '../context/SettingsContext';
import { useWorkspaceRole } from '../hooks/useWorkspaceRole';
import { useAuth } from '../context/AuthContext';
import { useWorkspace } from '../context/WorkspaceContext';
import { Save, AlertCircle, Plus, Edit2, Trash2, X, Search, UserPlus, Users, Shield, CheckCircle2, Crown, Mail, Building2, UserCheck } from 'lucide-react';
import { AppRole } from '../types';
import ConfirmModal from '../components/ConfirmModal';
import { supabase } from '../lib/supabase';

export default function Settings() {
  const { profile, refreshProfile } = useAuth();
  const { settingsFor, rolesFor, updateSettings, applyToOrganization, createRole, updateRole, deleteRole } = useSettings();
  const { activeTeam, addTeamMember, updateTeamMemberRole, loading: workspaceLoading, teams: allTeams, organizations } = useWorkspace();
  // Members can only be managed in workspaces this person owns.
  const { canManageAnySettings, ownedTeams: teams, settingsTeams } = useWorkspaceRole();

  // Roles and settings belong to one workspace at a time
  const [chosenTeamId, setChosenTeamId] = useState('');
  const settingsTeamId = (settingsTeams.find(t => t.id === chosenTeamId)
    || settingsTeams.find(t => t.id === activeTeam?.id) || settingsTeams[0])?.id || '';
  const settings = settingsFor(settingsTeamId);
  const roles = rolesFor(settingsTeamId);
  
  const [testCasesHiddenColumns, setTestCasesHiddenColumns] = useState<string[]>(settings.testCasesHiddenColumns || []);
  const [defectsHiddenColumns, setDefectsHiddenColumns] = useState<string[]>(settings.defectsHiddenColumns || []);
  const [profileRestriction, setProfileRestriction] = useState<'none'|'readonly'|'hidden'>(settings.profileRestriction || 'none');
  
  useEffect(() => {
    setTestCasesHiddenColumns(settings.testCasesHiddenColumns);
    setDefectsHiddenColumns(settings.defectsHiddenColumns);
    setProfileRestriction(settings.profileRestriction);
  }, [settingsTeamId, settings]);

  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState(false);

  // Organization Member Management State (Strictly isolated to user's organization)
  const [organizationUsers, setOrganizationUsers] = useState<any[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [userSearch, setUserSearch] = useState('');
  const [userToDelete, setUserToDelete] = useState<{ id: string; name: string; email: string } | null>(null);
  const [isDeletingUser, setIsDeletingUser] = useState(false);
  const [updatingUserId, setUpdatingUserId] = useState<string | null>(null);
  const [actionSuccessMsg, setActionSuccessMsg] = useState<string | null>(null);

  // Invite Member Modal State
  const [isInviteModalOpen, setIsInviteModalOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState('member');
  const [inviteTargetTeamId, setInviteTargetTeamId] = useState('');
  const [isInviting, setIsInviting] = useState(false);
  const [inviteError, setInviteError] = useState('');
  const [inviteSuccess, setInviteSuccess] = useState('');

  useEffect(() => {
    if (canManageAnySettings) {
      fetchOrganizationMembers();
    }
  }, [profile, allTeams, canManageAnySettings]);

  const fetchOrganizationMembers = async () => {
    setLoadingUsers(true);
    try {
      const currentAdminId = profile?.uid;
      const adminTeamIds = (teams || []).map(t => t.id).filter(Boolean);

      // Fetch team_members specifically for the workspaces belonging to this Admin's organization
      let memberRows: any[] = [];
      if (adminTeamIds.length > 0) {
        const { data, error } = await supabase
          .from('team_members')
          .select('id, teamId, userId, role, users:userId(id, email, displayName, role, roleId)')
          .in('teamId', adminTeamIds);
        if (!error && data) {
          memberRows = data;
        }
      }

      // Collect all member IDs belonging strictly to this organization
      const orgMemberUserIds = new Set<string>();
      if (currentAdminId) orgMemberUserIds.add(currentAdminId);
      memberRows.forEach((r: any) => {
        if (r.userId) orgMemberUserIds.add(r.userId);
        if (r.users?.id) orgMemberUserIds.add(r.users.id);
      });

      // Fetch user profile info specifically for these organization members only
      const userProfilesMap = new Map<string, any>();
      if (orgMemberUserIds.size > 0) {
        const { data: userProfiles } = await supabase
          .from('users')
          .select('id, email, displayName, role, roleId')
          .in('id', Array.from(orgMemberUserIds));
        if (userProfiles) {
          userProfiles.forEach((u: any) => userProfilesMap.set(u.id, u));
        }
      }

      const orgUsersMap = new Map<string, any>();

      // 1. Always include the current Admin
      if (currentAdminId) {
        const adminProfileInDb = userProfilesMap.get(currentAdminId);
        orgUsersMap.set(currentAdminId, {
          id: currentAdminId,
          email: profile?.email || adminProfileInDb?.email || 'Admin',
          displayName: profile?.displayName || adminProfileInDb?.displayName || profile?.email?.split('@')[0] || 'Admin',
          role: adminProfileInDb?.role || profile?.role || 'admin',
          roleId: adminProfileInDb?.roleId || profile?.roleId,
          workspaces: teams.map(t => t.name),
          isSelf: true
        });
      }

      // 2. Add each organization team member
      memberRows.forEach((row: any) => {
        const userId = row.userId;
        if (!userId) return;

        const u = userProfilesMap.get(userId) || row.users || {};
        const teamObj = teams.find(t => t.id === row.teamId);
        const teamName = teamObj?.name || 'Workspace';

        if (!orgUsersMap.has(userId)) {
          orgUsersMap.set(userId, {
            id: userId,
            email: u.email || 'No email',
            displayName: u.displayName || u.email?.split('@')[0] || 'User',
            role: u.role || 'user',
            roleId: u.roleId,
            workspaces: [teamName],
            workspaceRoles: [{ teamId: row.teamId, teamName, role: row.role }],
            isSelf: userId === currentAdminId
          });
        } else {
          const existing = orgUsersMap.get(userId);
          if (!existing.workspaces.includes(teamName)) {
            existing.workspaces.push(teamName);
          }
          if (!existing.workspaceRoles) existing.workspaceRoles = [];
          existing.workspaceRoles.push({ teamId: row.teamId, teamName, role: row.role });
        }
      });

      const list = Array.from(orgUsersMap.values()).sort((a, b) =>
        (a.displayName || a.email || '').localeCompare(b.displayName || b.email || '')
      );

      setOrganizationUsers(list);
    } catch (err) {
      console.warn('Exception fetching organization members:', err);
    } finally {
      setLoadingUsers(false);
    }
  };

  const handleDeleteUser = (u: any) => {
    if (u.id === profile?.uid) {
      alert("You cannot remove your own account from this view.");
      return;
    }
    // Security check: ensure target is in this admin's organization
    if (!organizationUsers.some(orgUser => orgUser.id === u.id)) {
      alert("Unauthorized: You can only manage members from your organization.");
      return;
    }
    setUserToDelete({ id: u.id, name: u.displayName || 'Unnamed User', email: u.email });
  };

  const confirmDeleteUser = async () => {
    if (!userToDelete) return;
    // Security check: verify member belongs to this admin's organization
    if (!organizationUsers.some(orgUser => orgUser.id === userToDelete.id)) {
      alert("Unauthorized: You can only manage members from your organization.");
      return;
    }

    setIsDeletingUser(true);
    try {
      const adminTeamIds = (teams || []).map(t => t.id).filter(Boolean);

      // 1. Remove member from all of this Admin's organization workspaces
      if (adminTeamIds.length > 0) {
        for (const tId of adminTeamIds) {
          const { error } = await supabase.from('team_members').delete().match({ teamId: tId, userId: userToDelete.id });
          if (error) throw error;
        }
      }

      setOrganizationUsers(prev => prev.filter(u => u.id !== userToDelete.id));
      setActionSuccessMsg(`Successfully removed ${userToDelete.name} from your workspaces.`);
      setUserToDelete(null);
      setTimeout(() => setActionSuccessMsg(null), 5000);
    } catch (err: any) {
      alert("Failed to remove member: " + err.message);
    } finally {
      setIsDeletingUser(false);
    }
  };

  const handleUpdateWorkspaceRole = async (u: any, teamId: string, teamName: string, newRole: string) => {
    setUpdatingUserId(u.id);
    setActionSuccessMsg(null);
    try {
      await updateTeamMemberRole(teamId, u.id, newRole);
      setOrganizationUsers(prev => prev.map(x => x.id === u.id
        ? { ...x, workspaceRoles: x.workspaceRoles.map((w: any) => w.teamId === teamId ? { ...w, role: newRole } : w) }
        : x));
      setActionSuccessMsg(`Updated ${u.displayName}'s role in ${teamName} to ${newRole}.`);
      setTimeout(() => setActionSuccessMsg(null), 5000);
    } catch (err: any) {
      alert("Failed to update role: " + err.message);
    } finally {
      setUpdatingUserId(null);
    }
  };

  const handleInviteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail.trim()) return;
    const targetTeamId = inviteTargetTeamId || teams[0]?.id;
    if (!targetTeamId) {
      setInviteError("Please create a workspace first before inviting members.");
      return;
    }

    setIsInviting(true);
    setInviteError('');
    setInviteSuccess('');
    try {
      const res = await addTeamMember(targetTeamId, inviteEmail.trim(), inviteRole);
      setInviteSuccess(res.message || `Invitation processed for ${inviteEmail}!`);
      setInviteEmail('');
      await fetchOrganizationMembers();
      setTimeout(() => {
        setIsInviteModalOpen(false);
        setInviteSuccess('');
      }, 6000);
    } catch (err: any) {
      setInviteError(err.message || 'Failed to invite this person.');
    } finally {
      setIsInviting(false);
    }
  };

  const settingsTeam = allTeams.find(t => t.id === settingsTeamId);
  const settingsOrganization = organizations.find(o => o.id === settingsTeam?.organizationId && o.myRole === 'admin');
  const [confirmApply, setConfirmApply] = useState(false);

  const handleApplyToOrganization = async () => {
    setConfirmApply(false);
    try {
      const count = await applyToOrganization(settingsTeamId);
      setActionSuccessMsg(`Copied to ${count} other ${count === 1 ? 'workspace' : 'workspaces'}. New workspaces will start with these settings too.`);
      setTimeout(() => setActionSuccessMsg(null), 8000);
    } catch (err: any) {
      alert('Could not copy the settings: ' + err.message);
    }
  };

  // Filtered members by search query
  const filteredUsers = useMemo(() => {
    if (!userSearch.trim()) return organizationUsers;
    const q = userSearch.toLowerCase();
    return organizationUsers.filter(u => 
      (u.displayName || '').toLowerCase().includes(q) || 
      (u.email || '').toLowerCase().includes(q) ||
      (u.workspaceRoles || []).some((w: any) => w.role.toLowerCase().includes(q))
    );
  }, [organizationUsers, userSearch]);

  // Role Management State
  const [editingRole, setEditingRole] = useState<Partial<AppRole> | null>(null);

  if (workspaceLoading && !canManageAnySettings) {
    return <div className="p-8 text-center text-slate-500">Loading...</div>;
  }

  if (!canManageAnySettings) {
    return <div className="p-8 text-center text-slate-500">You do not have permission to view this page.</div>;
  }

  const handleSaveGlobal = async () => {
    setSaving(true);
    setSuccess(false);
    try {
      await updateSettings(settingsTeamId, {
        testCasesHiddenColumns,
        defectsHiddenColumns,
        profileRestriction
      });
      setSuccess(true);
      setTimeout(() => setSuccess(false), 3000);
    } catch (err: any) {
      alert('Could not save the settings: ' + err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveRole = async () => {
    const name = editingRole?.name?.trim();
    if (!editingRole || !name) return;
    if (['owner', 'member', 'viewer', 'admin', 'super_admin', 'user', 'manager'].includes(name.toLowerCase())) {
      alert(`"${name}" is a built-in role. Please choose another name.`);
      return;
    }
    try {
      if (editingRole.id) {
        await updateRole(editingRole.id, { name, permissions: editingRole.permissions });
      } else {
        await createRole(settingsTeamId, name, editingRole.permissions || {
          manageSettings: false, manageTeam: false, viewTestCases: true, viewDefects: true, editProfile: true
        });
      }
      setEditingRole(null);
      await refreshProfile();
    } catch (err: any) {
      console.error(err);
      alert(err.code === '23505' ? 'This workspace already has a role with that name.' : 'Could not save the role: ' + err.message);
    }
  };

  const toggleColumn = (setter: React.Dispatch<React.SetStateAction<string[]>>, col: string) => {
    setter(prev => prev.includes(col) ? prev.filter(c => c !== col) : [...prev, col]);
  };

  const availableTestColumns = ['ID', 'Test Case', 'Functionality', 'Steps', 'Expected Result', 'Actual Result', 'Assigned To', 'Status', 'Comments'];
  const availableDefectColumns = ['ID', 'Title & Description', 'Severity', 'Priority', 'Assigned To', 'Status'];

  return (
    <div className="max-w-4xl mx-auto space-y-8 pb-12">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-500">Manage settings and custom roles. Each workspace has its own.</p>
        <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
          Workspace
          <select
            value={settingsTeamId}
            onChange={(e) => setChosenTeamId(e.target.value)}
            className="border border-slate-300 rounded-md px-3 py-2 text-sm bg-white focus:ring-blue-500 focus:border-blue-500"
          >
            {settingsTeams.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </label>
      </div>

      {settingsOrganization && (
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-blue-900 flex-1 min-w-[240px]">
            Want the same everywhere? Copy the saved settings and custom roles of <strong>{settingsTeam?.name}</strong> to all workspaces in {settingsOrganization.name}.
          </p>
          <button type="button" onClick={() => setConfirmApply(true)} className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-md text-sm font-medium cursor-pointer">
            Apply to all workspaces
          </button>
        </div>
      )}
      <ConfirmModal
        isOpen={confirmApply}
        title="Apply to all workspaces?"
        message={`The settings of every other workspace in ${settingsOrganization?.name} will be replaced, and custom roles with the same name will be updated. Their other roles stay. New workspaces will start with these settings too.`}
        confirmText="Apply to all"
        cancelText="Cancel"
        onConfirm={handleApplyToOrganization}
        onCancel={() => setConfirmApply(false)}
        variant="primary"
      />

      <div className="bg-white rounded-lg shadow border border-slate-200 overflow-hidden">
        <div className="p-6 border-b border-slate-200">
          <h2 className="text-lg font-medium text-slate-800 mb-4">View Customization</h2>
          
          <div className="space-y-6">
            <div>
              <h3 className="text-sm font-semibold text-slate-700 mb-2">Test Cases Hidden Columns</h3>
              <div className="flex flex-wrap gap-2">
                {availableTestColumns.map(col => (
                  <label key={col} className="flex items-center space-x-2 bg-slate-50 px-3 py-1.5 rounded border border-slate-200 cursor-pointer hover:bg-slate-100">
                    <input 
                      type="checkbox" 
                      checked={testCasesHiddenColumns.includes(col)} 
                      onChange={() => toggleColumn(setTestCasesHiddenColumns, col)}
                      className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                    <span className="text-sm text-slate-700">Hide {col}</span>
                  </label>
                ))}
              </div>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-slate-700 mb-2">Defects Hidden Columns</h3>
              <div className="flex flex-wrap gap-2">
                {availableDefectColumns.map(col => (
                  <label key={col} className="flex items-center space-x-2 bg-slate-50 px-3 py-1.5 rounded border border-slate-200 cursor-pointer hover:bg-slate-100">
                    <input 
                      type="checkbox" 
                      checked={defectsHiddenColumns.includes(col)} 
                      onChange={() => toggleColumn(setDefectsHiddenColumns, col)}
                      className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                    <span className="text-sm text-slate-700">Hide {col}</span>
                  </label>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="p-6 border-b border-slate-200">
          <h2 className="text-lg font-medium text-slate-800 mb-4">Security & Access</h2>
          
          <div>
            <h3 className="text-sm font-semibold text-slate-700 mb-2">Profile Restrictions</h3>
            <select 
              value={profileRestriction}
              onChange={(e) => setProfileRestriction(e.target.value as any)}
              className="mt-1 block w-full pl-3 pr-10 py-2 text-base border-slate-300 focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm rounded-md bg-white"
            >
              <option value="none">Allow users to view and edit their profile</option>
              <option value="readonly">Users can view but not edit their profile</option>
              <option value="hidden">Hide profile page from users completely</option>
            </select>
          </div>
        </div>

        <div className="bg-slate-50 p-4 flex items-center justify-end space-x-3">
          {success && <span className="text-sm text-green-600 flex items-center"><CheckIcon className="w-4 h-4 mr-1" /> Saved successfully</span>}
          <button
            onClick={handleSaveGlobal}
            disabled={saving}
            className="flex items-center px-4 py-2 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50"
          >
            <Save size={16} className="mr-2" />
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>
      </div>

      {/* Organization Members Section (Strictly scoped to Admin's organization) */}
      <div className="bg-white rounded-lg shadow border border-slate-200 overflow-hidden">
        <div className="p-6 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <Building2 className="text-blue-600" size={20} />
              <h2 className="text-lg font-semibold text-slate-800">Workspace Members</h2>
            </div>
            <p className="text-sm text-slate-500 mt-1">
              View and manage team members, roles, and workspace access in the workspaces you own.
            </p>
          </div>
          
          <div className="flex items-center gap-2.5">
            <span className="text-xs font-medium px-2.5 py-1 bg-slate-100 text-slate-700 rounded-full border border-slate-200">
              {organizationUsers.length} {organizationUsers.length === 1 ? 'member' : 'members'}
            </span>
            {teams.length > 0 && (
              <button
                onClick={() => {
                  setInviteEmail('');
                  setInviteRole('member');
                  setInviteTargetTeamId((teams.find(t => t.id === activeTeam?.id) || teams[0])?.id || '');
                  setInviteError('');
                  setInviteSuccess('');
                  setIsInviteModalOpen(true);
                }}
                className="flex items-center px-3 py-1.5 bg-blue-600 text-white rounded-md text-xs font-medium hover:bg-blue-700 transition-colors shadow-sm"
              >
                <UserPlus size={14} className="mr-1.5" />
                Invite Member
              </button>
            )}
          </div>
        </div>

        {/* Search bar & notification banner */}
        <div className="p-4 bg-slate-50 border-b border-slate-200 space-y-3">
          <div className="relative">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Filter members by name, email, or role..."
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 text-xs rounded-md border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
            />
            {userSearch && (
              <button 
                onClick={() => setUserSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X size={14} />
              </button>
            )}
          </div>

          {actionSuccessMsg && (
            <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-md text-emerald-800 text-xs flex items-center gap-2 animate-in fade-in duration-150">
              <CheckCircle2 size={15} className="text-emerald-600 shrink-0" />
              <span>{actionSuccessMsg}</span>
            </div>
          )}
        </div>
        
        <div className="p-0">
          {loadingUsers ? (
            <div className="p-8 text-center text-slate-500 text-sm flex items-center justify-center gap-2">
              <span className="w-4 h-4 border-2 border-blue-600 border-t-transparent rounded-full animate-spin"></span>
              <span>Loading members...</span>
            </div>
          ) : filteredUsers.length === 0 ? (
            <div className="p-8 text-center text-slate-500 text-sm">
              {userSearch ? (
                <>No members match &quot;{userSearch}&quot;.</>
              ) : (
                <>No other members found. Click <strong>Invite Member</strong> to add colleagues.</>
              )}
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {filteredUsers.map(u => {
                const isMemberOwner = (u.workspaceRoles || []).some((w: any) => w.role === 'owner');
                return (
                  <div key={u.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50 transition-colors">
                    <div className="flex items-center min-w-0">
                      <div className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-sm mr-3 shrink-0 ${
                        u.isSelf
                          ? 'bg-blue-600 text-white shadow-sm'
                          : isMemberOwner
                          ? 'bg-indigo-100 text-indigo-700'
                          : 'bg-slate-200 text-slate-700'
                      }`}>
                        {(u.displayName || u.email || 'U').substring(0, 2).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h4 className="font-semibold text-sm text-slate-800 truncate">{u.displayName || 'Unnamed User'}</h4>
                          {u.isSelf && (
                            <span className="px-1.5 py-0.5 text-[10px] uppercase tracking-wider font-bold bg-blue-100 text-blue-700 rounded-full">
                              You
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 truncate">{u.email}</p>
                        
                        {/* Workspaces Badges in Organization */}
                        {u.workspaces && u.workspaces.length > 0 && (
                          <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                            <span className="text-[10px] text-slate-400">Workspaces:</span>
                            {u.workspaces.map((wsName: string) => (
                              <span key={wsName} className="px-1.5 py-0.2 bg-slate-100 text-slate-600 rounded text-[10px] border border-slate-200">
                                {wsName}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center space-x-3 self-end sm:self-center shrink-0">
                      {updatingUserId === u.id ? (
                        <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs text-slate-500 bg-slate-50 border border-slate-200">
                          <span className="w-3 h-3 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin"></span>
                          <span>Updating...</span>
                        </div>
                      ) : (
                        <div className="space-y-1">
                          {(u.workspaceRoles || []).map((w: any) => (
                            <label key={w.teamId} className="flex items-center justify-end gap-2 text-xs text-slate-500">
                              <span className="truncate max-w-[120px]">{w.teamName}</span>
                              {w.role === 'owner' ? (
                                <span className="w-28 px-2.5 py-1 font-medium text-indigo-700" title="Change owners on the Workspace page">Owner</span>
                              ) : (
                                <select
                                  value={w.role}
                                  onChange={(e) => handleUpdateWorkspaceRole(u, w.teamId, w.teamName, e.target.value)}
                                  className="w-28 font-medium rounded-md px-2.5 py-1 border border-slate-300 bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer hover:border-slate-400"
                                  title="Update member workspace role"
                                >
                                  <option value="member">Member</option>
                                  <option value="viewer">Viewer</option>
                                  {rolesFor(w.teamId).map(r => (
                                    <option key={r.id} value={r.name}>{r.name}</option>
                                  ))}
                                  {!['member', 'viewer'].includes(w.role) && !rolesFor(w.teamId).some(r => r.name === w.role) && (
                                    <option value={w.role}>{w.role}</option>
                                  )}
                                </select>
                              )}
                            </label>
                          ))}
                        </div>
                      )}

                      {!u.isSelf ? (
                        <button
                          onClick={() => handleDeleteUser(u)}
                          className="text-slate-400 hover:text-red-600 p-1.5 rounded-md hover:bg-red-50 transition-colors"
                          title="Remove from all workspaces you own"
                        >
                          <Trash2 size={16} />
                        </button>
                      ) : (
                        <div className="w-7"></div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Invite Member Modal */}
      {isInviteModalOpen && (
        <div className="fixed inset-0 bg-slate-900/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="px-6 py-4 border-b border-slate-200 flex justify-between items-center bg-slate-50">
              <div className="flex items-center gap-2">
                <UserPlus size={18} className="text-blue-600" />
                <h3 className="text-base font-semibold text-slate-800">Invite Member</h3>
              </div>
              <button onClick={() => setIsInviteModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleInviteSubmit} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Colleague&apos;s Email Address</label>
                <div className="relative">
                  <Mail size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="email"
                    required
                    placeholder="alex@company.com"
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-md focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Target Workspace</label>
                <select
                  value={inviteTargetTeamId || teams[0]?.id || ''}
                  onChange={(e) => { setInviteTargetTeamId(e.target.value); setInviteRole('member'); }}
                  className="w-full border border-slate-300 rounded-md px-3 py-2 text-sm focus:ring-blue-500 focus:border-blue-500 bg-white"
                >
                  {teams.map(t => (
                    <option key={t.id} value={t.id}>{t.name}</option>
                  ))}
                </select>
                <p className="text-[11px] text-slate-400 mt-1">Colleague will be added to this workspace.</p>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Workspace Role</label>
                <select
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value)}
                  className="w-full border border-slate-300 rounded-md px-3 py-2 text-sm focus:ring-blue-500 focus:border-blue-500 bg-white"
                >
                  <option value="member">Workspace Member</option>
                  <option value="owner">Workspace Owner</option>
                  <option value="viewer">Workspace Viewer</option>
                  {rolesFor(inviteTargetTeamId || teams[0]?.id).map(r => (
                    <option key={r.id} value={r.name}>{r.name}</option>
                  ))}
                </select>
              </div>

              {inviteError && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-md text-red-700 text-xs flex items-start gap-2">
                  <AlertCircle size={15} className="shrink-0 mt-0.5" />
                  <span>{inviteError}</span>
                </div>
              )}

              {inviteSuccess && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-md text-emerald-800 text-xs flex items-center gap-2">
                  <CheckCircle2 size={15} className="text-emerald-600 shrink-0" />
                  <span>{inviteSuccess}</span>
                </div>
              )}

              <div className="pt-2 flex justify-end space-x-3">
                <button
                  type="button"
                  onClick={() => setIsInviteModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-md transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isInviting || !inviteEmail.trim()}
                  className="px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded-md transition-colors shadow-sm flex items-center gap-2"
                >
                  {isInviting ? (
                    <>
                      <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                      <span>Sending Invite...</span>
                    </>
                  ) : (
                    <span>Send Invite</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete User Confirmation Modal */}
      {userToDelete && (
        <div className="fixed inset-0 bg-slate-900/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="p-6">
              <div className="w-12 h-12 rounded-full bg-red-100 text-red-600 flex items-center justify-center mx-auto mb-4">
                <Trash2 size={24} />
              </div>
              <h3 className="text-lg font-bold text-slate-900 text-center mb-1">Remove Member from Your Workspaces</h3>
              <p className="text-sm text-slate-500 text-center mb-4">
                Are you sure you want to remove <strong className="text-slate-800">{userToDelete.name}</strong> ({userToDelete.email}) from the workspaces you own?
              </p>
              <div className="p-3 bg-red-50 border border-red-200 rounded-md text-xs text-red-700 space-y-1">
                <div className="font-semibold flex items-center gap-1">
                  <AlertCircle size={14} />
                  <span>Access Revocation</span>
                </div>
                <div>• User will be removed from all workspaces you own</div>
                <div>• User will no longer have access to test cases, defects, or projects in them</div>
              </div>
            </div>
            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex justify-end space-x-3">
              <button
                type="button"
                disabled={isDeletingUser}
                onClick={() => setUserToDelete(null)}
                className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-200 rounded-md transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeletingUser}
                onClick={confirmDeleteUser}
                className="px-4 py-2 text-sm font-medium text-white bg-red-600 hover:bg-red-700 disabled:opacity-50 rounded-md transition-colors flex items-center gap-2 shadow-sm"
              >
                {isDeletingUser ? (
                  <>
                    <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                    <span>Removing...</span>
                  </>
                ) : (
                  <span>Remove from Workspaces</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="bg-white rounded-lg shadow border border-slate-200 overflow-hidden">
        <div className="p-6 flex justify-between items-center border-b border-slate-200">
            <h2 className="text-lg font-medium text-slate-800">Role Management</h2>
            <button 
              onClick={() => setEditingRole({ name: '', permissions: { manageSettings: false, manageTeam: false, viewTestCases: true, viewDefects: true, editProfile: true } })}
              className="flex items-center text-sm font-medium text-blue-600 hover:text-blue-700"
            >
              <Plus size={16} className="mr-1" /> Add Role
            </button>
        </div>
        
        <div className="p-6">
          {roles.length === 0 ? (
            <p className="text-sm text-slate-500">This workspace has no custom roles. Owner, Member and Viewer are always available.</p>
          ) : (
            <div className="space-y-4">
              {roles.map(role => (
                  <div key={role.id} className="p-4 border border-slate-200 rounded-md flex justify-between items-start hover:border-blue-300 transition-colors bg-white">
                    <div>
                      <div className="font-semibold text-slate-800">{role.name}</div>
                      <div className="flex flex-wrap gap-2 mt-2">
                        {Object.entries(role.permissions).map(([key, val]) => val && (
                          <span key={key} className="px-2 py-1 bg-slate-100 text-slate-600 text-xs rounded-md border border-slate-200">
                            {key}
                          </span>
                        ))}
                      </div>
                    </div>
                    <div className="flex space-x-2">
                      <button onClick={() => setEditingRole(role)} className="p-1.5 text-slate-400 hover:text-blue-600 transition-colors"><Edit2 size={16} /></button>
                      <button onClick={() => deleteRole(role.id).catch(err => alert('Could not delete the role: ' + err.message))} className="p-1.5 text-slate-400 hover:text-red-600 transition-colors"><Trash2 size={16} /></button>
                    </div>
                  </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {editingRole && (
        <div className="fixed inset-0 bg-slate-900/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-md overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex justify-between items-center">
              <h3 className="text-lg font-semibold text-slate-800">{editingRole.id ? 'Edit Role' : 'Create Role'}</h3>
              <button onClick={() => setEditingRole(null)} className="text-slate-400 hover:text-slate-600">
                <X size={20} />
              </button>
            </div>
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Role Name</label>
                <input 
                  type="text" 
                  value={editingRole.name} 
                  onChange={e => setEditingRole({ ...editingRole, name: e.target.value })}
                  className="w-full border border-slate-300 rounded-md px-3 py-2 text-sm focus:ring-blue-500 focus:border-blue-500"
                  placeholder="e.g. Editor, Developer, Client"
                />
              </div>
              
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">Permissions</label>
                <div className="space-y-2">
                  {['manageSettings', 'viewTestCases', 'viewDefects'].map(perm => (
                    <label key={perm} className="flex items-center space-x-2">
                      <input 
                        type="checkbox"
                        checked={!!editingRole.permissions?.[perm]}
                        onChange={e => setEditingRole({
                          ...editingRole, 
                          permissions: { ...editingRole.permissions, [perm]: e.target.checked }
                        })}
                        className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                      />
                      <span className="text-sm text-slate-700">{perm}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>
            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex justify-end space-x-3">
              <button onClick={() => setEditingRole(null)} className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-md">Cancel</button>
              <button onClick={handleSaveRole} disabled={!editingRole.name} className="px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-md disabled:opacity-50">Save Role</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function CheckIcon(props: any) {
  return (
    <svg {...props} fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
    </svg>
  );
}
