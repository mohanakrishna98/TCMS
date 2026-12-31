import React, { createContext, useContext, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { Team, TeamMember, WorkspaceInvite } from '../types';
import { useAuth } from './AuthContext';
import { logSecurityEvent } from '../lib/auditLogger';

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
  pendingInvites: WorkspaceInvite[];
  cancelInvite: (id: string) => Promise<void>;
  addTeamMember: (teamId: string, email: string, role: string) => Promise<{ success: boolean; message: string; emailSent?: boolean; directLink?: string }>;
  updateTeamMemberRole: (teamId: string, userId: string, newRole: string) => Promise<void>;
  transferWorkspaceOwnership: (teamId: string, newOwnerUserId: string, currentUserId?: string) => Promise<void>;
  getMemberActivationLink: (email: string) => Promise<{ success: boolean; directLink?: string; emailSent?: boolean }>;
  removeTeamMember: (teamId: string, userId: string) => Promise<void>;
}

const WorkspaceContext = createContext<WorkspaceContextType | undefined>(undefined);

export const WorkspaceProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const [teams, setTeams] = useState<Team[]>(() => {
    try {
      const cached = localStorage.getItem('qa_nexus_cached_teams');
      return cached ? JSON.parse(cached) : [];
    } catch {
      return [];
    }
  });
  const [activeTeam, setActiveTeamState] = useState<Team | null>(() => {
    try {
      const cachedActive = localStorage.getItem('qa_nexus_cached_active_team');
      if (cachedActive) return JSON.parse(cachedActive);
      const cached = localStorage.getItem('qa_nexus_cached_teams');
      const list = cached ? JSON.parse(cached) : [];
      return list.length > 0 ? list[0] : null;
    } catch {
      return null;
    }
  });
  const [pendingInvites, setPendingInvites] = useState<WorkspaceInvite[]>([]);
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [rlsError, setRlsError] = useState(false);

  const setActiveTeam = (team: Team | null) => {
    setActiveTeamState(team);
    if (team) {
      localStorage.setItem('qa_nexus_cached_active_team', JSON.stringify(team));
    } else {
      localStorage.removeItem('qa_nexus_cached_active_team');
    }
  };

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

  useEffect(() => {
    if (activeTeam?.id) {
      fetchTeamMembers(activeTeam.id);
      setPendingInvites([]);
      fetchPendingInvites(activeTeam.id);
    } else {
      setTeamMembers([]);
      setPendingInvites([]);
    }
  }, [activeTeam?.id]);

  const fetchTeams = async () => {
    setLoading(true);
    setRlsError(false);

    // Join any workspaces this person was invited to before they had an account.
    const { error: claimError } = await supabase.rpc('claim_workspace_invites');
    if (claimError && claimError.code !== 'PGRST202') {
      console.warn('Could not check for workspace invites:', claimError.message);
    }

    try {
      const { data, error } = await supabase.from('teams').select('*').order('name');
      if (error) {
        if (error.message?.includes('Failed to fetch') || error.message === 'TypeError: Failed to fetch') {
          console.warn("Network offline or transient fetch issue fetching teams (using local cache):", error.message);
        } else {
          console.warn("Issue fetching teams:", error);
          if (error.code === '42P17' || (error.message && error.message.includes('recursion'))) {
            setRlsError(true);
          }
        }
        // Fallback to cache if teams state is currently empty
        try {
          const cached = localStorage.getItem('qa_nexus_cached_teams');
          if (cached) {
            const parsed = JSON.parse(cached);
            if (parsed.length > 0) {
              setTeams(parsed);
              if (!activeTeam) setActiveTeam(parsed[0]);
            }
          }
        } catch (_) {}
      } else if (data) {
        setTeams(data);
        localStorage.setItem('qa_nexus_cached_teams', JSON.stringify(data));
        if (data.length > 0) {
          const stillExists = activeTeam && data.some(t => t.id === activeTeam.id);
          const nextActive = stillExists ? activeTeam : data[0];
          setActiveTeam(nextActive);
        } else {
          setActiveTeam(null);
        }
      }
    } catch (err: any) {
      if (err?.message?.includes('Failed to fetch') || String(err).includes('Failed to fetch')) {
        console.warn("Network issue fetching teams (using cache fallback):", err?.message);
      } else {
        console.warn("Fetch teams exception:", err);
      }
      try {
        const cached = localStorage.getItem('qa_nexus_cached_teams');
        if (cached) {
          const parsed = JSON.parse(cached);
          if (parsed.length > 0) {
            setTeams(parsed);
            if (!activeTeam) setActiveTeam(parsed[0]);
          }
        }
      } catch (_) {}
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

    if (user) {
      logSecurityEvent({
        actorId: user.id,
        actorEmail: user.email || 'user',
        action: 'WORKSPACE_CREATED',
        category: 'access_control',
        severity: 'info',
        resourceType: 'workspace',
        resourceId: newTeam.id,
        details: { workspaceName: newTeam.name }
      });
    }
    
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

      if (user) {
        logSecurityEvent({
          actorId: user.id,
          actorEmail: user.email || 'user',
          action: 'WORKSPACE_DELETED',
          category: 'access_control',
          severity: 'warn',
          resourceType: 'workspace',
          resourceId: id,
          details: { workspaceId: id }
        });
      }
      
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
    try {
      const { data, error } = await supabase
        .from('team_members')
        .select('*, users:userId(email, displayName)')
        .eq('teamId', teamId);
        
      if (error) {
        if (error.message?.includes('Failed to fetch') || error.message === 'TypeError: Failed to fetch') {
          console.warn("Network issue fetching members (preview fallback):", error.message);
        } else {
          console.warn("Issue fetching members:", error);
        }
        try {
          const cached = localStorage.getItem(`qa_nexus_members_${teamId}`);
          if (cached) setTeamMembers(JSON.parse(cached));
        } catch (_) {}
      } else if (data) {
        let enrichedData = [...data];
        const missingUserIds = enrichedData
          .filter(m => (!m.users || !m.users.email) && m.userId)
          .map(m => m.userId);

        if (missingUserIds.length > 0) {
          try {
            const { data: missingUsers } = await supabase
              .from('users')
              .select('id, email, displayName')
              .in('id', missingUserIds);
            
            if (missingUsers && missingUsers.length > 0) {
              const userMap = new Map(missingUsers.map((u: any) => [u.id, u]));
              enrichedData = enrichedData.map(m => {
                if ((!m.users || !m.users.email) && userMap.has(m.userId)) {
                  return { ...m, users: userMap.get(m.userId) };
                }
                return m;
              });
            }
          } catch (fetchUsersErr) {
            console.warn("Could not fetch missing user profiles:", fetchUsersErr);
          }
        }
        setTeamMembers(enrichedData);
        localStorage.setItem(`qa_nexus_members_${teamId}`, JSON.stringify(enrichedData));
      }
    } catch (err: any) {
      console.warn("Exception fetching members:", err?.message || err);
      try {
        const cached = localStorage.getItem(`qa_nexus_members_${teamId}`);
        if (cached) setTeamMembers(JSON.parse(cached));
      } catch (_) {}
    }
  };

  const fetchPendingInvites = async (teamId: string) => {
    const { data, error } = await supabase
      .from('workspace_invites')
      .select('*')
      .eq('teamId', teamId)
      .order('createdAt');
    setPendingInvites(error ? [] : data || []);
  };

  const cancelInvite = async (id: string) => {
    const { error } = await supabase.from('workspace_invites').delete().eq('id', id);
    if (error) throw error;
    setPendingInvites(prev => prev.filter(i => i.id !== id));
  };

  const addTeamMember = async (teamId: string, email: string, role: string): Promise<{ success: boolean; message: string; emailSent?: boolean; directLink?: string }> => {
    const trimmedEmail = email.trim().toLowerCase();
    
    try {
      const { data: result, error: inviteError } = await supabase.rpc('invite_workspace_member', {
        p_team_id: teamId,
        p_email: trimmedEmail,
        p_role: role,
      });
      if (inviteError) {
        if (inviteError.code === 'PGRST202') {
          throw new Error('Invites need a database update first. Ask your administrator to run 04_workspace_invites.sql in Supabase.');
        }
        throw new Error(inviteError.message);
      }

      if (result === 'already_member') {
        return { success: true, emailSent: false, message: `${trimmedEmail} is already in this workspace.` };
      }

      if (user) {
        logSecurityEvent({
          actorId: user.id,
          actorEmail: user.email || 'user',
          action: 'TEAM_MEMBER_INVITED',
          category: 'access_control',
          severity: 'info',
          resourceType: 'team_member',
          resourceId: trimmedEmail,
          details: { targetEmail: trimmedEmail, assignedRole: role, teamId }
        });
      }

      if (teamId === activeTeam?.id) {
        await Promise.all([fetchTeamMembers(teamId), fetchPendingInvites(teamId)]);
      }

      if (result === 'added') {
        return {
          success: true,
          emailSent: false,
          message: `${trimmedEmail} already has an account and was added to the workspace. They'll see it next time they sign in.`,
        };
      }

      // No account yet: this emails them a link that creates it and confirms the
      // address. The saved invite is accepted when they open it.
      const publicOrigin = window.location.origin.replace('ais-dev-', 'ais-pre-');
      const { error: emailError } = await supabase.auth.signInWithOtp({
        email: trimmedEmail,
        options: {
          emailRedirectTo: `${publicOrigin}/update-password`,
          data: { displayName: trimmedEmail.split('@')[0] },
        },
      });
      if (emailError) {
        return {
          success: true,
          emailSent: false,
          message: `The invite is saved, but the email wasn't sent (${emailError.message}). Resend it later, or ask ${trimmedEmail} to sign up with this address to join.`,
        };
      }
      return {
        success: true,
        emailSent: true,
        message: `Invite emailed to ${trimmedEmail}. They'll join the workspace when they open the link.`,
      };
    } catch (err: any) {
      console.error('addTeamMember error:', err);
      throw err;
    }
  };

  const getMemberActivationLink = async (email: string): Promise<{ success: boolean; directLink?: string; emailSent?: boolean }> => {
    const trimmed = email.trim().toLowerCase();
    const publicOrigin = window.location.origin.replace('ais-dev-', 'ais-pre-');

    // The one-time link only ever goes to the member's own inbox. directLink is
    // the page where they can ask for another one, so it is safe to share.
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

    if (user) {
      logSecurityEvent({
        actorId: user.id,
        actorEmail: user.email || 'user',
        action: 'MEMBER_ROLE_UPDATED',
        category: 'access_control',
        severity: 'info',
        resourceType: 'team_member',
        resourceId: userId,
        details: { teamId, newRole }
      });
    }
  };

  const transferWorkspaceOwnership = async (teamId: string, newOwnerUserId: string, currentUserId?: string) => {
    // 1. Promote target user to owner
    await updateTeamMemberRole(teamId, newOwnerUserId, 'owner');

    // 2. If the existing owner is transferring sole ownership, adjust their role to member
    if (currentUserId && currentUserId !== newOwnerUserId) {
      await updateTeamMemberRole(teamId, currentUserId, 'member');
    }

    if (user) {
      logSecurityEvent({
        actorId: user.id,
        actorEmail: user.email || 'user',
        action: 'WORKSPACE_OWNERSHIP_TRANSFERRED',
        category: 'access_control',
        severity: 'warn',
        resourceType: 'workspace',
        resourceId: teamId,
        details: { newOwnerUserId, previousOwnerUserId: currentUserId }
      });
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
        if (user) {
          logSecurityEvent({
            actorId: user.id,
            actorEmail: user.email || 'user',
            action: 'MEMBER_REMOVED',
            category: 'access_control',
            severity: 'warn',
            resourceType: 'team_member',
            resourceId: userId,
            details: { teamId }
          });
        }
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

    if (user) {
      logSecurityEvent({
        actorId: user.id,
        actorEmail: user.email || 'user',
        action: 'MEMBER_REMOVED',
        category: 'access_control',
        severity: 'warn',
        resourceType: 'team_member',
        resourceId: userId,
        details: { teamId }
      });
    }
  };

  return (
    <WorkspaceContext.Provider value={{
      teams, activeTeam, setActiveTeam, loading, rlsError,
      createTeam, deleteTeam, updateTeam,
      teamMembers, fetchTeamMembers, pendingInvites, cancelInvite, addTeamMember, updateTeamMemberRole, transferWorkspaceOwnership, getMemberActivationLink, removeTeamMember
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
