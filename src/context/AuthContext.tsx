import React, { createContext, useContext, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { User } from '@supabase/supabase-js';
import { logSecurityEvent } from '../lib/auditLogger';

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
  signIn: (email?: string, password?: string) => Promise<void>;
  signUp: (email?: string, password?: string) => Promise<any>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  error: string | null;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchSession = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      setUser(session?.user || null);
      if (session?.user) {
        await fetchProfile(session.user.id);
      }
      setLoading(false);
    };

    fetchSession();

    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (_event, session) => {
      setUser(session?.user || null);
      if (session?.user) {
        await fetchProfile(session.user.id);
      } else {
        setProfile(null);
      }
      setLoading(false);
    });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  const fetchProfile = async (userId: string) => {
    try {
      // First try to fetch the user with their role joined
      // Note: If the roles table doesn't exist yet, this will fail gracefully and we fallback
      const { data, error } = await supabase.from('users').select('*, roles(name, permissions)').eq('id', userId).single();
      
      if (error && error.code !== 'PGRST116') {
        // Silently ignore network "Failed to fetch" errors which are common in preview iframes or adblockers
        if (error.message === 'TypeError: Failed to fetch' || error.message.includes('Failed to fetch')) {
          console.warn('Network issue fetching profile (this is safe to ignore in preview).');
        } else if (error.message.includes('roles')) {
           // Roles table might not exist yet. Fallback to basic fetch
           const { data: basicData, error: basicError } = await supabase.from('users').select('*').eq('id', userId).single();
           if (basicData) {
              const isAdmin = basicData.role === 'admin';
              setProfile({
                uid: basicData.id,
                email: basicData.email,
                displayName: basicData.displayName,
                role: basicData.role,
                permissions: {
                  manageSettings: isAdmin,
                  manageTeam: isAdmin,
                  viewTestCases: true,
                  viewDefects: true,
                  editProfile: true
                }
              });
           }
           return;
        } else {
          console.error("Error fetching profile:", error);
        }
      }
      
      if (data) {
        // If we have a custom role mapped
        let permissions = {
          manageSettings: data.role === 'admin',
          manageTeam: data.role === 'admin',
          viewTestCases: true,
          viewDefects: true,
          editProfile: true
        };

        if (data.roles && data.roles.permissions) {
           permissions = { ...permissions, ...data.roles.permissions };
        }

        setProfile({
          uid: data.id,
          email: data.email,
          displayName: data.displayName,
          role: data.roles?.name || data.role,
          roleId: data.roleId,
          permissions
        });
      }
    } catch (err) {
      console.error(err);
    }
  };

  const signIn = async (email?: string, password?: string) => {
    try {
      setError(null);
      if (email && password) {
        const { data, error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) {
          logSecurityEvent({
            actorId: 'anonymous',
            actorEmail: email,
            action: 'AUTH_LOGIN_FAILED',
            category: 'authentication',
            severity: 'warn',
            resourceType: 'auth_session',
            resourceId: email,
            details: { reason: error.message }
          });
          throw error;
        }

        if (data.user) {
          logSecurityEvent({
            actorId: data.user.id,
            actorEmail: data.user.email || email,
            action: 'AUTH_LOGIN_SUCCESS',
            category: 'authentication',
            severity: 'info',
            resourceType: 'auth_session',
            resourceId: data.user.id,
            details: { method: 'password' }
          });
        }
      }
    } catch (err: any) {
      setError(err.message || 'Error signing in');
      throw err;
    }
  };

  const signUp = async (email?: string, password?: string) => {
    try {
      setError(null);
      if (email && password) {
        const { data, error } = await supabase.auth.signUp({ 
          email, 
          password,
          options: {
            data: { displayName: email.split('@')[0] }
          }
        });
        if (error) throw error;

        if (data?.user) {
          logSecurityEvent({
            actorId: data.user.id,
            actorEmail: data.user.email || email,
            action: 'AUTH_USER_REGISTRATION',
            category: 'authentication',
            severity: 'info',
            resourceType: 'user_account',
            resourceId: data.user.id,
            details: { email }
          });
        }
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
      logSecurityEvent({
        actorId: user.id,
        actorEmail: user.email || 'user',
        action: 'AUTH_PASSWORD_CHANGED',
        category: 'authentication',
        severity: 'info',
        resourceType: 'user_account',
        resourceId: user.id,
        details: { status: 'Password successfully updated' }
      });
    }
  };

  const signOut = async () => {
    try {
      if (user) {
        logSecurityEvent({
          actorId: user.id,
          actorEmail: user.email || 'user',
          action: 'AUTH_LOGOUT',
          category: 'authentication',
          severity: 'info',
          resourceType: 'auth_session',
          resourceId: user.id,
          details: { method: 'manual_sign_out' }
        });
      }
      await supabase.auth.signOut();
    } catch (err: any) {
      console.error('Error signing out:', err);
    }
  };

  const refreshProfile = async () => {
    if (user) {
      await fetchProfile(user.id);
    }
  };

  return (
    <AuthContext.Provider value={{ user, profile, loading, signIn, signUp, signOut, refreshProfile, resetPassword, updatePassword, error }}>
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
