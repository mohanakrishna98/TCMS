const fs = require('fs');
let content = fs.readFileSync('src/pages/Team.tsx', 'utf8');

content = content.replace(/const archivedWorkspaces = settings\.archivedWorkspaces \|\| \[\];/g, '');

fs.writeFileSync('src/pages/Team.tsx', content);
console.log("Fixed team");
