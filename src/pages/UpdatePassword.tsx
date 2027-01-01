import React, { useState, useEffect } from 'react';
import { MIN_PASSWORD_LENGTH } from '../lib/password';
import { useAuth } from '../context/AuthContext';
import { TwoStepCode } from '../components/TwoStep';
import { supabase } from '../lib/supabase';
import { ShieldCheck, Lock, Eye, EyeOff, CheckCircle, AlertTriangle, Mail, RefreshCw } from 'lucide-react';
import { useNavigate, useLocation } from 'react-router-dom';

export default function UpdatePassword() {
  const { updatePassword, resetPassword, user, loading: authLoading, twoStepCodeNeeded } = useAuth();
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [isVerifying, setIsVerifying] = useState(true);
  const [hasValidSession, setHasValidSession] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  
  // Resend / self-service activation state
  const [recoveryEmail, setRecoveryEmail] = useState('');
  const [requestingLink, setRequestingLink] = useState(false);
  const [recoverySentMsg, setRecoverySentMsg] = useState<string | null>(null);
  const [recoveryError, setRecoveryError] = useState<string | null>(null);

  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    let mounted = true;

    async function verifyRecoverySession() {
      try {
        const searchParams = new URLSearchParams(window.location.search);
        const hash = window.location.hash.startsWith('#') ? window.location.hash.substring(1) : window.location.hash;
        const hashParams = new URLSearchParams(hash);

        // Pre-fill recovery email if found in params
        const emailInUrl = searchParams.get('email') || hashParams.get('email');
        if (emailInUrl && mounted) {
          setRecoveryEmail(decodeURIComponent(emailInUrl));
        }

        // 1. Immediately check for access_token and refresh_token in hash (from Supabase verify redirect)
        const accessToken = hashParams.get('access_token');
        const refreshToken = hashParams.get('refresh_token');
        if (accessToken) {
          try {
            const { data: sessionData, error: setSessionErr } = await supabase.auth.setSession({
              access_token: accessToken,
              refresh_token: refreshToken || '',
            });
            if (!setSessionErr && sessionData?.session) {
              if (mounted) {
                setHasValidSession(true);
                setIsVerifying(false);
                // Clear URL hash to prevent re-parsing on refresh
                try {
                  window.history.replaceState(null, '', window.location.pathname + window.location.search);
                } catch (e) {}
              }
              return;
            }
          } catch (e: any) {
            console.warn('Manual setSession error:', e);
          }
        }

        // 2. Check for token_hash and type (OTP verification flow)
        const tokenHash = searchParams.get('token_hash') || hashParams.get('token_hash');
        const otpType = (searchParams.get('type') || hashParams.get('type')) as any;
        if (tokenHash) {
          try {
            const { data: otpData, error: otpError } = await supabase.auth.verifyOtp({
              token_hash: tokenHash,
              type: otpType || 'invite',
            });
            if (!otpError && otpData?.session) {
              if (mounted) {
                setHasValidSession(true);
                setIsVerifying(false);
                try {
                  window.history.replaceState(null, '', window.location.pathname);
                } catch (e) {}
              }
              return;
            }
          } catch (e: any) {
            console.warn('verifyOtp error:', e);
          }
        }

        // 3. If PKCE code exists in query params, exchange it for session
        const code = searchParams.get('code');
        if (code) {
          const { data, error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
          if (!exchangeError && data?.session) {
            if (mounted) {
              setHasValidSession(true);
              setIsVerifying(false);
              try {
                window.history.replaceState(null, '', window.location.pathname);
              } catch (e) {}
            }
            return;
          }
        }

        // 4. Check URL for explicit error parameters from Supabase (e.g. otp_expired)
        const errorDesc = searchParams.get('error_description') || hashParams.get('error_description');
        const errorCode = searchParams.get('error_code') || hashParams.get('error_code');
        if (errorDesc || errorCode) {
          if (mounted) {
            const decoded = decodeURIComponent(errorDesc || errorCode || 'Link invalid or expired.');
            setError(decoded);
            setIsVerifying(false);
          }
          return;
        }

        // 5. Check if an active session already exists in Supabase
        const { data: { session } } = await supabase.auth.getSession();
        if (session) {
          if (mounted) {
            setHasValidSession(true);
            setIsVerifying(false);
          }
          return;
        }

        // 6. Final fallback timeout for any background Supabase auth event
        const timer = setTimeout(async () => {
          if (!mounted) return;
          const { data: { session: delayedSession } } = await supabase.auth.getSession();
          if (delayedSession) {
            setHasValidSession(true);
          }
          setIsVerifying(false);
        }, 1500);

        return () => clearTimeout(timer);
      } catch (err: any) {
        if (mounted) {
          setError(err.message || 'Failed to verify reset link.');
          setIsVerifying(false);
        }
      }
    }

    verifyRecoverySession();

    // Listen for auth state changes (e.g. PASSWORD_RECOVERY or SIGNED_IN)
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (session) {
        if (mounted) {
          setHasValidSession(true);
          setIsVerifying(false);
        }
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (user) {
      setHasValidSession(true);
      setIsVerifying(false);
    }
  }, [user]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(`Password must be at least ${MIN_PASSWORD_LENGTH} characters long.`);
      return;
    }

    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      await updatePassword(password);
      setSuccess('Your password has been updated successfully! Redirecting you to QA Buddy...');
      setTimeout(() => {
        navigate('/', { replace: true });
      }, 2000);
    } catch (err: any) {
      setError(err.message || 'Failed to update password.');
      setSubmitting(false);
    }
  };

  const handleRequestFreshLink = async (e: React.FormEvent) => {
    e.preventDefault();
    setRecoveryError(null);
    setRecoverySentMsg(null);

    const trimmed = recoveryEmail.trim().toLowerCase();
    if (!trimmed || !trimmed.includes('@')) {
      setRecoveryError('Please enter a valid email address.');
      return;
    }

    setRequestingLink(true);
    try {
      await resetPassword(trimmed);
      setRecoverySentMsg(`If ${trimmed} has an account, a new link is on its way. Check your inbox and spam folder.`);
    } catch (err: any) {
      setRecoveryError(err.message || 'Could not send activation link. Please contact your Workspace Owner.');
    } finally {
      setRequestingLink(false);
    }
  };

  // Supabase only changes the password once the code has been entered
  if (twoStepCodeNeeded) {
    return <TwoStepCode />;
  }

  if (isVerifying || authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="flex flex-col items-center gap-3">
          <div className="w-9 h-9 border-3 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
          <div className="text-slate-700 font-medium text-sm">Authenticating your access token...</div>
          <div className="text-slate-400 text-xs">Please hold on for a moment</div>
        </div>
      </div>
    );
  }

  // If there's no valid session after checking, render the expired / invalid screen with instant self-service recovery
  if (!hasValidSession && !user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 px-4 py-8">
        <div className="max-w-md w-full bg-white rounded-xl shadow-sm border border-slate-200 p-8 text-center">
          <div className="w-16 h-16 bg-amber-100 text-amber-600 rounded-2xl flex items-center justify-center mx-auto mb-6">
            <Lock size={32} />
          </div>
          <h1 className="text-xl font-bold text-slate-900 mb-2">{error ? 'Activation Link Expired or Already Used' : 'Set Your Password'}</h1>
          <p className="text-slate-500 mb-6 text-sm">
            {error || 'To set your password, open the link in the email we sent you. Links work once and expire, so request a new one below if yours no longer works.'}
          </p>

          {/* Self-service direct recovery form */}
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 text-left mb-6">
            <h2 className="text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1 flex items-center gap-1.5">
              <RefreshCw size={14} className="text-blue-600" />
              Get a New Link
            </h2>
            <p className="text-xs text-slate-500 mb-3">
              Enter your email and we'll send you a new link.
            </p>

            {recoveryError && (
              <div className="bg-red-50 text-red-600 p-2.5 rounded text-xs mb-3 border border-red-100">
                {recoveryError}
              </div>
            )}

            {recoverySentMsg && (
              <div className="bg-green-50 text-green-700 p-2.5 rounded text-xs mb-3 border border-green-100 flex items-start gap-1.5">
                <CheckCircle size={14} className="text-green-600 mt-0.5 shrink-0" />
                <span>{recoverySentMsg}</span>
              </div>
            )}

            <form onSubmit={handleRequestFreshLink} className="space-y-2">
              <div className="relative">
                <Mail size={14} className="absolute left-2.5 top-2.5 text-slate-400" />
                <input
                  type="email"
                  value={recoveryEmail}
                  onChange={(e) => setRecoveryEmail(e.target.value)}
                  placeholder="name@company.com"
                  required
                  className="w-full pl-8 pr-3 py-1.5 border border-slate-300 rounded text-xs focus:ring-1 focus:ring-blue-500 focus:border-blue-500 bg-white"
                />
              </div>
              <button
                type="submit"
                disabled={requestingLink}
                className="w-full bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-medium py-1.5 px-3 rounded text-xs transition-colors flex items-center justify-center gap-1.5"
              >
                {requestingLink ? (
                  <>
                    <span className="w-3 h-3 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                    <span>Sending link...</span>
                  </>
                ) : (
                  <span>Send Fresh Activation Link</span>
                )}
              </button>
            </form>
          </div>

          <div className="space-y-2">
            <button
              onClick={() => navigate('/login')}
              className="w-full bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 font-medium py-2 px-4 rounded-md transition-colors text-xs"
            >
              Return to Sign In
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 px-4 py-8">
      <div className="max-w-md w-full bg-white rounded-xl shadow-sm border border-slate-200 p-8 text-center">
        <div className="w-16 h-16 bg-blue-100 text-blue-600 rounded-2xl flex items-center justify-center mx-auto mb-6">
          <ShieldCheck size={32} />
        </div>
        <h1 className="text-2xl font-bold text-slate-900 mb-2">Set Your Password</h1>
        <p className="text-slate-500 mb-6 text-sm">Welcome to QA Buddy! Set your secure password below to activate your account.</p>

        {error && (
          <div className="bg-red-50 text-red-600 p-3 rounded-md text-sm mb-6 text-left border border-red-100">
            {error}
          </div>
        )}
        {success && (
          <div className="bg-green-50 text-green-700 p-3 rounded-md text-sm mb-6 text-left border border-green-100 flex items-start gap-2">
            <CheckCircle size={18} className="text-green-600 mt-0.5 shrink-0" />
            <div>{success}</div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4 text-left">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">New Password</label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-blue-500 focus:border-blue-500 text-sm pr-10"
                placeholder={`At least ${MIN_PASSWORD_LENGTH} characters`}
                required
                minLength={MIN_PASSWORD_LENGTH}
                disabled={submitting || !!success}
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600 transition-colors"
                tabIndex={-1}
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Confirm New Password</label>
            <input
              type={showPassword ? 'text' : 'password'}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-blue-500 focus:border-blue-500 text-sm"
              placeholder="Re-type your new password"
              required
              minLength={MIN_PASSWORD_LENGTH}
              disabled={submitting || !!success}
            />
          </div>

          <button
            type="submit"
            disabled={submitting || !!success}
            className="w-full bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-medium py-2.5 px-4 rounded-md transition-colors flex items-center justify-center mt-2 text-sm shadow-sm"
          >
            {submitting ? (
              <span className="flex items-center gap-2">
                <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                Saving Password...
              </span>
            ) : (
              <span className="flex items-center gap-2">
                <Lock size={16} />
                Activate Account & Save Password
              </span>
            )}
          </button>
        </form>
      </div>
    </div>
  );
}
