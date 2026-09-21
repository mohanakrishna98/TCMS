const fs = require('fs');

let content = fs.readFileSync('src/pages/Team.tsx', 'utf8');

content = content.replace(
  /const \{ projects, releases \} = useQA\(\);/,
  `const { projects, releases, updateProject, updateRelease } = useQA();`
);

const newArchiveFunc = `  const handleToggleArchiveWorkspace = async (id: string, isArchived: boolean, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await updateTeam(id, { isArchived: !isArchived });
      
      const relatedProjects = projects.filter(p => p.teamId === id);
      const relatedProjectIds = relatedProjects.map(p => p.id);
      const relatedReleases = releases.filter(r => relatedProjectIds.includes(r.projectId));

      // Cascade archive status to projects
      for (const p of relatedProjects) {
        if (!!p.isArchived === isArchived) {
          await updateProject(p.id, { isArchived: !isArchived });
        }
      }

      // Cascade archive status to releases
      for (const r of relatedReleases) {
        if (!!r.isArchived === isArchived) {
          await updateRelease(r.id, { isArchived: !isArchived });
        }
      }
    } catch (error: any) {
      alert("Failed to archive workspace: " + error.message);
    }
  };`;

content = content.replace(
  /const handleToggleArchiveWorkspace = async \(id: string, isArchived: boolean, e: React\.MouseEvent\) => \{[\s\S]*?catch \(error: any\) \{\n      alert\("Failed to archive workspace: " \+ error\.message\);\n    \}\n  \};/,
  newArchiveFunc
);

fs.writeFileSync('src/pages/Team.tsx', content);
console.log("Team.tsx updated");
