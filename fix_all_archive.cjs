const fs = require('fs');

// Layout.tsx
let layout = fs.readFileSync('src/components/Layout.tsx', 'utf8');
layout = layout.replace(/const archivedProjects = settings\?\.archivedProjects \|\| \[\];/, '');
layout = layout.replace(/teamProjects = teamProjects\.filter\(p => !archivedProjects\.includes\(p\.id\)\);/, 'teamProjects = teamProjects.filter(p => !p.isArchived);');
layout = layout.replace(/const projectReleases = releases\.filter\(r => r\.projectId === project\.id\);/, 'const projectReleases = releases.filter(r => r.projectId === project.id && !r.isArchived);');
fs.writeFileSync('src/components/Layout.tsx', layout);

// Projects.tsx
let projects = fs.readFileSync('src/pages/Projects.tsx', 'utf8');
projects = projects.replace(/const archivedProjects = settings\.archivedProjects \|\| \[\];/, '');
projects = projects.replace(/const archivedReleases = settings\.archivedReleases \|\| \[\];/, '');
projects = projects.replace(/const teamProjects = teamProjectsRaw\.filter\(p => showArchived \? true : !archivedProjects\.includes\(p\.id\)\);/, 'const teamProjects = teamProjectsRaw.filter(p => showArchived ? true : !p.isArchived);');
fs.writeFileSync('src/pages/Projects.tsx', projects);

// Team.tsx
let team = fs.readFileSync('src/pages/Team.tsx', 'utf8');
team = team.replace(/const archivedProjects = settings\.archivedProjects \|\| \[\];/g, '');
team = team.replace(/const archivedReleases = settings\.archivedReleases \|\| \[\];/g, '');
team = team.replace(/const handleToggleArchiveWorkspace = async \(id: string, isArchived: boolean, e: React\.MouseEvent\) => \{[\s\S]*?catch \(error: any\) \{\n      alert\("Failed to archive workspace: " \+ error\.message\);\n    \}\n  \};/, 
  `const handleToggleArchiveWorkspace = async (id: string, isArchived: boolean, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await updateTeam(id, { isArchived: !isArchived });
    } catch (error: any) {
      alert("Failed to archive workspace: " + error.message);
    }
  };`
);
fs.writeFileSync('src/pages/Team.tsx', team);

console.log("Fixed all archive references to use model flags");
