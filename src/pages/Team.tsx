import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useWorkspace } from '../context/WorkspaceContext';
import { useSettings } from '../context/SettingsContext';
import { supabase } from '../lib/supabase';
import { Users, Shield, User, Copy, Check, Plus, Trash2, Edit2, X, Folder } from 'lucide-react';

export default function Team() {
  const { profile } = useAuth();
  const { teams, activeTeam, setActiveTeam, createTeam, deleteTeam, updateTeam, teamMembers, fetchTeamMembers, addTeamMember, removeTeamMember } = useWorkspace();
  const { roles } = useSettings();
  
  const [newTeamName, setNewTeamName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState('member');
  const [copied, setCopied] = useState(false);
  const [isCreatingTeam, setIsCreatingTeam] = useState(false);
  const [inviteError, setInviteError] = useState('');

  useEffect(() => {
    if (activeTeam) {
      fetchTeamMembers(activeTeam.id);
      setInviteEmail('');
      setInviteRole('member');
      setInviteError('');
    }
  }, [activeTeam]);

  const handleCreateTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTeamName.trim()) return;
    try {
      await createTeam(newTeamName);
      setNewTeamName('');
      setIsCreatingTeam(false);
    } catch (err: any) {
      alert("Error creating team: " + err.message);
    }
  };

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setInviteError('');
    if (!inviteEmail.trim() || !activeTeam) return;
    try {
      await addTeamMember(activeTeam.id, inviteEmail, inviteRole);
      setInviteEmail('');
    } catch (err: any) {
      setInviteError(err.message || 'Error inviting user');
    }
  };

  const handleCopyLink = () => {
    const link = window.location.origin;
    navigator.clipboard.writeText(link);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (!profile?.permissions?.manageTeam) {
    return <div className="p-8 text-center text-slate-500">You do not have permission to view this page.</div>;
  }

  return (
    <div className="flex flex-col h-full space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-slate-800">Workspaces & Teams</h1>
          <p className="text-sm text-slate-500 mt-1">Manage isolated workspaces and invite team members.</p>
        </div>
        <button 
          onClick={() => setIsCreatingTeam(true)}
          className="flex items-center px-4 py-2 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 transition-colors"
        >
          <Plus size={16} className="mr-2" /> Create Workspace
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
          <button type="submit" className="px-4 py-2 bg-blue-600 text-white rounded-md text-sm font-medium">Save Workspace</button>
          <button type="button" onClick={() => setIsCreatingTeam(false)} className="px-4 py-2 bg-slate-100 text-slate-600 rounded-md text-sm font-medium">Cancel</button>
        </form>
      )}

      <div className="flex gap-6 h-full min-h-[400px]">
        {/* Sidebar for Teams */}
        <div className="w-64 bg-white rounded-lg shadow border border-slate-200 overflow-hidden flex flex-col">
          <div className="p-4 bg-slate-50 border-b border-slate-200 font-medium text-slate-700">
            My Workspaces
          </div>
          <div className="flex-1 overflow-y-auto p-2">
            {teams.length === 0 ? (
              <p className="text-sm text-slate-500 p-4 text-center">No workspaces found.</p>
            ) : (
              teams.map(team => (
                <button
                  key={team.id}
                  onClick={() => setActiveTeam(team)}
                  className={`w-full text-left px-3 py-2 rounded-md mb-1 flex items-center justify-between group ${activeTeam?.id === team.id ? 'bg-blue-50 text-blue-700 font-medium' : 'hover:bg-slate-50 text-slate-700'}`}
                >
                  <span className="flex items-center truncate">
                    <Folder size={16} className={`mr-2 ${activeTeam?.id === team.id ? 'text-blue-500' : 'text-slate-400'}`} />
                    <span className="truncate">{team.name}</span>
                  </span>
                </button>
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
                  <button 
                    onClick={() => {
                      if (window.confirm('Are you sure you want to permanently delete this workspace and ALL its projects, releases, and defects? This action cannot be undone.')) {
                        deleteTeam(activeTeam.id).catch(err => alert(err.message));
                      }
                    }}
                    className="flex items-center px-3 py-1.5 border border-red-200 rounded-md shadow-sm text-xs font-medium text-red-600 bg-red-50 hover:bg-red-100 transition-colors"
                  >
                    <Trash2 size={14} className="mr-1.5" />
                    Delete Workspace
                  </button>
                  <button 
                    onClick={handleCopyLink}
                    className="flex items-center px-3 py-1.5 border border-slate-300 rounded-md shadow-sm text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 transition-colors"
                  >
                    {copied ? <Check size={14} className="mr-1.5 text-green-500" /> : <Copy size={14} className="mr-1.5" />}
                    {copied ? 'Copied' : 'App Link'}
                  </button>
                </div>
              </div>
              
              <div className="p-6 border-b border-slate-200 bg-slate-50">
                <form onSubmit={handleInvite} className="flex gap-4">
                  <input
                    type="email"
                    placeholder="User's Email Address..."
                    required
                    value={inviteEmail}
                    onChange={e => setInviteEmail(e.target.value)}
                    className="flex-1 rounded-md border-slate-300 text-sm focus:ring-blue-500 focus:border-blue-500"
                  />
                  <select
                    value={inviteRole}
                    onChange={e => setInviteRole(e.target.value)}
                    className="rounded-md border-slate-300 text-sm focus:ring-blue-500 focus:border-blue-500"
                  >
                    <option value="member">Workspace Member</option>
                    <option value="owner">Workspace Owner</option>
                  </select>
                  <button type="submit" className="px-4 py-2 bg-slate-800 text-white rounded-md text-sm font-medium hover:bg-slate-700">
                    Invite to Workspace
                  </button>
                </form>
                {inviteError && <p className="text-red-500 text-xs mt-2">{inviteError}</p>}
                <p className="text-xs text-slate-500 mt-2">Note: Users must create an account via the App Link before they can be added to a workspace.</p>
              </div>

              <div className="flex-1 overflow-y-auto p-6">
                <div className="grid gap-3">
                  {teamMembers.map(member => (
                    <div key={member.id} className="flex items-center justify-between p-3 border border-slate-100 rounded-lg hover:border-slate-200 bg-white transition-colors">
                      <div className="flex items-center space-x-3">
                        <div className={`w-8 h-8 rounded-full flex items-center justify-center text-white font-medium text-xs ${member.role === 'owner' ? 'bg-indigo-600' : 'bg-blue-600'}`}>
                          {(member.users?.displayName || member.users?.email || 'U').charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <div className="font-medium text-sm text-slate-800 flex items-center">
                            {member.users?.displayName || 'Unnamed User'}
                            {profile?.uid === member.userId && (
                              <span className="ml-2 px-1.5 py-0.5 text-[10px] uppercase tracking-wider font-semibold bg-blue-100 text-blue-700 rounded-full">
                                You
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-slate-500">{member.users?.email}</div>
                        </div>
                      </div>
                      
                      <div className="flex items-center space-x-3">
                        <span className={`text-xs font-medium px-2 py-1 rounded-full ${member.role === 'owner' ? 'bg-indigo-50 text-indigo-700' : 'bg-slate-100 text-slate-700'}`}>
                          {member.role === 'owner' ? 'Owner' : 'Member'}
                        </span>
                        
                        {profile?.uid !== member.userId && (
                          <button 
                            onClick={() => removeTeamMember(activeTeam.id, member.userId)}
                            className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded"
                            title="Remove from Workspace"
                          >
                            <Trash2 size={16} />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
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
    </div>
  );
}
