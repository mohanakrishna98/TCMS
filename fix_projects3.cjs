const fs = require('fs');

let p = fs.readFileSync('src/pages/Projects.tsx', 'utf8');

p = p.replace(/let newArchived = \[\.\.\.archivedReleases\];/g, '');
p = p.replace(/if \(isArchived\) \{\n      newArchived = newArchived\.filter\(aId => aId !== id\);\n    \} else \{\n      newArchived\.push\(id\);\n    \}/g, '');
p = p.replace(/await updateSettings\(\{ archivedReleases: newArchived \}\);/g, '');
p = p.replace(/const projectReleases = projectReleasesRaw\.filter\(r => showArchived \? true : !archivedReleases\.includes\(r\.id\)\);/g, 'const projectReleases = projectReleasesRaw.filter(r => showArchived ? true : !r.isArchived);');

fs.writeFileSync('src/pages/Projects.tsx', p);
console.log("Fixed Projects.tsx archivedReleases");
