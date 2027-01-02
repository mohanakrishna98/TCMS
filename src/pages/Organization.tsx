import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Briefcase, Building2, Crown, Mail, Plus, Save, ShieldCheck, Trash2, UserPlus, Users, X } from 'lucide-react';
import ConfirmModal from '../components/ConfirmModal';
import { useAuth } from '../context/AuthContext';
import { useSettings } from '../context/SettingsContext';
import { useWorkspace } from '../context/WorkspaceContext';
import { supabase } from '../lib/supabase';
import { WorkspaceInvite } from '../types';

interface Member {
  userId: string;
  role: 'admin' | 'member';
  name: string;
  email: string;
  workspaces: { id: string; name: string; role: string }[];
}

const card = 'bg-white rounded-lg shadow border border-slate-200';
const input = 'border border-slate-300 rounded-md px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500';
const button = 'inline-flex items-center justify-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-md text-sm font-medium cursor-pointer';

export default function Organization() {
  const { user } = useAuth();
  const { rolesFor } = useSettings();
  const { teams, loading, organizations, renameOrganization, refreshWorkspaces, createTeam, addTeamMember, cancelInvite } = useWorkspace();
  const managed = organizations.filter(o => o.myRole === 'admin');

  const [chosenId, setChosenId] = useState('');
  const organization = managed.find(o => o.id === chosenId) || managed[0];
  const workspaces = teams.filter(t => t.organizationId === organization?.id);
  const workspaceKey = workspaces.map(t => t.id + t.name).join();

  const [name, setName] = useState('');
  const [newWorkspace, setNewWorkspace] = useState('');
  const [members, setMembers] = useState<Member[] | null>(null);
  const [invites, setInvites] = useState<WorkspaceInvite[]>([]);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteTeamId, setInviteTeamId] = useState('');
  const [inviteRole, setInviteRole] = useState('member');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; isError?: boolean } | null>(null);
  const [confirming, setConfirming] = useState<{ member: Member; action: 'promote' | 'demote' | 'remove' } | null>(null);

  const load = async () => {
    if (!organization) return;
    const ids = workspaces.map(t => t.id);
    const [orgMembers, teamMembers, waiting] = await Promise.all([
      supabase.from('organization_members').select('*, users:userId(email, displayName)').eq('organizationId', organization.id),
      supabase.from('team_members').select('teamId, userId, role').in('teamId', ids),
      supabase.from('workspace_invites').select('*').in('teamId', ids).order('createdAt'),
    ]);
    const failed = orgMembers.error || teamMembers.error || waiting.error;
    if (failed) {
      setMessage({ text: 'Could not load the members: ' + failed.message, isError: true });
      return;
    }
    setInvites(waiting.data || []);
    setMembers((orgMembers.data || []).map((m: any) => ({
      userId: m.userId,
      role: m.role,
      email: m.users?.email || '',
      name: m.users?.displayName || m.users?.email || 'Unknown person',
      workspaces: (teamMembers.data || [])
        .filter(t => t.userId === m.userId)
        .map(t => ({ id: t.teamId, role: t.role, name: workspaces.find(w => w.id === t.teamId)?.name || '' }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    })).sort((a, b) => a.role.localeCompare(b.role) || a.name.localeCompare(b.name)));
  };

  useEffect(() => {
    setName(organization?.name || '');
  }, [organization?.id, organization?.name]);

  useEffect(() => {
    setMembers(null);
    setMessage(null);
  }, [organization?.id]);

  useEffect(() => {
    load();
  }, [organization?.id, workspaceKey]);

  if (!organization) {
    return (
      <div className="p-8 text-center text-slate-500">
        {loading ? 'Loading...' : 'Only admins can open the Organization page. Ask an admin of your organization if you need a change.'}
      </div>
    );
  }

  const inviteWorkspace = workspaces.find(t => t.id === inviteTeamId) || workspaces[0];
  const customRoles = rolesFor(inviteWorkspace?.id).map(r => r.name);
  const adminCount = members?.filter(m => m.role === 'admin').length || 0;

  /** Runs one change, and shows what happened at the top of the page. */
  const run = async (change: () => Promise<string>) => {
    setBusy(true);
    setMessage(null);
    try {
      setMessage({ text: await change() });
    } catch (err: any) {
      setMessage({ text: err.message || 'Something went wrong. Please try again.', isError: true });
    } finally {
      setBusy(false);
    }
  };

  const handleRename = (e: React.FormEvent) => {
    e.preventDefault();
    run(async () => {
      await renameOrganization(organization.id, name.trim());
      return 'The name was changed.';
    });
  };

  const handleCreateWorkspace = (e: React.FormEvent) => {
    e.preventDefault();
    run(async () => {
      const team = await createTeam(newWorkspace.trim(), organization.id);
      setNewWorkspace('');
      return `"${team.name}" was created.`;
    });
  };

  const handleInvite = (e: React.FormEvent) => {
    e.preventDefault();
    run(async () => {
      const role = ['owner', 'member', 'viewer', ...customRoles].includes(inviteRole) ? inviteRole : 'member';
      const result = await addTeamMember(inviteWorkspace.id, inviteEmail, role);
      setInviteEmail('');
      await load();
      return result.message;
    });
  };

  const handleCancelInvite = (invite: WorkspaceInvite) => run(async () => {
    await cancelInvite(invite.id);
    await load();
    return `The invite for ${invite.email} was cancelled.`;
  });

  const handleConfirm = () => {
    if (!confirming) return;
    const { member, action } = confirming;
    setConfirming(null);
    run(async () => {
      const row = { organizationId: organization.id, userId: member.userId };
      const { data, error } = action === 'remove'
        ? await supabase.from('organization_members').delete().match(row).select('id')
        : await supabase.from('organization_members').update({ role: action === 'promote' ? 'admin' : 'member' }).match(row).select('id');
      if (error) throw error;
      // Someone who steps down can no longer see the other rows, so an empty answer is fine for them
      if (!data?.length && member.userId !== user?.id) throw new Error('Nothing was changed. You may no longer be an admin.');
      if (member.userId === user?.id) await refreshWorkspaces();
      else await load();
      return action === 'remove' ? `${member.name} was removed from the organization.`
        : action === 'promote' ? `${member.name} is now an admin.` : `${member.name} is no longer an admin.`;
    });
  };

  const confirmText = confirming && {
    promote: {
      title: 'Make this person an admin?',
      message: `${confirming.member.name} will become an Owner of every workspace, and can manage people, settings and other admins.`,
      button: 'Make admin',
    },
    demote: {
      title: 'Remove admin rights?',
      message: `${confirming.member.userId === user?.id ? 'You' : confirming.member.name} will become a Member in every workspace of ${organization.name}.`,
      button: 'Remove admin rights',
    },
    remove: {
      title: 'Remove from the organization?',
      message: `${confirming.member.name} will lose access to all workspaces of ${organization.name}. Their work stays.`,
      button: 'Remove',
    },
  }[confirming.action];

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-12">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-500">Manage your organization's people and workspaces. Admins are Owners of every workspace.</p>
        {managed.length > 1 && (
          <select aria-label="Organization" value={organization.id} onChange={e => setChosenId(e.target.value)} className={input}>
            {managed.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
          </select>
        )}
      </div>

      {message && (
        <div role={message.isError ? 'alert' : 'status'} className={`p-3 rounded-md text-sm border ${
          message.isError ? 'bg-red-50 text-red-700 border-red-200' : 'bg-emerald-50 text-emerald-800 border-emerald-200'
        }`}>
          {message.text}
        </div>
      )}

      <div className="grid gap-6 md:grid-cols-2 items-start">
        <div className={`${card} p-6`}>
          <h2 className="text-lg font-semibold text-slate-800 flex items-center gap-2 mb-4"><Building2 size={20} className="text-blue-600" /> Organization</h2>
          <form onSubmit={handleRename}>
            <label className="block text-sm font-medium text-slate-700">
              Name
              <input value={name} onChange={e => setName(e.target.value)} maxLength={100} required className={`${input} w-full mt-1`} />
            </label>
            <button type="submit" disabled={busy || !name.trim() || name.trim() === organization.name} className={`${button} mt-3`}>
              <Save size={16} /> Save name
            </button>
          </form>
          <div className="mt-5 pt-4 border-t border-slate-100 flex flex-wrap gap-x-5 gap-y-2 text-sm">
            <Link to="/settings" className="text-blue-600 hover:underline">Settings and custom roles</Link>
            <Link to="/compliance" className="text-blue-600 hover:underline inline-flex items-center gap-1"><ShieldCheck size={14} /> See activity</Link>
          </div>
        </div>

        <div className={`${card} p-6`}>
          <h2 className="text-lg font-semibold text-slate-800 flex items-center gap-2 mb-4"><Briefcase size={20} className="text-blue-600" /> Workspaces</h2>
          {workspaces.length === 0 && <p className="text-sm text-slate-500">No workspaces yet. Create the first one here.</p>}
          <ul className="divide-y divide-slate-100 max-h-48 overflow-y-auto">
            {workspaces.map(t => (
              <li key={t.id} className="py-2 flex items-center justify-between gap-3 text-sm">
                <span className="font-medium text-slate-700 truncate">{t.name}{t.isArchived && <span className="text-slate-400 font-normal"> (archived)</span>}</span>
                {members && <span className="text-slate-500 whitespace-nowrap">{(n => `${n} ${n === 1 ? 'person' : 'people'}`)(members.filter(m => m.workspaces.some(w => w.id === t.id)).length)}</span>}
              </li>
            ))}
          </ul>
          <form onSubmit={handleCreateWorkspace} className="mt-4 flex gap-2">
            <input value={newWorkspace} onChange={e => setNewWorkspace(e.target.value)} required placeholder="New workspace name" aria-label="New workspace name" className={`${input} flex-1 min-w-0`} />
            <button type="submit" disabled={busy || !newWorkspace.trim()} className={button}><Plus size={16} /> Create</button>
          </form>
        </div>
      </div>

      <div className={`${card} p-6`}>
        <h2 className="text-lg font-semibold text-slate-800 flex items-center gap-2 mb-1"><UserPlus size={20} className="text-blue-600" /> Invite someone</h2>
        {inviteWorkspace ? (
          <form onSubmit={handleInvite} className="mt-3 flex flex-wrap gap-2">
            <input type="email" value={inviteEmail} onChange={e => setInviteEmail(e.target.value)} required placeholder="name@company.com" aria-label="Email" className={`${input} flex-1 min-w-[200px]`} />
            <select value={inviteWorkspace.id} onChange={e => setInviteTeamId(e.target.value)} aria-label="Workspace" className={`${input} max-w-[200px]`}>
              {workspaces.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
            <select value={inviteRole} onChange={e => setInviteRole(e.target.value)} aria-label="Role" className={input}>
              <option value="owner">Owner</option>
              <option value="member">Member</option>
              <option value="viewer">Viewer</option>
              {customRoles.map(r => <option key={r} value={r}>{r}</option>)}
            </select>
            <button type="submit" disabled={busy || !inviteEmail.trim()} className={button}><Mail size={16} /> Send invite</button>
          </form>
        ) : (
          <p className="text-sm text-slate-500">Create a workspace first. People are invited to a workspace, and join the organization with it.</p>
        )}
        {invites.length > 0 && (
          <div className="mt-5">
            <h3 className="text-sm font-semibold text-slate-700 mb-1">Waiting to join</h3>
            <ul className="divide-y divide-slate-100">
              {invites.map(i => (
                <li key={i.id} className="py-2 flex items-center justify-between gap-3 text-sm">
                  <span className="text-slate-700 min-w-0 truncate">{i.email} <span className="text-slate-500">· {workspaces.find(t => t.id === i.teamId)?.name} · <span className="capitalize">{i.role}</span></span></span>
                  <button type="button" disabled={busy} onClick={() => handleCancelInvite(i)} title={`Cancel the invite for ${i.email}`} className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"><X size={16} /></button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <div className={`${card} overflow-hidden`}>
        <h2 className="p-6 pb-4 text-lg font-semibold text-slate-800 flex items-center gap-2"><Users size={20} className="text-blue-600" /> People{members && ` (${members.length})`}</h2>
        {!members ? <p className="px-6 pb-6 text-sm text-slate-500">Loading...</p> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-slate-600 border-y border-slate-200">
                <tr>
                  <th className="px-6 py-3 font-medium">Person</th>
                  <th className="px-4 py-3 font-medium">In the organization</th>
                  <th className="px-4 py-3 font-medium">Workspaces</th>
                  <th className="px-4 py-3" aria-label="Remove"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {members.map(m => {
                  const isLastAdmin = m.role === 'admin' && adminCount === 1;
                  return (
                    <tr key={m.userId}>
                      <td className="px-6 py-3">
                        <div className="font-medium text-slate-800">{m.name}{m.userId === user?.id && <span className="text-slate-400 font-normal"> (you)</span>}</div>
                        <div className="text-slate-500">{m.email}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          {m.role === 'admin' && <Crown size={14} className="text-amber-500 flex-shrink-0" />}
                          <select
                            value={m.role}
                            disabled={busy || isLastAdmin}
                            title={isLastAdmin ? 'An organization needs at least one admin' : `Role of ${m.name}`}
                            onChange={e => setConfirming({ member: m, action: e.target.value === 'admin' ? 'promote' : 'demote' })}
                            className={`${input} py-1.5 disabled:bg-slate-50 disabled:text-slate-500`}
                          >
                            <option value="admin">Admin</option>
                            <option value="member">Member</option>
                          </select>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        {m.role === 'admin' ? <span className="text-slate-600">Owner of all</span>
                          : m.workspaces.length === 0 ? <span className="text-slate-400">None</span>
                          : (
                            <div className="flex flex-wrap gap-1.5">
                              {m.workspaces.map(w => (
                                <span key={w.id} className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-xs text-slate-700">{w.name}: <span className="capitalize">{w.role}</span></span>
                              ))}
                            </div>
                          )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {m.userId !== user?.id && (
                          <button type="button" disabled={busy} onClick={() => setConfirming({ member: m, action: 'remove' })} title={`Remove ${m.name}`} className="p-2 text-slate-400 hover:text-red-600 cursor-pointer">
                            <Trash2 size={16} />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ConfirmModal
        isOpen={!!confirming}
        title={confirmText?.title || ''}
        message={confirmText?.message || ''}
        confirmText={confirmText?.button}
        cancelText="Cancel"
        onConfirm={handleConfirm}
        onCancel={() => setConfirming(null)}
        variant={confirming?.action === 'promote' ? 'primary' : 'danger'}
      />
    </div>
  );
}
