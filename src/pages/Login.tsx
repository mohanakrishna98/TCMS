import React, { useState, useEffect } from 'react';
import { MIN_PASSWORD_LENGTH } from '../lib/password';
import { useAuth } from '../context/AuthContext';
import { LOGIN_NOTICE_STORAGE_KEY } from '../context/SessionSecurityContext';
import { ShieldCheck, LogIn, UserPlus, Eye, EyeOff } from 'lucide-react';
import { Navigate } from 'react-router-dom';

export default function Login() {
  const { user, twoStepCodeNeeded, signIn, signUp, resetPassword, error, loading } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [organizationName, setOrganizationName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSignUp, setIsSignUp] = useState(false);
  const [isForgotPassword, setIsForgotPassword] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const [authError, setAuthError] = useState('');
  const [signUpSuccess, setSignUpSuccess] = useState(false);
  const [sessionNotice, setSessionNotice] = useState<{ type: 'lockout' | 'reset_sent'; message: string } | null>(null);

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(LOGIN_NOTICE_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && (parsed.type === 'lockout' || parsed.type === 'reset_sent') && typeof parsed.message === 'string') {
          setSessionNotice(parsed);
        }
        sessionStorage.removeItem(LOGIN_NOTICE_STORAGE_KEY);
      }
    } catch {
      // Ignore storage access errors
    }
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="text-slate-500">Loading...</div>
      </div>
    );
  }

  if (user || twoStepCodeNeeded) {
    return <Navigate to="/dashboard" replace />;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setSignUpSuccess(false);
    try {
      if (isForgotPassword) {
        await resetPassword(email);
        setResetSent(true);
      } else if (isSignUp) {
        const data = await signUp(email, password, organizationName);
        if (data?.user && !data.session) {
          setSignUpSuccess(true);
        }
      } else {
        await signIn(email, password);
      }
    } catch (err: any) {
      setAuthError(err.message || 'Authentication failed');
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 px-4 py-8">
      <div className="max-w-md w-full bg-white rounded-xl shadow-sm border border-slate-200 p-8 text-center relative">
        <a href="/" className="inline-block text-xs font-semibold text-slate-500 hover:text-blue-600 transition-colors mb-4">
          &larr; Back to Platform Overview &amp; Steps
        </a>
        <div className="w-16 h-16 bg-blue-100 text-blue-600 rounded-2xl flex items-center justify-center mx-auto mb-6">
          <ShieldCheck size={32} />
        </div>
        <h1 className="text-2xl font-bold text-slate-900">QA Buddy</h1>
        <p className="text-sm font-medium text-slate-500 mb-4">Your Test Management Application</p>
        <p className="text-slate-500 mb-8">Sign in with your organization account to access the workspace.</p>
        
        {sessionNotice && (
          <div
            role="status"
            className={`p-3 rounded-md text-sm mb-6 text-left border ${
              sessionNotice.type === 'lockout'
                ? 'bg-amber-50 text-amber-800 border-amber-200'
                : 'bg-green-50 text-green-700 border-green-100'
            }`}
          >
            {sessionNotice.message}
          </div>
        )}

        {(error || authError) && (
          <div className="bg-red-50 text-red-600 p-3 rounded-md text-sm mb-6 text-left border border-red-100">
            {error || authError}
          </div>
        )}

        {signUpSuccess && (
          <div className="bg-green-50 text-green-700 p-3 rounded-md text-sm mb-6 text-left border border-green-100">
            <strong>Check your email!</strong> We sent a confirmation link to {email}. You need to confirm your email before you can log in.
            <br/><br/>
            <span className="text-xs text-green-600">Tip for testing: You can turn off "Confirm email" in your Supabase Dashboard settings to skip this step.</span>
          </div>
        )}

        
        {resetSent && (
          <div className="bg-green-50 text-green-700 p-3 rounded-md text-sm mb-6 text-left border border-green-100">
            <strong>Check your email!</strong> We sent a password reset link to {email}.
          </div>
        )}
        <form onSubmit={handleSubmit} className="space-y-4 text-left">
          {isSignUp && !isForgotPassword && (
            <div>
              <label htmlFor="organization-name" className="block text-sm font-medium text-slate-700 mb-1">Organization name</label>
              <input
                id="organization-name"
                value={organizationName}
                onChange={(e) => setOrganizationName(e.target.value)}
                maxLength={100}
                placeholder="Acme Corp"
                className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-blue-500 focus:border-blue-500"
              />
              <p className="mt-1 text-xs text-slate-500">You'll be its admin. Leave this empty if you were invited.</p>
            </div>
          )}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Email</label>
            <input 
              type="email" 
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-blue-500 focus:border-blue-500"
              required 
            />
          </div>
          {!isForgotPassword && (
            <div>
              <div className="flex justify-between items-center mb-1">
                <label className="block text-sm font-medium text-slate-700">Password</label>
                {!isSignUp && (
                  <button type="button" onClick={() => setIsForgotPassword(true)} className="text-xs text-blue-600 hover:underline">
                    Forgot Password?
                  </button>
                )}
              </div>
              <div className="relative">
                <input 
                  type={showPassword ? "text" : "password"} 
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-blue-500 focus:border-blue-500 pr-10"
                  required={!isForgotPassword} 
                  minLength={isSignUp ? MIN_PASSWORD_LENGTH : undefined}
                  placeholder={isSignUp ? `At least ${MIN_PASSWORD_LENGTH} characters` : undefined}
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
          )}

          <button
            type="submit"
            className="w-full bg-slate-900 hover:bg-slate-800 text-white font-medium py-2.5 px-4 rounded-md transition-colors flex items-center justify-center mt-2"
          >
            {isForgotPassword ? null : isSignUp ? <UserPlus size={18} className="mr-2" /> : <LogIn size={18} className="mr-2" />}
            {isForgotPassword ? 'Send Reset Link' : isSignUp ? 'Sign up' : 'Sign in'}
          </button>
          {isForgotPassword && (
            <button
              type="button"
              onClick={() => { setIsForgotPassword(false); setResetSent(false); setAuthError(''); }}
              className="w-full bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 font-medium py-2.5 px-4 rounded-md transition-colors flex items-center justify-center mt-2"
            >
              Back to Login
            </button>
          )}
        </form>

        <p className="text-sm text-slate-600 mt-6">
          {isSignUp ? 'Already have an account?' : "Don't have an account?"}{' '}
          <button 
            onClick={() => setIsSignUp(!isSignUp)}
            className="text-blue-600 hover:underline font-medium"
          >
            {isSignUp ? 'Sign in' : 'Sign up'}
          </button>
        </p>
      </div>
    </div>
  );
}
