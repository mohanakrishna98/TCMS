const fs = require('fs');

function replaceAll(str, map) {
  let res = str;
  for (const [key, val] of Object.entries(map)) {
    res = res.split(key).join(val);
  }
  return res;
}

// 1. Update Layout.tsx (Sidebar)
let layout = fs.readFileSync('src/components/Layout.tsx', 'utf8');
layout = replaceAll(layout, {
  'text-sm': 'text-base', // Bumps all sidebar links and buttons to text-base
  'size={18}': 'size={20}', // Bumps standard sidebar icons up slightly
  'size={16}': 'size={18}', // Bumps smaller icons
  'text-xs': 'text-sm',     // Bumps any extra small text
  'text-lg': 'text-xl'      // Bumps larger text
});
fs.writeFileSync('src/components/Layout.tsx', layout);

// 2. Update Projects.tsx
let projects = fs.readFileSync('src/pages/Projects.tsx', 'utf8');
projects = replaceAll(projects, {
  'text-sm': 'text-base',
  'text-2xl': 'text-3xl',
  'text-xs': 'text-sm'
});
fs.writeFileSync('src/pages/Projects.tsx', projects);

console.log("Typography updated");
