import React, { createContext, useContext, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { Session, User } from '@supabase/supabase-js';
import { logAppEvent } from '../lib/auditLogger';
import { twoStepState } from '../lib/twoStep';

import { AppRole } from '../types';

export interface UserProfile {
  uid: string;
  email: string | null;
  displayName: string | null;
  role: string;
  roleId?: string;
  permissions: {
    manageSettings: boolean;
    manageTeam: boolean;
    viewTestCases: boolean;
    viewDefects: boolean;
    editProfile: boolean;
  };
}

interface AuthContextType {
  user: User | null;
  profile: UserProfile | null;
  loading: boolean;
  /** The password was right, but the code is still missing. `user` stays null until then. */
  twoStepCodeNeeded: boolean;
  twoStepEnabled: boolean;
  signIn: (email?: string, password?: string) => Promise<void>;
  signUp: (email?: string, password?: string, organizationName?: string) => Promise<any>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  updatePassword: (password: string) => Promise<void>;
  error: string | null;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [twoStep, setTwoStep] = useState({ enabled: false, codeNeeded: false });
  const [error, setError] = useState<string | null>(null);

  const getFallbackProfile = (userId: string, currentUser?: User | null): UserProfile => {
    try {
      const cached = localStorage.getItem(`qa_nexus_cached_profile_${userId}`);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (parsed && parsed.uid === userId) return parsed;
      }
    } catch (_) {}

    const meta = (currentUser?.user_metadata || {}) as any;
    const email = currentUser?.email || null;
    const displayName = meta.displayName || meta.full_name || meta.name || email?.split('@')[0] || 'User';

    return {
      uid: userId,
      email,
      displayName,
      role: 'user',
      permissions: {
        manageSettings: false,
        manageTeam: false,
        viewTestCases: true,
        viewDefects: true,
        editProfile: true
      }
    };
  };

  useEffect(() => {
    const applySession = async (session: Session | null) => {
      const state = twoStepState(session);
      setTwoStep(state);
      const currentUser = state.codeNeeded ? null : session?.user || null;
      setUser(currentUser);
      if (currentUser) {
        setProfile(prev => prev || getFallbackProfile(currentUser.id, currentUser));
        await fetchProfile(currentUser.id, currentUser);
      } else {
        setProfile(null);
      }
      setLoading(false);
    };

    const fetchSession = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      await applySession(session);
    };

    fetchSession();

    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (_event, session) => {
      await applySession(session);
    });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  const fetchProfile = async (userId: string, currentUser?: User | null) => {
    const userObj = currentUser || user;
    try {
      // First try to fetch the user with their role joined
      let { data, error } = await supabase.from('users').select('*, roles(name, permissions)').eq('id', userId).single();
      
      if (error) {
        // If JWT clock skew (PGRST303) or token error, attempt anon key direct fetch to bypass skewed user session token
        if (error.code === 'PGRST303' || error.message?.includes('JWT') || error.message?.includes('future')) {
          console.warn('Clock skew or JWT issue detected (PGRST303). Falling back to direct query...');
          try {
            const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || 'https://ppwfcuicpicebnzozhva.supabase.co';
            const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InBwd2ZjdWljcGljZWJuem96aHZhIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODgyOTY3NzcsImV4cCI6MjEwMzg3Mjc3N30.bsZpws7TH9EdlOqoSoxrp5M768xLd2TqUymTIeiauYo';
            const res = await fetch(`${supabaseUrl}/rest/v1/users?id=eq.${userId}&select=*`, {
              headers: {
                apikey: supabaseKey,
                Authorization: `Bearer ${supabaseKey}`
              }
            });
            if (res.ok) {
              const list = await res.json();
              if (Array.isArray(list) && list.length > 0) {
                data = list[0];
                error = null;
              }
            }
          } catch (directErr) {
            console.warn('Direct query fallback failed:', directErr);
          }
        } else if (error.message?.includes('roles') || error.code === '42P01') {
          // Roles table might not exist yet. Fallback to basic fetch
          const { data: basicData } = await supabase.from('users').select('*').eq('id', userId).single();
          if (basicData) {
            data = basicData;
            error = null;
          }
        } else if (error.code !== 'PGRST116') {
          console.warn('Notice fetching profile (applying fallback):', error.message || error);
        }
      }
      
      if (data) {
        let permissions = {
          manageSettings: data.role === 'admin' || data.role === 'lead',
          manageTeam: data.role === 'admin' || data.role === 'lead',
          viewTestCases: true,
          viewDefects: true,
          editProfile: true
        };

        if (data.roles && data.roles.permissions) {
          permissions = { ...permissions, ...data.roles.permissions };
        }

        const profileObj: UserProfile = {
          uid: data.id,
          email: data.email || userObj?.email || null,
          displayName: data.displayName || userObj?.user_metadata?.displayName || userObj?.email?.split('@')[0] || 'User',
          role: data.roles?.name || data.role || 'user',
          roleId: data.roleId,
          permissions
        };

        setProfile(profileObj);
        try {
          localStorage.setItem(`qa_nexus_cached_profile_${userId}`, JSON.stringify(profileObj));
        } catch (_) {}
        return;
      }

      // If no database record or still in error, assign resilient profile
      const fallback = getFallbackProfile(userId, userObj);
      setProfile(fallback);
    } catch (err) {
      console.warn('Exception in fetchProfile (applying resilient fallback):', err);
      const fallback = getFallbackProfile(userId, userObj);
      setProfile(fallback);
    }
  };

  const signIn = async (email?: string, password?: string) => {
    try {
      setError(null);
      if (email && password) {
        const { data, error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) {
          throw error;
        }

        if (data.user) {
          logAppEvent('AUTH_LOGIN_SUCCESS', 'authentication', 'info', { method: 'password' });
        }
      }
    } catch (err: any) {
      setError(err.message || 'Error signing in');
      throw err;
    }
  };

  const signUp = async (email?: string, password?: string, organizationName?: string) => {
    try {
      setError(null);
      if (email && password) {
        const { data, error } = await supabase.auth.signUp({ 
          email, 
          password,
          options: {
            data: { displayName: email.split('@')[0], ...(organizationName?.trim() && { organizationName: organizationName.trim() }) }
          }
        });
        if (error) throw error;

        return data;
      }
    } catch (err: any) {
      setError(err.message || 'Error signing up');
      throw err;
    }
  };

  const resetPassword = async (email: string) => {
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: window.location.origin + '/update-password',
    });
    if (error) throw error;
  };

  const updatePassword = async (password: string) => {
    const { error } = await supabase.auth.updateUser({ password });
    if (error) throw error;
    if (user) {
      logAppEvent('AUTH_PASSWORD_CHANGED', 'authentication', 'info', { status: 'Password successfully updated' });
    }
  };

  const signOut = async () => {
    try {
      if (user) {
        await logAppEvent('AUTH_LOGOUT', 'authentication', 'info', { method: 'manual_sign_out' });
      }
      await supabase.auth.signOut();
    } catch (err: any) {
      console.error('Error signing out:', err);
    }
  };

  const refreshProfile = async () => {
    if (user) {
      await fetchProfile(user.id, user);
    }
  };

  return (
    <AuthContext.Provider value={{ user, profile, loading, twoStepCodeNeeded: twoStep.codeNeeded, twoStepEnabled: twoStep.enabled, signIn, signUp, signOut, refreshProfile, resetPassword, updatePassword, error }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
