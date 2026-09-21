const fs = require('fs');
let content = fs.readFileSync('src/types.ts', 'utf8');

// Team already has it, added previously

// Project
content = content.replace(
  /export interface Project \{[\s\S]*?\}/,
  `export interface Project {
  id: string;
  name: string;
  teamId?: string;
  isArchived?: boolean;
}`
);

// Release
content = content.replace(
  /export interface Release \{[\s\S]*?\}/,
  `export interface Release {
  id: string;
  projectId: string;
  name: string;
  status: 'Planning' | 'Active' | 'Completed';
  testPlan?: string;
  isArchived?: boolean;
}`
);

fs.writeFileSync('src/types.ts', content);
console.log("Updated types");
