import React, { useState, useEffect } from 'react';
import { useWorkspaceRole } from '../hooks/useWorkspaceRole';
import { useAuth } from '../context/AuthContext';
import { useWorkspace } from '../context/WorkspaceContext';
import { useQA } from '../context/QAContext';
import { useSettings } from '../context/SettingsContext';
import { supabase } from '../lib/supabase';
import ConfirmModal from '../components/ConfirmModal';
import { Users, Shield, User, Copy, Check, Plus, Trash2, Edit2, X, Folder, Archive, ArchiveRestore, Mail, Send, CheckCircle, AlertCircle, ExternalLink, Key, Crown, ArrowRightLeft, ChevronDown, UserCheck } from 'lucide-react';

export default function Team() {
  const { profile } = useAuth();
  const { projects, releases, updateProject, updateRelease } = useQA();
  const { 
    teams, 
    organizations,
    activeTeam, 
    setActiveTeam, 
    createTeam, 
    deleteTeam, 
    updateTeam, 
    teamMembers, 
    fetchTeamMembers, 
    pendingInvites,
    cancelInvite,
    addTeamMember, 
    updateTeamMemberRole,
    transferWorkspaceOwnership,
    getMemberActivationLink,
    removeTeamMember 
  } = useWorkspace();
  const [showArchived, setShowArchived] = useState(false);
  
  const customRoles = useSettings().rolesFor(activeTeam?.id);
  
  const [newTeamName, setNewTeamName] = useState('');
  const [newTeamOrganization, setNewTeamOrganization] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState('member');
  const [copied, setCopied] = useState(false);
  const [isCreatingTeam, setIsCreatingTeam] = useState(false);
  const [isInviting, setIsInviting] = useState(false);
  const [inviteError, setInviteError] = useState('');
  const [inviteSuccess, setInviteSuccess] = useState('');
  const [lastDirectLink, setLastDirectLink] = useState('');
  const [copiedDirectLink, setCopiedDirectLink] = useState(false);
  const [actionLoadingEmail, setActionLoadingEmail] = useState<string | null>(null);
  const [actionSuccessMsg, setActionSuccessMsg] = useState<string | null>(null);
  const [confirmModal, setConfirmModal] = useState(false);
  const [updatingMemberId, setUpdatingMemberId] = useState<string | null>(null);
  const [ownerModalMember, setOwnerModalMember] = useState<any | null>(null);

  const { isOwner: canManageWorkspace, forTeam, ownedTeams, loading: rolesLoading } = useWorkspaceRole();

  const publicAppUrl = window.location.origin.replace('ais-dev-', 'ais-pre-');

  useEffect(() => {
    if (activeTeam) {
      fetchTeamMembers(activeTeam.id);
      setInviteEmail('');
      setInviteRole('member');
      setInviteError('');
      setInviteSuccess('');
      setLastDirectLink('');
    }
  }, [activeTeam]);

  const handleCreateTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTeamName.trim()) return;
    try {
      await createTeam(newTeamName, newTeamOrganization || (organizations.length > 1 ? (organizations.find(o => o.myRole === 'admin') || organizations[0]).id : undefined));
      setNewTeamName('');
      setIsCreatingTeam(false);
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTeam || !inviteEmail.trim()) return;
    
    setInviteError('');
    setInviteSuccess('');
    setLastDirectLink('');
    setIsInviting(true);
    try {
      const result = await addTeamMember(activeTeam.id, inviteEmail, inviteRole);
      setInviteSuccess(result.message || `Invitation successfully processed for ${inviteEmail}!`);
      if (result.directLink) {
        setLastDirectLink(result.directLink);
      }
      setInviteEmail('');
      setInviteRole('member');
    } catch (err: any) {
      setInviteError(err.message || 'Failed to invite user.');
    } finally {
      setIsInviting(false);
    }
  };

  const handleResendInvite = async (email: string, role: string) => {
    if (!activeTeam) return;
    setActionLoadingEmail(email);
    setInviteError('');
    setInviteSuccess('');
    try {
      const result = await addTeamMember(activeTeam.id, email, role);
      setInviteSuccess(result.message);
    } catch (err: any) {
      setInviteError(err.message || 'Failed to resend invite.');
    } finally {
      setActionLoadingEmail(null);
    }
  };

  const handleCancelInvite = async (id: string) => {
    setInviteError('');
    setInviteSuccess('');
    try {
      await cancelInvite(id);
    } catch (err: any) {
      setInviteError(err.message || 'Failed to cancel invite.');
    }
  };

  const handleCopyLink = () => {
    navigator.clipboard.writeText(publicAppUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleCopyDirectLink = (url: string) => {
    navigator.clipboard.writeText(url);
    setCopiedDirectLink(true);
    setTimeout(() => setCopiedDirectLink(false), 2500);
  };

  const handleGetMemberLink = async (email: string) => {
    setActionLoadingEmail(email);
    setActionSuccessMsg(null);
    setLastDirectLink('');
    try {
      const res = await getMemberActivationLink(email);
      setActionSuccessMsg(`If ${email} has an account, a link to set their password is on its way.`);
      setTimeout(() => setActionSuccessMsg(null), 8000);
      if (res.directLink) {
        setLastDirectLink(res.directLink);
      }
    } catch (err: any) {
      alert(err.message || 'Failed to generate activation link');
    } finally {
      setActionLoadingEmail(null);
    }
  };

  const handleUpdateRole = async (userId: string, newRole: string) => {
    if (!activeTeam) return;
    const member = teamMembers.find(m => m.userId === userId);
    const memberName = member?.users?.displayName || member?.users?.email || 'User';

    const ownerCount = teamMembers.filter(m => m.role === 'owner').length;
    if (member?.role === 'owner' && newRole !== 'owner' && ownerCount <= 1) {
      alert("A workspace must have at least one Owner. Please promote another user to Owner before demoting this Owner.");
      return;
    }

    setUpdatingMemberId(userId);
    setActionSuccessMsg(null);
    try {
      await updateTeamMemberRole(activeTeam.id, userId, newRole);
      const roleLabel = newRole === 'owner' ? 'Workspace Owner' : newRole === 'viewer' ? 'Workspace Viewer' : newRole === 'member' ? 'Workspace Member' : newRole;
      setActionSuccessMsg(`Successfully updated ${memberName}'s role to ${roleLabel}.`);
      setTimeout(() => setActionSuccessMsg(null), 5000);
    } catch (err: any) {
      alert("Failed to update member role: " + err.message);
    } finally {
      setUpdatingMemberId(null);
    }
  };

  const handlePromoteToOwner = async (targetUserId: string, transferSoleOwnership: boolean) => {
    if (!activeTeam) return;
    const member = teamMembers.find(m => m.userId === targetUserId);
    const memberName = member?.users?.displayName || member?.users?.email || 'User';

    setUpdatingMemberId(targetUserId);
    setActionSuccessMsg(null);
    try {
      if (transferSoleOwnership && profile?.uid) {
        await transferWorkspaceOwnership(activeTeam.id, targetUserId, profile.uid);
        setActionSuccessMsg(`Successfully transferred Workspace Ownership to ${memberName}.${organizations.some(o => o.id === activeTeam.organizationId && o.myRole === 'admin') ? ' You stay an Owner, because you are an admin of the organization.' : ' You are now a Workspace Member.'}`);
      } else {
        await updateTeamMemberRole(activeTeam.id, targetUserId, 'owner');
        setActionSuccessMsg(`Successfully set ${memberName} as Workspace Owner.`);
      }
      setOwnerModalMember(null);
      setTimeout(() => setActionSuccessMsg(null), 5000);
    } catch (err: any) {
      alert("Failed to assign Owner role: " + err.message);
    } finally {
      setUpdatingMemberId(null);
    }
  };

  if (rolesLoading && teams.length === 0) {
    return <div className="p-8 text-center text-slate-500">Loading...</div>;
  }

  // Someone with no workspace yet can come here to create their first one.
  if (!profile || (teams.length > 0 && ownedTeams.length === 0)) {
    return <div className="p-8 text-center text-slate-500">Only workspace owners can manage members. Ask an owner if you need a change.</div>;
  }

    const handleToggleArchiveWorkspace = async (id: string, isArchived: boolean, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await updateTeam(id, { isArchived: !isArchived });
      
      const relatedProjects = projects.filter(p => p.teamId === id);
      const relatedProjectIds = relatedProjects.map(p => p.id);
      const relatedReleases = releases.filter(r => relatedProjectIds.includes(r.projectId));

      // Cascade archive status to projects
      for (const p of relatedProjects) {
        if (!!p.isArchived === isArchived) {
          await updateProject(p.id, { isArchived: !isArchived });
        }
      }

      // Cascade archive status to releases
      for (const r of relatedReleases) {
        if (!!r.isArchived === isArchived) {
          await updateRelease(r.id, { isArchived: !isArchived });
        }
      }
    } catch (error: any) {
      alert("Failed to archive workspace: " + error.message);
    }
  };

  return (
    <div className="flex flex-col h-full space-y-6">
      <div className="flex items-center justify-between">
        <p className="text-sm text-slate-500">Manage workspaces, project isolation, and team members.</p>
        <button
          onClick={() => setIsCreatingTeam(true)}
          className="flex items-center px-4 py-2 bg-blue-600 text-white rounded-md shadow-sm text-sm font-medium hover:bg-blue-700 transition-colors"
        >
          <Plus size={18} className="mr-2" />
          New Workspace
        </button>
      </div>

      {isCreatingTeam && (
        <form onSubmit={handleCreateTeam} className="bg-white p-4 rounded-lg shadow border border-slate-200 flex gap-4 items-center">
          <input 
            autoFocus
            type="text" 
            placeholder="Workspace Name (e.g. Acme Corp)" 
            className="flex-1 rounded-md border-slate-300 focus:border-blue-500 focus:ring-blue-500"
            value={newTeamName}
            onChange={e => setNewTeamName(e.target.value)}
          />
          {organizations.length > 1 && (
            <select aria-label="Organization" value={newTeamOrganization || (organizations.find(o => o.myRole === 'admin') || organizations[0]).id} onChange={e => setNewTeamOrganization(e.target.value)} className="rounded-md border border-slate-300 px-3 py-2 text-sm bg-white">
              {organizations.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
            </select>
          )}
          <button type="submit" className="px-4 py-2 bg-blue-600 text-white rounded-md text-sm font-medium">Save Workspace</button>
          <button type="button" onClick={() => setIsCreatingTeam(false)} className="px-4 py-2 bg-slate-100 text-slate-600 rounded-md text-sm font-medium">Cancel</button>
        </form>
      )}

      <div className="flex gap-6 h-full min-h-[400px]">
        {/* Sidebar for Teams */}
        <div className="w-64 bg-white rounded-lg shadow border border-slate-200 overflow-hidden flex flex-col">
          <div className="p-4 bg-slate-50 border-b border-slate-200 font-medium text-slate-700 flex justify-between items-center">
            <span>My Workspaces</span>
            <button onClick={() => setShowArchived(!showArchived)} className="text-slate-400 hover:text-blue-500" title={showArchived ? "Hide Archived" : "Show Archived"}>
              <Archive size={14} />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-2">
            {teams.length === 0 ? (
              <p className="text-sm text-slate-500 p-4 text-center">No workspaces found.</p>
            ) : (
              teams.filter(t => showArchived ? true : !t.isArchived).map(team => (
                <div
                  key={team.id}
                  onClick={() => setActiveTeam(team)}
                  className={`w-full text-left px-3 py-2 rounded-md mb-1 flex items-center justify-between group cursor-pointer ${activeTeam?.id === team.id ? 'bg-blue-50 text-blue-700 font-medium' : 'hover:bg-slate-50 text-slate-700'}`}
                >
                  <span className="flex items-center truncate">
                    <Folder size={16} className={`mr-2 ${activeTeam?.id === team.id ? 'text-blue-500' : 'text-slate-400'}`} />
                    <span className="truncate">{team.name}</span>
                      {team.isArchived && (
                        <span className="ml-2 bg-slate-200 text-slate-600 px-1.5 py-0.5 rounded text-[10px] font-medium uppercase">Archived</span>
                      )}
                  </span>
                  <div className="opacity-0 group-hover:opacity-100 flex items-center transition-opacity">
                    {forTeam(team.id).isOwner && (
                      <button onClick={(e) => handleToggleArchiveWorkspace(team.id, team.isArchived, e)} className="text-slate-400 hover:text-amber-500 p-1" title="Toggle Archive">
                        {team.isArchived ? <ArchiveRestore size={14} /> : <Archive size={14} />}
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Main Content for Active Team */}
        <div className="flex-1 bg-white rounded-lg shadow border border-slate-200 overflow-hidden flex flex-col">
          {activeTeam ? (
            <>
              <div className="p-6 border-b border-slate-200 flex justify-between items-start">
                <div>
                  <h2 className="text-lg font-semibold text-slate-800">{activeTeam.name} Members</h2>
                  <p className="text-sm text-slate-500">Manage who has access to this workspace.</p>
                </div>
                <div className="flex items-center gap-3">
                  {canManageWorkspace && (
                    <button 
                      onClick={() => setConfirmModal(true)}
                      className="flex items-center px-3 py-1.5 border border-red-200 rounded-md shadow-sm text-xs font-medium text-red-600 bg-red-50 hover:bg-red-100 transition-colors"
                    >
                      <Trash2 size={14} className="mr-1.5" />
                      Delete Workspace
                    </button>
                  )}
                  <button 
                    onClick={handleCopyLink}
                    title={`Public App URL: ${publicAppUrl}`}
                    className="flex items-center px-3 py-1.5 border border-slate-300 rounded-md shadow-sm text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 transition-colors"
                  >
                    {copied ? <Check size={14} className="mr-1.5 text-green-500" /> : <Copy size={14} className="mr-1.5" />}
                    {copied ? 'Copied Public Link' : 'Public App Link'}
                  </button>
                </div>
              </div>
              
              <div className="p-6 border-b border-slate-200 bg-slate-50">
                <div className="mb-4 p-3 bg-blue-50/70 border border-blue-200/60 rounded-md text-xs text-blue-900 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-blue-950">Public URL for Team:</span>
                    <span className="font-mono text-[11px] bg-blue-100/80 text-blue-900 px-2 py-0.5 rounded select-all break-all">{publicAppUrl}</span>
                  </div>
                  <button 
                    type="button" 
                    onClick={handleCopyLink} 
                    className="text-blue-700 hover:text-blue-900 font-medium flex items-center gap-1 shrink-0"
                  >
                    {copied ? <Check size={13} className="text-green-600" /> : <Copy size={13} />}
                    {copied ? 'Copied' : 'Copy'}
                  </button>
                </div>

                {canManageWorkspace && (
                  <>
                <form onSubmit={handleInvite} className="flex gap-4 items-center">
                  <div className="relative flex-1">
                    <Mail size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="email"
                      placeholder="Colleague's Email Address (e.g. alex@company.com)..."
                      required
                      disabled={isInviting}
                      value={inviteEmail}
                      onChange={e => setInviteEmail(e.target.value)}
                      className="w-full pl-9 pr-3 py-2 rounded-md border border-slate-300 text-sm focus:ring-blue-500 focus:border-blue-500 bg-white"
                    />
                  </div>
                  <select
                    value={inviteRole}
                    disabled={isInviting}
                    onChange={e => setInviteRole(e.target.value)}
                    className="rounded-md border border-slate-300 py-2 px-3 text-sm focus:ring-blue-500 focus:border-blue-500 bg-white text-slate-700"
                  >
                    <option value="member">Workspace Member</option>
                    <option value="owner">Workspace Owner</option>
                    <option value="viewer">Workspace Viewer</option>
                    {customRoles.map(r => (
                      <option key={r.id} value={r.name}>{r.name}</option>
                    ))}
                  </select>
                  <button 
                    type="submit" 
                    disabled={isInviting}
                    className="px-4 py-2 bg-slate-800 text-white rounded-md text-sm font-medium hover:bg-slate-700 transition-colors flex items-center gap-2 disabled:opacity-50"
                  >
                    {isInviting ? (
                      <>
                        <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                        Sending Invite...
                      </>
                    ) : (
                      <>
                        <Send size={15} />
                        Send Email Invite
                      </>
                    )}
                  </button>
                </form>

                {inviteSuccess && (
                  <div className="mt-3 p-3 bg-emerald-50 border border-emerald-200 rounded-md text-emerald-800 text-xs flex items-center gap-2">
                    <CheckCircle size={16} className="text-emerald-600 shrink-0" />
                    <span>{inviteSuccess}</span>
                  </div>
                )}

                {lastDirectLink && (
                  <div className="mt-3 p-3 bg-indigo-50 border border-indigo-200 rounded-md flex items-center justify-between gap-3">
                    <div className="text-xs text-indigo-950 truncate">
                      <span className="font-semibold block">Email not arriving? Share this page so they can request a new one:</span>
                      <span className="text-[11px] text-indigo-700 font-mono truncate block mt-0.5">{lastDirectLink}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopyDirectLink(lastDirectLink)}
                      className="shrink-0 px-3 py-1.5 bg-indigo-600 text-white text-xs font-medium rounded hover:bg-indigo-700 flex items-center gap-1.5 transition-colors shadow-sm"
                    >
                      {copiedDirectLink ? <Check size={13} /> : <Copy size={13} />}
                      {copiedDirectLink ? 'Copied Link' : 'Copy Link'}
                    </button>
                  </div>
                )}

                {actionSuccessMsg && (
                  <div className="mt-3 p-3 bg-emerald-50 border border-emerald-200 rounded-md text-emerald-800 text-xs flex items-center gap-2">
                    <CheckCircle size={16} className="text-emerald-600 shrink-0" />
                    <span>{actionSuccessMsg}</span>
                  </div>
                )}

                {inviteError && (
                  <div className="mt-3 p-3 bg-rose-50 border border-rose-200 rounded-md text-rose-700 text-xs flex items-start gap-2">
                    <AlertCircle size={16} className="text-rose-600 shrink-0 mt-0.5" />
                    <span>{inviteError}</span>
                  </div>
                )}

                <p className="text-xs text-slate-500 mt-2">
                  New people get an email with a link to create their account and join. People who already have an account are added straight away, without an email.
                </p>
                  </>
                )}
              </div>

              <div className="flex-1 overflow-y-auto p-6">
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                  {/* Members Column */}
                  <div>
                    {pendingInvites.length > 0 && (
                      <div className="mb-6">
                        <h3 className="text-sm font-semibold text-slate-800 mb-3">Pending Invites</h3>
                        <div className="grid gap-2">
                          {pendingInvites.map(invite => (
                            <div key={invite.id} className="flex items-center justify-between gap-3 p-3 border border-dashed border-slate-300 rounded-lg bg-slate-50">
                              <div className="min-w-0">
                                <div className="text-sm text-slate-800 truncate">{invite.email}</div>
                                <div className="text-xs text-slate-500 capitalize">{invite.role}</div>
                              </div>
                              <div className="flex items-center gap-3 shrink-0 text-xs font-medium">
                                <button
                                  type="button"
                                  onClick={() => handleResendInvite(invite.email, invite.role)}
                                  disabled={actionLoadingEmail === invite.email}
                                  className="text-indigo-700 hover:text-indigo-900 disabled:opacity-50"
                                >
                                  {actionLoadingEmail === invite.email ? 'Sending...' : 'Resend'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleCancelInvite(invite.id)}
                                  className="text-slate-500 hover:text-rose-600"
                                >
                                  Cancel invite
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                    <h3 className="text-sm font-semibold text-slate-800 mb-4 flex items-center justify-between">
                      <span>Workspace Members</span>
                      <span className="text-xs font-normal text-slate-500">{teamMembers.length} {teamMembers.length === 1 ? 'member' : 'members'}</span>
                    </h3>
                    <div className="grid gap-3">
                      {teamMembers.map(member => {
                        const isSelf = profile?.uid === member.userId;
                        const isMemberOwner = member.role === 'owner';
                        const isMemberAdmin = member.role === 'admin';
                        const isMemberViewer = member.role === 'viewer';

                        return (
                          <div key={member.id} className="flex items-center justify-between p-3 border border-slate-100 rounded-lg hover:border-slate-200 bg-white transition-colors">
                            <div className="flex items-center space-x-3 min-w-0">
                              <div className={`w-8 h-8 rounded-full flex items-center justify-center text-white font-medium text-xs shrink-0 ${
                                isMemberOwner ? 'bg-indigo-600' : isMemberAdmin ? 'bg-blue-600' : 'bg-slate-600'
                              }`}>
                                {(member.users?.displayName || member.users?.email || 'U').charAt(0).toUpperCase()}
                              </div>
                              <div className="min-w-0">
                                <div className="font-medium text-sm text-slate-800 flex items-center truncate">
                                  <span className="truncate">{member.users?.displayName || 'Unnamed User'}</span>
                                  {isSelf && (
                                    <span className="ml-2 px-1.5 py-0.5 text-[10px] uppercase tracking-wider font-semibold bg-blue-100 text-blue-700 rounded-full shrink-0">
                                      You
                                    </span>
                                  )}
                                </div>
                                <div className="text-xs text-slate-500 truncate">{member.users?.email}</div>
                              </div>
                            </div>
                            
                            <div className="flex items-center space-x-2 shrink-0">
                              {/* Role Indicator / Selector */}
                              {isSelf ? (
                                <span className={`text-xs font-semibold px-2.5 py-1 rounded-full flex items-center gap-1.5 ${
                                  isMemberOwner ? 'bg-indigo-50 text-indigo-700 border border-indigo-200' :
                                  isMemberViewer ? 'bg-amber-50 text-amber-700 border border-amber-200' :
                                  'bg-slate-100 text-slate-700 border border-slate-200'
                                }`}>
                                  {isMemberOwner && <Crown size={12} className="text-indigo-600" />}
                                  {isMemberOwner ? 'Owner' : isMemberViewer ? 'Viewer' : !member.role || member.role === 'member' ? 'Member' : member.role}
                                </span>
                              ) : canManageWorkspace ? (
                                <div className="flex items-center space-x-1.5">
                                  {updatingMemberId === member.userId ? (
                                    <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs text-slate-500 bg-slate-50 border border-slate-200">
                                      <span className="w-3 h-3 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin"></span>
                                      <span>Saving...</span>
                                    </div>
                                  ) : (
                                    <div className="relative flex items-center">
                                      <select
                                        value={member.role || 'member'}
                                        onChange={(e) => {
                                          const newRole = e.target.value;
                                          if (newRole === 'owner') {
                                            setOwnerModalMember(member);
                                          } else {
                                            handleUpdateRole(member.userId, newRole);
                                          }
                                        }}
                                        className={`text-xs font-medium rounded-full py-1 pl-2.5 pr-6 border transition-all cursor-pointer appearance-none ${
                                          isMemberOwner
                                            ? 'bg-indigo-50 text-indigo-800 border-indigo-300 hover:bg-indigo-100 font-semibold'
                                            : isMemberViewer
                                            ? 'bg-amber-50 text-amber-800 border-amber-300 hover:bg-amber-100'
                                            : 'bg-slate-50 text-slate-700 border-slate-300 hover:bg-slate-100'
                                        }`}
                                        title="Click to update workspace role"
                                      >
                                        <option value="member">👤 Member</option>
                                        <option value="owner">👑 Owner</option>
                                        <option value="viewer">👁️ Viewer</option>
                                        {customRoles.map(r => (
                                          <option key={r.id} value={r.name}>{r.name}</option>
                                        ))}
                                      </select>
                                      <ChevronDown size={12} className="absolute right-2 pointer-events-none text-slate-400" />
                                    </div>
                                  )}

                                  {!isMemberOwner && (
                                    <button
                                      type="button"
                                      onClick={() => setOwnerModalMember(member)}
                                      disabled={updatingMemberId === member.userId}
                                      className="px-2 py-1 text-xs font-medium text-indigo-700 hover:text-indigo-900 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-md transition-colors flex items-center gap-1"
                                      title="Promote this user to Workspace Owner"
                                    >
                                      <Crown size={13} className="text-indigo-600" />
                                      <span className="hidden xl:inline text-[11px]">Make Owner</span>
                                    </button>
                                  )}
                                </div>
                              ) : (
                                <span className={`text-xs font-medium px-2 py-1 rounded-full ${isMemberOwner ? 'bg-indigo-50 text-indigo-700' : isMemberViewer ? 'bg-amber-50 text-amber-700' : 'bg-slate-100 text-slate-700'}`}>
                                  {isMemberOwner ? 'Owner' : isMemberViewer ? 'Viewer' : !member.role || member.role === 'member' ? 'Member' : member.role}
                                </span>
                              )}

                              {canManageWorkspace && member.users?.email && (
                                <button
                                  type="button"
                                  onClick={() => handleGetMemberLink(member.users!.email)}
                                  disabled={actionLoadingEmail === member.users?.email}
                                  className="p-1.5 text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 rounded transition-colors text-xs flex items-center gap-1"
                                  title="Email this member a link to set their password"
                                >
                                  <Key size={14} />
                                  <span className="hidden sm:inline text-[11px]">Activation Link</span>
                                </button>
                              )}
                              
                              {canManageWorkspace && !isSelf && (
                                <button 
                                  onClick={() => removeTeamMember(activeTeam.id, member.userId).catch(err => alert(err.message))}
                                  className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors"
                                  title="Remove from Workspace"
                                >
                                  <Trash2 size={16} />
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Projects Column */}
                  <div>
                    <h3 className="text-sm font-semibold text-slate-800 mb-4">Workspace Projects</h3>
                    <div className="grid gap-3">
                      {projects.filter(p => p.teamId === activeTeam.id).length === 0 ? (
                        <div className="text-sm text-slate-500 p-4 border border-dashed border-slate-200 rounded-lg text-center">
                          No projects in this workspace yet.
                        </div>
                      ) : (
                        projects.filter(p => p.teamId === activeTeam.id).map(project => (
                          <div key={project.id} className="p-4 border border-slate-100 rounded-lg hover:border-slate-200 bg-white transition-colors">
                            <div className="font-medium text-sm text-slate-800">{project.name}</div>
                            {project.description && (
                              <div className="text-xs text-slate-500 mt-1 line-clamp-2">{project.description}</div>
                            )}
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-slate-500 p-8">
              <Shield size={48} className="text-slate-300 mb-4" />
              <h3 className="text-lg font-medium text-slate-700">No Workspace Selected</h3>
              <p className="mt-2 text-center max-w-sm">Select a workspace from the sidebar or create a new one to start managing your team's projects.</p>
            </div>
          )}
        </div>
      </div>
      
      {/* Delete Workspace Confirmation */}
      <ConfirmModal 
        isOpen={confirmModal}
        title="Delete Workspace"
        message="Are you sure you want to permanently delete this workspace and ALL its projects, releases, and defects? This action cannot be undone."
        confirmText="Delete Workspace"
        onConfirm={() => {
          setConfirmModal(false);
          deleteTeam(activeTeam!.id).catch(err => alert(err.message));
        }}
        onCancel={() => setConfirmModal(false)}
      />

      {/* Make Workspace Owner / Ownership Transfer Modal */}
      {ownerModalMember && activeTeam && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between p-4 border-b border-slate-200 bg-indigo-50/80">
              <div className="flex items-center space-x-2 text-indigo-950">
                <Crown size={20} className="text-indigo-600" />
                <h3 className="font-semibold text-base">Make Workspace Owner</h3>
              </div>
              <button 
                onClick={() => setOwnerModalMember(null)} 
                className="text-slate-400 hover:text-slate-600 transition-colors"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <p className="text-sm text-slate-600 leading-relaxed">
                You are setting <strong className="text-slate-900 font-semibold">{ownerModalMember.users?.displayName || ownerModalMember.users?.email || 'this user'}</strong> as an <strong>Owner</strong> of <strong className="text-slate-900 font-semibold">{activeTeam.name}</strong>.
              </p>

              <div className="p-3 bg-amber-50 border border-amber-200 rounded-md text-xs text-amber-800 flex items-start gap-2">
                <AlertCircle size={15} className="text-amber-600 shrink-0 mt-0.5" />
                <span>Workspace Owners have full authority to delete or archive the workspace, invite or remove team members, and update all user roles.</span>
              </div>

              <div className="space-y-3 pt-2">
                <button
                  type="button"
                  onClick={() => handlePromoteToOwner(ownerModalMember.userId, false)}
                  disabled={updatingMemberId === ownerModalMember.userId}
                  className="w-full text-left p-3.5 border-2 border-indigo-200 hover:border-indigo-600 bg-indigo-50/40 hover:bg-indigo-50 rounded-lg transition-all group"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-sm text-indigo-950 flex items-center gap-1.5">
                      <Crown size={15} className="text-indigo-600" />
                      Make Co-Owner
                    </span>
                    <span className="text-[11px] bg-indigo-100 text-indigo-800 px-2 py-0.5 rounded font-medium">Shared Ownership</span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">Both you and {ownerModalMember.users?.displayName || 'this user'} will share Workspace Owner rights.</p>
                </button>

                {canManageWorkspace && profile?.uid !== ownerModalMember.userId && (
                  <button
                    type="button"
                    onClick={() => handlePromoteToOwner(ownerModalMember.userId, true)}
                    disabled={updatingMemberId === ownerModalMember.userId}
                    className="w-full text-left p-3.5 border border-slate-200 hover:border-slate-400 bg-white hover:bg-slate-50 rounded-lg transition-all group"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-sm text-slate-800 flex items-center gap-1.5">
                        <ArrowRightLeft size={15} className="text-slate-600" />
                        Transfer Workspace Ownership
                      </span>
                      <span className="text-[11px] bg-slate-100 text-slate-700 px-2 py-0.5 rounded font-medium">Transfer</span>
                    </div>
                    <p className="text-xs text-slate-500 mt-1">Make {ownerModalMember.users?.displayName || 'this user'} the primary Owner, and adjust your role to Workspace Member.</p>
                  </button>
                )}
              </div>
            </div>

            <div className="px-6 py-3 bg-slate-50 border-t border-slate-200 flex justify-end">
              <button
                type="button"
                onClick={() => setOwnerModalMember(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
