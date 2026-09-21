const fs = require('fs');
let content = fs.readFileSync('src/components/Layout.tsx', 'utf8');

// Replace archivedWorkspaces reading from settings
content = content.replace(
  /const archivedWorkspaces = settings\?\.archivedWorkspaces \|\| \[\];/,
  ``
);

// Replace isWorkspaceArchived logic
content = content.replace(
  /const isWorkspaceArchived = team\.id !== 'unassigned' && archivedWorkspaces\.includes\(team\.id\);/,
  `const isWorkspaceArchived = team.id !== 'unassigned' && team.isArchived;`
);

fs.writeFileSync('src/components/Layout.tsx', content);
console.log("Fixed Layout.tsx");
