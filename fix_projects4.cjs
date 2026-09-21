const fs = require('fs');
let content = fs.readFileSync('src/pages/Projects.tsx', 'utf8');

content = content.replace(
  /const handleToggleArchiveProject = async \(id: string, isArchived: boolean\) => \{[\s\S]*?\};/,
  `const handleToggleArchiveProject = async (id: string, isArchived: boolean) => {
    try {
      await updateProject(id, { isArchived: !isArchived });
    } catch (err: any) {
      alert("Failed to archive project: " + err.message);
    }
  };`
);

content = content.replace(
  /const handleToggleArchiveRelease = async \(id: string, isArchived: boolean\) => \{[\s\S]*?\n  \};/,
  `const handleToggleArchiveRelease = async (id: string, isArchived: boolean) => {
    try {
      await updateRelease(id, { isArchived: !isArchived });
    } catch (err: any) {
      alert("Failed to archive release: " + err.message);
    }
  };`
);

fs.writeFileSync('src/pages/Projects.tsx', content);
console.log("Fixed handleToggleArchive functions");
