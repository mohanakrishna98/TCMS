const fs = require('fs');
let content = fs.readFileSync('src/components/Layout.tsx', 'utf8');

content = content.replace(
  /if \(teamProjects\.length === 0\) return null;/g,
  `if (teamProjects.length === 0 && team.id === 'unassigned') return null;`
);

fs.writeFileSync('src/components/Layout.tsx', content);
console.log("Fixed zero projects visibility");
