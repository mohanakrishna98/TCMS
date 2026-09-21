const fs = require('fs');

// 1. Fix WorkspaceContext.tsx
let wsContent = fs.readFileSync('src/context/WorkspaceContext.tsx', 'utf8');

const newDeleteTeam = `  const deleteTeam = async (id: string) => {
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
  };`;

wsContent = wsContent.replace(/  const deleteTeam = async \(id: string\) => \{[\s\S]*?catch \(err: any\) \{\n      console\.error\("Delete team exception:", err\);\n      throw err; \/\/ bubble up so UI catches it\n    \}\n  \};/, newDeleteTeam);
fs.writeFileSync('src/context/WorkspaceContext.tsx', wsContent);


// 2. Fix QAContext.tsx
let qaContent = fs.readFileSync('src/context/QAContext.tsx', 'utf8');

const newDeleteProject = `  const deleteProject = async (id: string) => {
    try {
      // Call the backend RPC to handle the secure cascading deletion
      const { error: rpcError } = await supabase.rpc('delete_project_force', { project_id_to_delete: id });
      
      if (rpcError) {
        console.error("Project deletion failed at database level:", rpcError);
        if (rpcError.message.includes('Could not find') || rpcError.code === 'PGRST202') {
          throw new Error("System Error: The backend database function 'delete_project_force' is missing. Please contact your administrator to run the required SQL setup scripts.");
        }
        throw new Error(rpcError.message || "Failed to delete project due to database permissions.");
      }
      
      // Update local state ONLY if the database deletion succeeded
      setProjects(prev => prev.filter(p => p.id !== id));
      setReleases(prev => prev.filter(r => r.projectId !== id));
    } catch (err: any) {
      console.error("Delete project exception:", err);
      throw err;
    }
  };`;

qaContent = qaContent.replace(/  const deleteProject = async \(id: string\) => \{[\s\S]*?catch \(err: any\) \{\n      console\.error\("Delete project exception:", err\);\n      throw err;\n    \}\n  \};/, newDeleteProject);


const newDeleteRelease = `  const deleteRelease = async (id: string) => {
    try {
      // Call the backend RPC to handle the secure cascading deletion
      const { error: rpcError } = await supabase.rpc('delete_release_force', { release_id_to_delete: id });
      
      if (rpcError) {
        console.error("Release deletion failed at database level:", rpcError);
        if (rpcError.message.includes('Could not find') || rpcError.code === 'PGRST202') {
          throw new Error("System Error: The backend database function 'delete_release_force' is missing. Please contact your administrator to run the required SQL setup scripts.");
        }
        throw new Error(rpcError.message || "Failed to delete release due to database permissions.");
      }
      
      // Update local state ONLY if the database deletion succeeded
      setReleases(prev => prev.filter(r => r.id !== id));
    } catch (err: any) {
      console.error("Delete release exception:", err);
      throw err;
    }
  };`;

qaContent = qaContent.replace(/  const deleteRelease = async \(id: string\) => \{[\s\S]*?catch \(err: any\) \{\n      console\.error\("Delete release exception:", err\);\n      throw err;\n    \}\n  \};/, newDeleteRelease);

fs.writeFileSync('src/context/QAContext.tsx', qaContent);
console.log("Contexts updated");
