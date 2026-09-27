import React, { useState } from 'react';
import { useSessionSecurity } from '../context/SessionSecurityContext';
import { useAuth } from '../context/AuthContext';
import { Lock, ShieldCheck, LogOut, KeyRound, AlertCircle } from 'lucide-react';

export default function InactivityLockModal() {
  const { isLocked, unlockSession } = useSessionSecurity();
  const { user, profile, signOut } = useAuth();
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [unlocking, setUnlocking] = useState(false);

  if (!isLocked) return null;

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setUnlocking(true);
    setError(null);
    try {
      await unlockSession(password);
      setPassword('');
    } catch (err: any) {
      setError(err.message || 'Failed to unlock session.');
    } finally {
      setUnlocking(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 backdrop-blur-md p-4 animate-in fade-in duration-300">
      <div className="w-full max-w-md bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl overflow-hidden p-8 text-white relative">
        {/* Decorative ambient aura */}
        <div className="absolute -top-24 -right-24 w-48 h-48 bg-blue-600/20 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 -left-24 w-48 h-48 bg-indigo-600/20 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10 text-center">
          {/* Lock Icon */}
          <div className="mx-auto w-16 h-16 bg-blue-500/10 border border-blue-500/30 rounded-2xl flex items-center justify-center text-blue-400 mb-5 shadow-inner">
            <Lock size={32} className="animate-pulse" />
          </div>

          <h2 className="text-2xl font-bold tracking-tight text-white mb-1">Session Locked</h2>
          <p className="text-sm text-slate-400 mb-6">
            Inactivity security threshold reached. Please authenticate to resume your workspace.
          </p>

          {/* User badge */}
          <div className="bg-slate-800/80 border border-slate-700/50 rounded-xl p-3.5 flex items-center gap-3.5 mb-6 text-left">
            <div className="w-10 h-10 rounded-full bg-blue-600 text-white font-bold flex items-center justify-center flex-shrink-0 text-sm">
              {(profile?.displayName || user?.email || 'U').charAt(0).toUpperCase()}
            </div>
            <div className="overflow-hidden flex-1">
              <div className="font-semibold text-slate-200 text-sm truncate">
                {profile?.displayName || 'Active User'}
              </div>
              <div className="text-xs text-slate-400 truncate">{user?.email}</div>
            </div>
            <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-blue-500/20 text-blue-300 border border-blue-500/30 uppercase tracking-wider">
              {profile?.role || 'Member'}
            </span>
          </div>

          {error && (
            <div className="mb-4 text-xs text-red-400 bg-red-950/50 border border-red-800/60 p-2.5 rounded-lg flex items-center gap-2 text-left">
              <AlertCircle size={14} className="flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Unlock Form */}
          <form onSubmit={handleUnlock} className="space-y-4">
            <div>
              <div className="relative">
                <input
                  type="password"
                  placeholder="Enter password or press resume..."
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoFocus
                  className="w-full px-4 py-2.5 bg-slate-950/60 border border-slate-700 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm transition-all"
                />
                <KeyRound size={16} className="absolute right-3 top-3 text-slate-500" />
              </div>
            </div>

            <button
              type="submit"
              disabled={unlocking}
              className="w-full py-2.5 px-4 bg-blue-600 hover:bg-blue-500 active:bg-blue-700 text-white font-medium rounded-xl text-sm transition-colors shadow-lg shadow-blue-600/25 flex items-center justify-center gap-2 cursor-pointer"
            >
              <ShieldCheck size={18} />
              {unlocking ? 'Verifying Session...' : 'Resume Workspace'}
            </button>
          </form>

          <div className="mt-6 pt-5 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
            <div className="flex items-center gap-1.5 text-slate-500">
              <ShieldCheck size={14} className="text-emerald-400" />
              <span>SOC 2 CC6.1 Control Active</span>
            </div>

            <button
              onClick={() => signOut()}
              className="flex items-center gap-1.5 text-slate-400 hover:text-red-400 transition-colors"
            >
              <LogOut size={14} />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
