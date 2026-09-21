const fs = require('fs');
let content = fs.readFileSync('src/pages/Team.tsx', 'utf8');

// Replace handleToggleArchiveWorkspace implementation
const oldFunc = `  const handleToggleArchiveWorkspace = async (id: string, isArchived: boolean, e: React.MouseEvent) => {
    e.stopPropagation();
    let newArchivedWorkspaces = [...archivedWorkspaces];
    let newArchivedProjects = [...(settings.archivedProjects || [])];
    let newArchivedReleases = [...(settings.archivedReleases || [])];

    // Find related projects
    const relatedProjects = projects.filter(p => p.teamId === id);
    const relatedProjectIds = relatedProjects.map(p => p.id);

    // Find related releases
    const relatedReleases = releases.filter(r => relatedProjectIds.includes(r.projectId));
    const relatedReleaseIds = relatedReleases.map(r => r.id);

    if (isArchived) {
      newArchivedWorkspaces = newArchivedWorkspaces.filter(wId => wId !== id);
      newArchivedProjects = newArchivedProjects.filter(pId => !relatedProjectIds.includes(pId));
      newArchivedReleases = newArchivedReleases.filter(rId => !relatedReleaseIds.includes(rId));
    } else {
      if (!newArchivedWorkspaces.includes(id)) newArchivedWorkspaces.push(id);
      relatedProjectIds.forEach(pId => {
        if (!newArchivedProjects.includes(pId)) newArchivedProjects.push(pId);
      });
      relatedReleaseIds.forEach(rId => {
        if (!newArchivedReleases.includes(rId)) newArchivedReleases.push(rId);
      });
    }

    try {
      const { error } = await supabase.from('settings').upsert({ type: 'global', data: newSettings }, { onConflict: 'type' });
      if (error) {
         console.error("Supabase error updating settings:", error);
         alert("Failed to update settings in database: " + error.message + "\\n\\nPlease make sure the 'settings' table exists and has RLS policies allowing updates.");
      }
    } catch (err) {
      console.error("Failed to update settings:", err);
    }
  };`;

// Wait, let's just use regex to replace it
content = content.replace(
  /const handleToggleArchiveWorkspace = async \(id: string, isArchived: boolean, e: React\.MouseEvent\) => \{[\s\S]*?(?=return \(\n    <div)/,
  `const handleToggleArchiveWorkspace = async (id: string, isArchived: boolean, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await updateTeam(id, { isArchived: !isArchived });
    } catch (error: any) {
      alert("Failed to archive workspace: " + error.message);
    }
  };

  `
);

// Also update the render logic for the workspace list to use team.isArchived
content = content.replace(
  /archivedWorkspaces\.includes\(team\.id\)/g,
  `team.isArchived`
);

fs.writeFileSync('src/pages/Team.tsx', content);
console.log("Updated Team.tsx");
