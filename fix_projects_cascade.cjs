const fs = require('fs');

let content = fs.readFileSync('src/pages/Projects.tsx', 'utf8');

const newArchiveProjFunc = `const handleToggleArchiveProject = async (id: string, isArchived: boolean) => {
    try {
      await updateProject(id, { isArchived: !isArchived });
      
      const relatedReleases = releases.filter(r => r.projectId === id);
      for (const r of relatedReleases) {
        if (!!r.isArchived === isArchived) {
          await updateRelease(r.id, { isArchived: !isArchived });
        }
      }
    } catch (err: any) {
      alert("Failed to archive project: " + err.message);
    }
  };`;

content = content.replace(
  /const handleToggleArchiveProject = async \(id: string, isArchived: boolean\) => \{[\s\S]*?catch \(err: any\) \{\n      alert\("Failed to archive project: " \+ err\.message\);\n    \}\n  \};/,
  newArchiveProjFunc
);

fs.writeFileSync('src/pages/Projects.tsx', content);
console.log("Projects.tsx updated");
