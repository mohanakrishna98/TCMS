import React, { createContext, useContext, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { Team, TeamMember } from '../types';
import { useAuth } from './AuthContext';

interface WorkspaceContextType {
  teams: Team[];
  activeTeam: Team | null;
  setActiveTeam: (team: Team | null) => void;
  loading: boolean;
  rlsError: boolean;
  createTeam: (name: string) => Promise<Team>;
  deleteTeam: (id: string) => Promise<void>;
  updateTeam: (id: string, updates: Partial<Team>) => Promise<void>;
  teamMembers: TeamMember[];
  fetchTeamMembers: (teamId: string) => Promise<void>;
  addTeamMember: (teamId: string, email: string, role: string) => Promise<{ success: boolean; message: string; emailSent?: boolean; directLink?: string }>;
  updateTeamMemberRole: (teamId: string, userId: string, newRole: string) => Promise<void>;
  transferWorkspaceOwnership: (teamId: string, newOwnerUserId: string, currentUserId?: string) => Promise<void>;
  getMemberActivationLink: (email: string) => Promise<{ success: boolean; directLink?: string; emailSent?: boolean }>;
  removeTeamMember: (teamId: string, userId: string) => Promise<void>;
}

const WorkspaceContext = createContext<WorkspaceContextType | undefined>(undefined);

export const WorkspaceProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const [teams, setTeams] = useState<Team[]>([]);
  const [activeTeam, setActiveTeam] = useState<Team | null>(null);
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [rlsError, setRlsError] = useState(false);

  useEffect(() => {
    if (user) {
      fetchTeams();
    } else {
      setTeams([]);
      setActiveTeam(null);
      setLoading(false);
      setRlsError(false);
    }
  }, [user]);

  const fetchTeams = async () => {
    setLoading(true);
    setRlsError(false);
    try {
      const { data, error } = await supabase.from('teams').select('*').order('name');
      if (error) {
        console.error("Error fetching teams:", error);
        if (error.code === '42P17' || (error.message && error.message.includes('recursion'))) {
          setRlsError(true);
        }
      } else if (data) {
        setTeams(data);
        if (data.length > 0 && !activeTeam) {
          setActiveTeam(data[0]);
        } else if (data.length === 0) {
          setActiveTeam(null);
        }
      }
    } catch (err) {
      console.error("Fetch teams exception:", err);
    }
    setLoading(false);
  };

  const createTeam = async (name: string): Promise<Team> => {
    // Note: Due to RLS, inserting into teams is allowed. But the user isn't a member automatically via RLS.
    // Wait, in Supabase RLS, if a user creates a team, we need a trigger or an RPC to add them as an owner,
    // otherwise they might not be able to read it back!
    // Since we can't use RPC here easily, we can insert the team (it returns the team because the user created it? No, the select policy checks team_members!)
    // If the select policy checks team_members, the user won't get the inserted record back unless they are in team_members.
    // Let's check our RLS.
    // Insert on teams: `WITH CHECK (auth.uid() IS NOT NULL)`
    // Select on teams: `USING (EXISTS (SELECT 1 FROM team_members WHERE teamId = teams.id AND userId = auth.uid()))`
    // So `insert().select()` will return null/error because of the select policy!
    
    // Instead of raw insert, let's just do it in two steps if it allows, but select() will fail.
    // Wait, let's try to insert, and if it fails to select, we'll manually fetch it... no, we can't fetch it without being a member.
    // This is a common Supabase RLS gotcha. A postgres function (RPC) is usually needed.
    // However, maybe we can just do the insert without `.select().single()`, and then insert into team_members, and THEN fetch it!
    
    // Step 1: Insert without returning the row, but we need the ID! 
    // Since we generate UUIDs, we can generate the UUID on the client!
    const newTeamId = crypto.randomUUID();
    
    const { error: teamError } = await supabase
      .from('teams')
      .insert({ id: newTeamId, name });
      
    if (teamError) throw teamError;

    // Step 2: Insert the creator as the owner in team_members
    const { error: memberError } = await supabase
      .from('team_members')
      .insert({ teamId: newTeamId, userId: user!.id, role: 'owner' });

    if (memberError) throw memberError;

    // Step 3: Now we can safely fetch it
    const { data: newTeam, error: fetchError } = await supabase
      .from('teams')
      .select('*')
      .eq('id', newTeamId)
      .single();

    if (fetchError || !newTeam) throw fetchError || new Error("Failed to load new team");

    setTeams(prev => [...prev, newTeam]);
    if (!activeTeam) setActiveTeam(newTeam);
    
    return newTeam;
  };

    const deleteTeam = async (id: string) => {
    try {
      // 1. Call the backend RPC to handle the secure cascading deletion
      const { error: rpcError } = await supabase.rpc('delete_workspace_force', { workspace_id: id });
      
      if (rpcError) {
        console.error("Workspace deletion failed at database level:", rpcError);
        if (rpcError.message.includes('Could not find') || rpcError.code === 'PGRST202') {
          throw new Error("System Error: The backend database function 'delete_workspace_force' is missing. Please contact your administrator to run the required SQL setup scripts.");
        }
        throw new Error(rpcError.message || "Failed to delete workspace due to database permissions.");
      }
      
      // Update local state ONLY if the database deletion succeeded
      setTeams(prev => {
        const next = prev.filter(t => t.id !== id);
        if (activeTeam?.id === id) {
          setTimeout(() => setActiveTeam(next.length > 0 ? next[0] : null), 0);
        }
        return next;
      });
      
    } catch (err: any) {
      console.error("Delete team exception:", err);
      throw err; // bubble up so UI catches it and shows the alert
    }
  };

  const updateTeam = async (id: string, updates: Partial<Team>) => {
    const { error } = await supabase.from('teams').update(updates).eq('id', id);
    if (error) throw error;
    setTeams(prev => prev.map(t => t.id === id ? { ...t, ...updates } : t));
    if (activeTeam?.id === id) {
      setActiveTeam({ ...activeTeam, ...updates });
    }
  };

  const fetchTeamMembers = async (teamId: string) => {
    const { data, error } = await supabase
      .from('team_members')
      .select('*, users:userId(email, displayName)')
      .eq('teamId', teamId);
      
    if (error) console.error("Error fetching members:", error);
    if (data) setTeamMembers(data);
  };

  const addTeamMember = async (teamId: string, email: string, role: string): Promise<{ success: boolean; message: string; emailSent?: boolean; directLink?: string }> => {
    const trimmedEmail = email.trim().toLowerCase();
    
    try {
      // First check if user exists in public.users
      const { data: userData } = await supabase
        .from('users')
        .select('id')
        .eq('email', trimmedEmail)
        .maybeSingle();

      let targetUserId = userData?.id;

      if (!targetUserId) {
        // Create user record in public.users if not present
        const newUserId = crypto.randomUUID();
        const { error: insertUserErr } = await supabase.from('users').upsert({
          id: newUserId,
          email: trimmedEmail,
          displayName: trimmedEmail.split('@')[0],
          role: 'user',
        });
        if (insertUserErr) {
          console.warn('Could not auto-create user in public.users:', insertUserErr);
        } else {
          targetUserId = newUserId;
        }
      }

      if (targetUserId) {
        const { error: memberError } = await supabase.from('team_members').insert({
          teamId,
          userId: targetUserId,
          role,
        });
        if (memberError && !memberError.message?.includes('duplicate key')) {
          throw memberError;
        }
        await fetchTeamMembers(teamId);
        return {
          success: true,
          emailSent: false,
          message: `User ${trimmedEmail} was added to the workspace.`,
        };
      }

      throw new Error(`Could not find or create user profile for ${trimmedEmail}`);
    } catch (err: any) {
      console.error('addTeamMember error:', err);
      throw err;
    }
  };

  const getMemberActivationLink = async (email: string): Promise<{ success: boolean; directLink?: string; emailSent?: boolean }> => {
    const trimmed = email.trim().toLowerCase();
    const publicOrigin = window.location.origin.replace('ais-dev-', 'ais-pre-');
    try {
      const response = await fetch('/api/get-member-link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: trimmed, origin: publicOrigin }),
      });
      if (response.ok) {
        const data = await response.json();
        return data;
      }
    } catch (e) {
      // Backend unavailable, fallback to client-side supabase reset
    }

    const redirectUrl = `${publicOrigin}/update-password`;
    const { error } = await supabase.auth.resetPasswordForEmail(trimmed, {
      redirectTo: redirectUrl,
    });
    if (error) {
      throw error;
    }
    return {
      success: true,
      emailSent: true,
      directLink: `${redirectUrl}?email=${encodeURIComponent(trimmed)}`,
    };
  };

  const updateTeamMemberRole = async (teamId: string, userId: string, newRole: string) => {
    try {
      const response = await fetch('/api/update-member-role', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ teamId, userId, newRole }),
      });

      if (response.ok) {
        setTeamMembers(prev => prev.map(m => m.userId === userId ? { ...m, role: newRole } : m));
        return;
      }
    } catch (apiErr) {
      console.warn('Backend update-member-role API failed, trying direct Supabase client:', apiErr);
    }

    // Direct Supabase fallback
    const { error } = await supabase
      .from('team_members')
      .update({ role: newRole })
      .match({ teamId, userId });

    if (error) throw error;
    setTeamMembers(prev => prev.map(m => m.userId === userId ? { ...m, role: newRole } : m));
  };

  const transferWorkspaceOwnership = async (teamId: string, newOwnerUserId: string, currentUserId?: string) => {
    // 1. Promote target user to owner
    await updateTeamMemberRole(teamId, newOwnerUserId, 'owner');

    // 2. If the existing owner is transferring sole ownership, adjust their role to member
    if (currentUserId && currentUserId !== newOwnerUserId) {
      await updateTeamMemberRole(teamId, currentUserId, 'member');
    }
  };

  const removeTeamMember = async (teamId: string, userId: string) => {
    try {
      const res = await fetch('/api/remove-member', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ teamId, userId }),
      });
      if (res.ok) {
        setTeamMembers(prev => prev.filter(m => m.userId !== userId));
        return;
      }
    } catch (e) {
      console.warn('Backend remove-member failed, fallback to client delete:', e);
    }

    const { error } = await supabase
      .from('team_members')
      .delete()
      .match({ teamId, userId });
      
    if (error) throw error;
    setTeamMembers(prev => prev.filter(m => m.userId !== userId));
  };

  return (
    <WorkspaceContext.Provider value={{
      teams, activeTeam, setActiveTeam, loading, rlsError,
      createTeam, deleteTeam, updateTeam,
      teamMembers, fetchTeamMembers, addTeamMember, updateTeamMemberRole, transferWorkspaceOwnership, removeTeamMember
    }}>
      {children}
    </WorkspaceContext.Provider>
  );
};

export const useWorkspace = () => {
  const context = useContext(WorkspaceContext);
  if (context === undefined) {
    throw new Error('useWorkspace must be used within a WorkspaceProvider');
  }
  return context;
};
