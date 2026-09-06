import React, { createContext, useContext, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { AppSettings, AppRole } from '../types';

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
  profileRestriction: 'none' as const
};

const SettingsContext = createContext<SettingsContextType | undefined>(undefined);

export const SettingsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [settings, setSettings] = useState<AppSettings['data']>(defaultSettings);
  const [roles, setRoles] = useState<AppRole[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchSettingsAndRoles();
  }, []);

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
      if (rolesData) {
        setRoles(rolesData);
      } else if (rolesError && !rolesError.message.includes('relation "roles" does not exist')) {
         console.warn("Could not load roles:", rolesError);
      }
    } catch (err) {
      console.error('Error fetching settings/roles:', err);
    } finally {
      setLoading(false);
    }
  };

  const updateSettings = async (updates: Partial<AppSettings['data']>) => {
    const newSettings = { ...settings, ...updates };
    setSettings(newSettings); // Optimistic UI
    try {
      await supabase.from('settings').upsert({ type: 'global', data: newSettings }, { onConflict: 'type' });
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
