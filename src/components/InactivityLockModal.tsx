import React, { useState, useEffect } from 'react';
import { useSessionSecurity, LOGIN_NOTICE_STORAGE_KEY } from '../context/SessionSecurityContext';
import { useWorkspaceRole } from '../hooks/useWorkspaceRole';
import { useAuth } from '../context/AuthContext';
import { logSecurityEvent } from '../lib/auditLogger';
import { Lock, ShieldCheck, LogOut, AlertCircle, Eye, EyeOff, Loader2, ShieldAlert } from 'lucide-react';

export default function InactivityLockModal() {
  const {
    isLocked,
    unlockSession,
    clearLockState,
    failedUnlockAttempts,
    maxFailedAttempts,
    remainingUnlockAttempts
  } = useSessionSecurity();
  const { user, profile, signOut, resetPassword } = useAuth();
  const { role } = useWorkspaceRole();

  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [unlocking, setUnlocking] = useState(false);
  const [resettingPassword, setResettingPassword] = useState(false);

  // Reset sensitive local input state whenever the lock screen opens or closes
  useEffect(() => {
    setPassword('');
    setShowPassword(false);
    setError(null);
    setUnlocking(false);
    setResettingPassword(false);
  }, [isLocked]);

  // Block Escape key dismissal while locked
  useEffect(() => {
    if (!isLocked) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [isLocked]);

  if (!isLocked) return null;

  const isSubmitDisabled = !password.trim() || unlocking || resettingPassword;

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password.trim()) {
      setError('Please enter your password to resume.');
      return;
    }

    setUnlocking(true);
    setError(null);
    try {
      const result = await unlockSession(password);
      setPassword('');
      setShowPassword(false);
      if (!result.success && result.status !== 'locked_out') {
        setError(result.message || 'Incorrect password. Please try again.');
      }
    } catch {
      setPassword('');
      setShowPassword(false);
      setError('Failed to verify your password. Please try again.');
    } finally {
      setUnlocking(false);
    }
  };

  const handleForgotPassword = async () => {
    if (!user?.email) {
      setError('No email address found for this account. Please sign out and sign in again.');
      return;
    }

    setResettingPassword(true);
    setError(null);
    try {
      await resetPassword(user.email);
      await logSecurityEvent({
        actorId: user.id,
        actorEmail: user.email,
        actorRole: profile?.role || 'user',
        action: 'SESSION_LOCK_PASSWORD_RESET_REQUESTED',
        category: 'authentication',
        severity: 'info',
        resourceType: 'auth_session',
        resourceId: user.id,
        details: { reason: 'User requested password reset from locked session screen' }
      });
      try {
        sessionStorage.setItem(
          LOGIN_NOTICE_STORAGE_KEY,
          JSON.stringify({
            type: 'reset_sent',
            message: `We sent a password reset link to ${user.email}. Follow the link in your email to reset your password and sign back in.`
          })
        );
      } catch {
        // Ignore storage access errors
      }
      clearLockState(user.id);
      await signOut();
    } catch (err: any) {
      setError(err?.message || 'Could not send password reset email. Please try again.');
      setResettingPassword(false);
    }
  };

  const handleSignOut = async () => {
    clearLockState(user?.id);
    await signOut();
  };

  const showPersistedAttemptsBanner = !error && failedUnlockAttempts > 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="session-locked-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 backdrop-blur-md p-4 animate-in fade-in duration-300"
    >
      <div className="w-full max-w-md bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl overflow-hidden p-8 text-white relative">
        {/* Decorative ambient aura */}
        <div className="absolute -top-24 -right-24 w-48 h-48 bg-blue-600/20 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 -left-24 w-48 h-48 bg-indigo-600/20 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10 text-center">
          {/* Lock Icon */}
          <div className="mx-auto w-16 h-16 bg-blue-500/10 border border-blue-500/30 rounded-2xl flex items-center justify-center text-blue-400 mb-5 shadow-inner">
            <Lock size={32} className="animate-pulse" />
          </div>

          <h2 id="session-locked-title" className="text-2xl font-bold tracking-tight text-white mb-1">
            Session Locked
          </h2>
          <p className="text-sm text-slate-400 mb-6">
            Inactivity security threshold reached. Enter your account password to resume your workspace.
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
              {role || 'Member'}
            </span>
          </div>

          {error && (
            <div
              role="alert"
              className="mb-4 text-xs text-red-300 bg-red-950/50 border border-red-800/60 p-2.5 rounded-lg flex items-start gap-2 text-left"
            >
              <AlertCircle size={15} className="flex-shrink-0 mt-0.5 text-red-400" />
              <span>{error}</span>
            </div>
          )}

          {showPersistedAttemptsBanner && (
            <div
              role="status"
              className="mb-4 text-xs text-amber-300 bg-amber-950/40 border border-amber-700/60 p-2.5 rounded-lg flex items-start gap-2 text-left"
            >
              <ShieldAlert size={15} className="flex-shrink-0 mt-0.5 text-amber-400" />
              <span>
                {failedUnlockAttempts} of {maxFailedAttempts} failed attempts used. {remainingUnlockAttempts}{' '}
                {remainingUnlockAttempts === 1 ? 'attempt' : 'attempts'} remaining before automatic sign-out.
              </span>
            </div>
          )}

          {/* Unlock Form */}
          <form onSubmit={handleUnlock} className="space-y-4">
            <div>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Enter your password"
                  aria-label="Account password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (error) setError(null);
                  }}
                  disabled={unlocking || resettingPassword}
                  autoFocus
                  className="w-full pl-4 pr-11 py-2.5 bg-slate-950/60 border border-slate-700 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm transition-all disabled:opacity-60"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(prev => !prev)}
                  disabled={unlocking || resettingPassword}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-200 transition-colors rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer disabled:opacity-50"
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
              <div className="mt-2 flex justify-end">
                <button
                  type="button"
                  onClick={handleForgotPassword}
                  disabled={unlocking || resettingPassword}
                  className="text-xs text-blue-400 hover:text-blue-300 hover:underline transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {resettingPassword ? 'Sending reset link...' : 'Forgot password?'}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitDisabled}
              className="w-full py-2.5 px-4 bg-blue-600 hover:bg-blue-500 active:bg-blue-700 disabled:bg-slate-700 disabled:text-slate-400 disabled:cursor-not-allowed disabled:shadow-none text-white font-medium rounded-xl text-sm transition-colors shadow-lg shadow-blue-600/25 flex items-center justify-center gap-2 cursor-pointer"
            >
              {unlocking ? (
                <>
                  <Loader2 size={18} className="animate-spin" />
                  <span>Verifying Password...</span>
                </>
              ) : (
                <>
                  <ShieldCheck size={18} />
                  <span>Resume Workspace</span>
                </>
              )}
            </button>
          </form>

          <div className="mt-6 pt-5 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
            <div className="flex items-center gap-1.5 text-slate-500">
              <ShieldCheck size={14} className="text-emerald-400" />
              <span>SOC 2 CC6.1 Control Active</span>
            </div>

            <button
              type="button"
              onClick={handleSignOut}
              disabled={unlocking || resettingPassword}
              className="flex items-center gap-1.5 text-slate-400 hover:text-red-400 transition-colors cursor-pointer disabled:opacity-50"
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
