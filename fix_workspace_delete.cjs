const fs = require('fs');
let content = fs.readFileSync('src/context/WorkspaceContext.tsx', 'utf8');

const newDelete = `  const deleteTeam = async (id: string) => {
    try {
      // Try the RPC first (if they ran the SQL setup, this works and handles everything perfectly)
      const { error: rpcError } = await supabase.rpc('delete_workspace_force', { workspace_id: id });
      
      if (rpcError) {
        console.warn("RPC delete_workspace_force failed. Falling back to RLS-based deletion.", rpcError);
        
        // 1. Manually delete all nested resources first
        const { data: projects } = await supabase.from('projects').select('id').eq('teamId', id);
        if (projects && projects.length > 0) {
          const projectIds = projects.map(p => p.id);
          const { data: releases } = await supabase.from('releases').select('id').in('projectId', projectIds);
          
          if (releases && releases.length > 0) {
            const releaseIds = releases.map(r => r.id);
            await supabase.from('testCases').delete().in('releaseId', releaseIds);
            await supabase.from('defects').delete().in('releaseId', releaseIds);
            await supabase.from('releases').delete().in('projectId', projectIds);
          }
          await supabase.from('projects').delete().eq('teamId', id);
        }

        // Fallback: Try to delete team members manually. 
        const { data: { user } } = await supabase.auth.getUser();
        if (user) {
          // Delete other members
          await supabase.from('team_members').delete().eq('teamId', id).neq('userId', user.id);
          
          // Try to delete the team itself.
          const { error: teamDeleteError } = await supabase.from('teams').delete().eq('id', id);
          
          // Finally remove ourselves, which acts as a soft-delete (removes it from our view)
          const { error: selfDeleteError } = await supabase.from('team_members').delete().eq('teamId', id).eq('userId', user.id);
          
          if (teamDeleteError && selfDeleteError) {
             throw new Error("You do not have permission to delete this workspace or its members. (RPC missing or RLS blocked). " + teamDeleteError.message);
          }
        }
      }
      
      // Update local state
      setTeams(prev => {
        const next = prev.filter(t => t.id !== id);
        if (activeTeam?.id === id) {
          setTimeout(() => setActiveTeam(next.length > 0 ? next[0] : null), 0);
        }
        return next;
      });
      
    } catch (err: any) {
      console.error("Delete team exception:", err);
      throw err; // bubble up so UI catches it
    }
  };`;

content = content.replace(/const deleteTeam = async \(id: string\) => \{[\s\S]*?catch \(err: any\) \{\n      console\.error\("Delete team exception:", err\);\n      alert\("Failed to delete workspace: " \+ err\.message\);\n    \}\n  \};/, newDelete);

fs.writeFileSync('src/context/WorkspaceContext.tsx', content);
console.log("WorkspaceContext updated");
