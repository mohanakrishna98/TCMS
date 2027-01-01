import React, { createContext, useContext, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { AppSettings, AppRole } from '../types';
import { useAuth } from './AuthContext';

interface SettingsContextType {
  settings: AppSettings['data'];
  roles: AppRole[];
  loading: boolean;
  updateSettings: (updates: Partial<AppSettings['data']>) => Promise<void>;
  createRole: (name: string, permissions: AppRole['permissions']) => Promise<void>;
  updateRole: (id: string, updates: Partial<AppRole>) => Promise<void>;
  deleteRole: (id: string) => Promise<void>;
}

const defaultSettings = {
  testCasesHiddenColumns: [],
  defectsHiddenColumns: [],
  profileRestriction: 'none' as const,
  archivedWorkspaces: [],
  archivedProjects: [],
  archivedReleases: []
};

const SettingsContext = createContext<SettingsContextType | undefined>(undefined);

export const SettingsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const [settings, setSettings] = useState<AppSettings['data']>(defaultSettings);
  const [roles, setRoles] = useState<AppRole[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchSettingsAndRoles();
  }, [user?.id]);

  const fetchSettingsAndRoles = async () => {
    try {
      // Fetch settings
      const { data: settingsData, error: settingsError } = await supabase.from('settings').select('*').eq('type', 'global').single();
      if (settingsData && settingsData.data) {
        setSettings({ ...defaultSettings, ...settingsData.data });
      } else if (settingsError && !settingsError.message.includes('relation "settings" does not exist')) {
         console.warn("Could not load settings:", settingsError);
      }

      
      // Fetch roles
      const { data: rolesData, error: rolesError } = await supabase.from('roles').select('*').order('name');
      
      if (rolesData && rolesData.length > 0) {
        setRoles(rolesData);
      } else {
        // Fallback to default roles if table is empty or missing
        setRoles([
          {
            id: 'role-1',
            name: 'Admin',
            permissions: { manageSettings: true, manageTeam: true, viewTestCases: true, viewDefects: true, editProfile: true }
          },
          {
            id: 'role-2',
            name: 'Member',
            permissions: { manageSettings: false, manageTeam: false, viewTestCases: true, viewDefects: true, editProfile: true }
          },
          {
            id: 'role-3',
            name: 'Viewer',
            permissions: { manageSettings: false, manageTeam: false, viewTestCases: true, viewDefects: true, editProfile: false }
          }
        ]);
      }

    } catch (err: any) {
      if (err?.message?.includes('Failed to fetch') || String(err).includes('Failed to fetch')) {
        console.warn('Network issue fetching settings/roles (using default cache):', err?.message);
      } else {
        console.warn('Issue fetching settings/roles:', err);
      }
    } finally {
      setLoading(false);
    }
  };

  const updateSettings = async (updates: Partial<AppSettings['data']>) => {
    const newSettings = { ...settings, ...updates };
    setSettings(newSettings); // Optimistic UI
    try {
      const { error } = await supabase.from('settings').upsert({ type: 'global', data: newSettings }, { onConflict: 'type' });
      if (error) {
         console.error("Supabase error updating settings:", error);
         alert("Failed to update settings in database: " + error.message + "\n\nPlease make sure the 'settings' table exists and has RLS policies allowing updates.");
      }
    } catch (err) {
      console.error("Failed to update settings:", err);
      // Revert optimism if needed (not doing for simplicity)
    }
  };

  const createRole = async (name: string, permissions: AppRole['permissions']) => {
    const { data, error } = await supabase.from('roles').insert({ name, permissions }).select().single();
    if (error) throw error;
    if (data) setRoles(prev => [...prev, data]);
  };

  const updateRole = async (id: string, updates: Partial<AppRole>) => {
    const { data, error } = await supabase.from('roles').update(updates).eq('id', id).select().single();
    if (error) throw error;
    if (data) setRoles(prev => prev.map(r => r.id === id ? data : r));
  };

  const deleteRole = async (id: string) => {
    const { error } = await supabase.from('roles').delete().eq('id', id);
    if (error) throw error;
    setRoles(prev => prev.filter(r => r.id !== id));
  };

  return (
    <SettingsContext.Provider value={{ settings, roles, loading, updateSettings, createRole, updateRole, deleteRole }}>
      {children}
    </SettingsContext.Provider>
  );
};

export const useSettings = () => {
  const context = useContext(SettingsContext);
  if (context === undefined) {
    throw new Error('useSettings must be used within a SettingsProvider');
  }
  return context;
};
