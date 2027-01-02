import React, { useState } from 'react';
import { Building2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useWorkspace } from '../context/WorkspaceContext';

/** Someone who is not in an organization yet names their own before they go on. */
export default function RequireOrganization({ children }: { children: React.ReactNode }) {
  const { user, signOut } = useAuth();
  const { organizationNeeded, createOrganization, refreshWorkspaces } = useWorkspace();
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  if (!organizationNeeded) return <>{children}</>;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      await createOrganization(name.trim());
    } catch (err: any) {
      setError(err.message || 'Could not create the organization. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 px-4 py-8">
      <div className="max-w-md w-full bg-white rounded-xl shadow-sm border border-slate-200 p-8">
        <div className="w-16 h-16 bg-blue-100 text-blue-600 rounded-2xl flex items-center justify-center mx-auto mb-6">
          <Building2 size={32} />
        </div>
        <h1 className="text-2xl font-bold text-slate-900 mb-2 text-center">Name your organization</h1>
        <p className="text-slate-500 mb-6 text-sm text-center">You'll be its admin, and control its workspaces, people and settings.</p>
        <form onSubmit={handleSubmit} className="space-y-3">
          <label className="block text-sm font-medium text-slate-700">
            Organization name
            <input
              value={name}
              onChange={e => setName(e.target.value)}
              maxLength={100}
              required
              autoFocus
              placeholder="Acme Corp"
              className="mt-1 w-full px-3 py-2.5 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </label>
          {error && <div role="alert" className="bg-red-50 text-red-600 p-3 rounded-lg text-sm border border-red-100">{error}</div>}
          <button type="submit" disabled={saving || !name.trim()} className="w-full bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-semibold py-2.5 px-4 rounded-lg text-sm transition-colors cursor-pointer">
            {saving ? 'Creating...' : 'Create organization'}
          </button>
        </form>
        <div className="mt-6 pt-5 border-t border-slate-100 text-sm text-slate-500 text-center">
          Joining an organization that already uses QA Buddy? Ask its admin to invite {user?.email}, then{' '}
          <button type="button" onClick={refreshWorkspaces} className="text-blue-600 hover:underline cursor-pointer">check again</button>.
        </div>
        <button type="button" onClick={signOut} className="w-full mt-4 text-sm text-slate-500 hover:text-slate-700 cursor-pointer">Sign out</button>
      </div>
    </div>
  );
}
