const fs = require('fs');
let content = fs.readFileSync('src/pages/Projects.tsx', 'utf8');

// Replace handleArchiveProject
content = content.replace(
  /const handleArchiveProject = async \(id: string, isArchived: boolean, e: React\.MouseEvent\) => \{[\s\S]*?\n  \};/,
  `const handleArchiveProject = async (id: string, isArchived: boolean, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
       await updateProject(id, { isArchived: !isArchived });
    } catch (err: any) {
       alert("Failed to archive project: " + err.message);
    }
  };`
);

// Replace handleArchiveRelease
content = content.replace(
  /const handleArchiveRelease = async \(id: string, isArchived: boolean, e: React\.MouseEvent\) => \{[\s\S]*?\n  \};/,
  `const handleArchiveRelease = async (id: string, isArchived: boolean, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
       await updateRelease(id, { isArchived: !isArchived });
    } catch (err: any) {
       alert("Failed to archive release: " + err.message);
    }
  };`
);

content = content.replace(/const isArchived = archivedProjects\.includes\(project\.id\);/g, 'const isArchived = !!project.isArchived;');
content = content.replace(/const isArchived = archivedReleases\.includes\(release\.id\);/g, 'const isArchived = !!release.isArchived;');

fs.writeFileSync('src/pages/Projects.tsx', content);
console.log("Fixed handleArchive functions");
