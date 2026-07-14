import React from 'react';
import { useAuth } from '../context/AuthContext';
import { ShieldCheck, LogIn } from 'lucide-react';
import { Navigate } from 'react-router-dom';

export default function Login() {
  const { user, signIn, error, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="text-slate-500">Loading...</div>
      </div>
    );
  }

  if (user) {
    return <Navigate to="/" replace />;
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 px-4">
      <div className="max-w-md w-full bg-white rounded-xl shadow-sm border border-slate-200 p-8 text-center">
        <div className="w-16 h-16 bg-blue-100 text-blue-600 rounded-2xl flex items-center justify-center mx-auto mb-6">
          <ShieldCheck size={32} />
        </div>
        <h1 className="text-2xl font-bold text-slate-900 mb-2">QA Nexus</h1>
        <p className="text-slate-500 mb-8">Sign in with your organization account to access the workspace.</p>
        
        {error && (
          <div className="bg-red-50 text-red-600 p-3 rounded-md text-sm mb-6 text-left">
            {error}
          </div>
        )}

        <button
          onClick={signIn}
          className="w-full bg-slate-900 hover:bg-slate-800 text-white font-medium py-2.5 px-4 rounded-md transition-colors flex items-center justify-center"
        >
          <LogIn size={18} className="mr-2" />
          Sign in
        </button>
        <p className="text-xs text-slate-400 mt-4">
          Note: To use Microsoft Authentication, please enable it manually in the Firebase Console.
        </p>
      </div>
    </div>
  );
}
