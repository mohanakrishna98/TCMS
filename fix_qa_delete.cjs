const fs = require('fs');

let content = fs.readFileSync('src/context/QAContext.tsx', 'utf8');

const newDeleteProject = `  const deleteProject = async (id: string) => {
    try {
      // 1. Try RPC first for safe, atomic, cascading deletion
      const { error: rpcError } = await supabase.rpc('delete_project_force', { project_id_to_delete: id });
      
      if (rpcError) {
        console.warn("RPC delete_project_force failed. Falling back to RLS-based manual deletion.", rpcError);
        // Cascade delete releases and their associated items first
        const { data: releases } = await supabase.from('releases').select('id').eq('projectId', id);
        if (releases && releases.length > 0) {
          const releaseIds = releases.map(r => r.id);
          await supabase.from('testCases').delete().in('releaseId', releaseIds);
          await supabase.from('defects').delete().in('releaseId', releaseIds);
          await supabase.from('releases').delete().eq('projectId', id);
        }
        
        const { error, count } = await supabase.from('projects').delete().eq('id', id);
        if (error) throw error;
      }
      
      setProjects(prev => prev.filter(p => p.id !== id));
      // Also clean up local releases
      setReleases(prev => prev.filter(r => r.projectId !== id));
    } catch (err: any) {
      console.error("Delete project exception:", err);
      throw err;
    }
  };`;

content = content.replace(/  const deleteProject = async \(id: string\) => \{[\s\S]*?catch \(err: any\) \{\n      console\.error\("Delete project exception:", err\);\n      alert\("Failed to delete project: " \+ err\.message\);\n    \}\n  \};/, newDeleteProject);


const newDeleteRelease = `  const deleteRelease = async (id: string) => {
    try {
      // 1. Try RPC first for safe, atomic, cascading deletion
      const { error: rpcError } = await supabase.rpc('delete_release_force', { release_id_to_delete: id });
      
      if (rpcError) {
        console.warn("RPC delete_release_force failed. Falling back to RLS-based manual deletion.", rpcError);
        // Cascade delete test cases and defects
        await supabase.from('testCases').delete().eq('releaseId', id);
        await supabase.from('defects').delete().eq('releaseId', id);
        
        const { error } = await supabase.from('releases').delete().eq('id', id);
        if (error) throw error;
      }
      
      setReleases(prev => prev.filter(r => r.id !== id));
    } catch (err: any) {
      console.error("Delete release exception:", err);
      throw err;
    }
  };`;

content = content.replace(/  const deleteRelease = async \(id: string\) => \{[\s\S]*?catch \(err: any\) \{\n      console\.error\("Delete release exception:", err\);\n      alert\("Failed to delete release: " \+ err\.message\);\n    \}\n  \};/, newDeleteRelease);

fs.writeFileSync('src/context/QAContext.tsx', content);
console.log("QAContext updated");
