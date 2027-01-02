import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';
import { AppSettings, AppRole } from '../types';
import { useAuth } from './AuthContext';
import { useWorkspace } from './WorkspaceContext';

type Settings = AppSettings['data'];

interface SettingsContextType {
  /** Settings of one workspace */
  settingsFor: (teamId?: string) => Settings;
  /** Custom roles of one workspace. Owner, Member and Viewer always exist. */
  rolesFor: (teamId?: string) => AppRole[];
  /** Read-only roles from older versions, such as Admin, that members may still have */
  sharedRoles: AppRole[];
  loading: boolean;
  updateSettings: (teamId: string, updates: Partial<Settings>) => Promise<void>;
  /** Copies a workspace's saved settings and roles to all workspaces of its organization, and to new ones */
  applyToOrganization: (teamId: string) => Promise<number>;
  createRole: (teamId: string, name: string, permissions: AppRole['permissions']) => Promise<void>;
  updateRole: (id: string, updates: Partial<AppRole>) => Promise<void>;
  deleteRole: (id: string) => Promise<void>;
}

const defaultSettings: Settings = {
  testCasesHiddenColumns: [],
  defectsHiddenColumns: [],
  profileRestriction: 'none',
};

const SettingsContext = createContext<SettingsContextType | undefined>(undefined);

export const SettingsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const { myRoles } = useWorkspace();
  const [rows, setRows] = useState<AppSettings[]>([]);
  const [roles, setRoles] = useState<AppRole[]>([]);
  const [loading, setLoading] = useState(true);

  // Loaded again when someone joins or creates a workspace
  const [version, setVersion] = useState(0);
  const teamIds = Object.keys(myRoles).sort().join();
  useEffect(() => {
    if (!user) {
      setRows([]);
      setRoles([]);
      setLoading(false);
      return;
    }
    let current = true;
    (async () => {
      const [s, r] = await Promise.all([
        supabase.from('settings').select('*'),
        supabase.from('roles').select('*').order('name'),
      ]);
      if (!current) return;
      if (s.error) console.warn('Could not load settings:', s.error.message);
      else setRows(s.data);
      if (r.error) console.warn('Could not load roles:', r.error.message);
      else setRoles(r.data);
      setLoading(false);
    })();
    return () => { current = false; };
  }, [user?.id, teamIds, version]);

  // Kept as stable objects, so pages can tell when the settings really change
  const settingsByTeam = useMemo(() => {
    const shared = rows.find(s => !s.teamId && s.type === 'global');
    const byTeam: Record<string, Settings> = { '': { ...defaultSettings, ...shared?.data } };
    rows.forEach(s => { if (s.teamId) byTeam[s.teamId] = { ...defaultSettings, ...s.data }; });
    return byTeam;
  }, [rows]);

  const settingsFor = (teamId?: string) => settingsByTeam[teamId || ''] || settingsByTeam[''];
  const rolesFor = (teamId?: string) => teamId ? roles.filter(r => r.teamId === teamId) : [];
  const sharedRoles = roles.filter(r => !r.teamId);

  const updateSettings = async (teamId: string, updates: Partial<Settings>) => {
    const { data, error } = await supabase.from('settings')
      .upsert({ teamId, type: 'workspace', data: { ...settingsFor(teamId), ...updates } }, { onConflict: 'teamId' })
      .select().single();
    if (error) throw error;
    setRows(prev => [...prev.filter(s => s.teamId !== teamId), data]);
  };

  const applyToOrganization = async (teamId: string) => {
    const { data, error } = await supabase.rpc('share_workspace_settings', { p_team_id: teamId });
    if (error) throw error;
    setVersion(v => v + 1);
    return data as number;
  };

  const createRole = async (teamId: string, name: string, permissions: AppRole['permissions']) => {
    const { data, error } = await supabase.from('roles').insert({ teamId, name, permissions }).select().single();
    if (error) throw error;
    setRoles(prev => [...prev, data]);
  };

  const updateRole = async (id: string, updates: Partial<AppRole>) => {
    const { data, error } = await supabase.from('roles').update(updates).eq('id', id).select().single();
    if (error) throw error;
    setRoles(prev => prev.map(r => r.id === id ? data : r));
  };

  const deleteRole = async (id: string) => {
    const { error } = await supabase.from('roles').delete().eq('id', id);
    if (error) throw error;
    setRoles(prev => prev.filter(r => r.id !== id));
  };

  return (
    <SettingsContext.Provider value={{ settingsFor, rolesFor, sharedRoles, loading, updateSettings, applyToOrganization, createRole, updateRole, deleteRole }}>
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
