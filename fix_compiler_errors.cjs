const fs = require('fs');

let p = fs.readFileSync('src/pages/Projects.tsx', 'utf8');
p = p.replace(/let newArchivedProjects = \[\.\.\.archivedProjects\];/g, 'let newArchivedProjects = [];');
p = p.replace(/let newArchivedReleases = \[\.\.\.archivedReleases\];/g, 'let newArchivedReleases = [];');
p = p.replace(/archivedProjects: newArchivedProjects,/g, '');
p = p.replace(/archivedReleases: newArchivedReleases/g, '');
p = p.replace(/!archivedProjects\.includes\(p\.id\)/g, '!p.isArchived');
p = p.replace(/const isArchived = archivedProjects\.includes\(project\.id\);/g, 'const isArchived = !!project.isArchived;');
p = p.replace(/archivedReleases\.includes\(release\.id\)/g, '!!release.isArchived');
p = p.replace(/const isArchived = !!release\.isArchived\.includes\(release\.id\);/g, 'const isArchived = !!release.isArchived;'); // in case of double replace

// Fix Team.tsx visibleTeams
let t = fs.readFileSync('src/pages/Team.tsx', 'utf8');
t = t.replace(/const visibleTeams = teams\.filter\(t => showArchived \? true : !archivedWorkspaces\.includes\(t\.id\)\);/g, 'const visibleTeams = teams.filter(t => showArchived ? true : !t.isArchived);');
t = t.replace(/visibleTeams\.map/g, 'teams.filter(t => showArchived ? true : !t.isArchived).map');

fs.writeFileSync('src/pages/Projects.tsx', p);
fs.writeFileSync('src/pages/Team.tsx', t);
console.log("Fixed compiler errors");
