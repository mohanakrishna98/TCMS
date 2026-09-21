const fs = require('fs');
let content = fs.readFileSync('src/pages/Defects.tsx', 'utf8');

content = content.replace(/<button[^>]*>\s*<Download size=\{18\} className="mr-2" \/>\s*Export Excel\s*<\/button>/g, '');
content = content.replace(/Export Excel\s*<\/button>/g, '');
content = content.replace(/<button[^>]*>\s*<Upload size=\{18\} className="mr-2" \/>\s*Upload Excel\s*<\/button>/g, '');

fs.writeFileSync('src/pages/Defects.tsx', content);
