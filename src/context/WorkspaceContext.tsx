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
  updateTeam: (id: string, name: string) => Promise<void>;
  teamMembers: TeamMember[];
  fetchTeamMembers: (teamId: string) => Promise<void>;
  addTeamMember: (teamId: string, email: string, role: string) => Promise<void>;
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
      console.error(err);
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
    const { error } = await supabase.from('teams').delete().eq('id', id);
    if (error) throw error;
    setTeams(prev => prev.filter(t => t.id !== id));
    if (activeTeam?.id === id) {
      setActiveTeam(teams.filter(t => t.id !== id)[0] || null);
    }
  };

  const updateTeam = async (id: string, name: string) => {
    const { error } = await supabase.from('teams').update({ name }).eq('id', id);
    if (error) throw error;
    setTeams(prev => prev.map(t => t.id === id ? { ...t, name } : t));
    if (activeTeam?.id === id) {
      setActiveTeam({ ...activeTeam, name });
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

  const addTeamMember = async (teamId: string, email: string, role: string) => {
    // In a real system, you'd send an invite. For this MVP, we try to find the user by email in a public view or we just do a function.
    // Wait, we can't query auth.users by email directly from the client.
    // Instead, we will query the 'users' table which is our public profile table.
    const { data: userData, error: userError } = await supabase
      .from('users')
      .select('id')
      .eq('email', email)
      .single();
      
    if (userError || !userData) {
       throw new Error("User with this email not found in the system. They must sign up first.");
    }
    
    const { error } = await supabase.from('team_members').insert({
      teamId,
      userId: userData.id,
      role
    });
    
    if (error) throw error;
    
    await fetchTeamMembers(teamId);
  };

  const removeTeamMember = async (teamId: string, userId: string) => {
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
      teamMembers, fetchTeamMembers, addTeamMember, removeTeamMember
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
