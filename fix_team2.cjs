const fs = require('fs');
let content = fs.readFileSync('src/pages/Team.tsx', 'utf8');

content = content.replace(
  /archivedWorkspaces\.includes\(t\.id\)/g,
  `t.isArchived`
);

content = content.replace(
  /archivedWorkspaces\.includes\(team\.id\)/g,
  `team.isArchived`
);

fs.writeFileSync('src/pages/Team.tsx', content);
console.log("Fixed Team.tsx archived references");
