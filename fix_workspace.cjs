const fs = require('fs');
let content = fs.readFileSync('src/context/WorkspaceContext.tsx', 'utf8');

content = content.replace(
  /updateTeam: \(id: string, name: string\) => Promise<void>;/,
  `updateTeam: (id: string, updates: Partial<Team>) => Promise<void>;`
);

content = content.replace(
  /const updateTeam = async \(id: string, name: string\) => \{/,
  `const updateTeam = async (id: string, updates: Partial<Team>) => {`
);

content = content.replace(
  /const \{ error \} = await supabase\.from\('teams'\)\.update\(\{ name \}\)\.eq\('id', id\);/,
  `const { error } = await supabase.from('teams').update(updates).eq('id', id);`
);

content = content.replace(
  /setTeams\(prev => prev\.map\(t => t\.id === id \? \{ \.\.\.t, name \} : t\)\);/,
  `setTeams(prev => prev.map(t => t.id === id ? { ...t, ...updates } : t));`
);

content = content.replace(
  /if \(activeTeam\?\.id === id\) \{\s*setActiveTeam\(\{ \.\.\.activeTeam, name \}\);\s*\}/,
  `if (activeTeam?.id === id) {\n      setActiveTeam({ ...activeTeam, ...updates });\n    }`
);

fs.writeFileSync('src/context/WorkspaceContext.tsx', content);
console.log("Fixed WorkspaceContext.tsx");
