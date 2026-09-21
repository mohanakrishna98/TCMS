const fs = require('fs');
const lines = fs.readFileSync('src/pages/Defects.tsx', 'utf8').split('\n');
let newLines = [];
let skip = false;
for (let i = 0; i < lines.length; i++) {
  if (lines[i].includes('const parsePriority = (val: any, fallback: any): any => {')) {
    skip = true;
  }
  if (skip && lines[i].includes('reader.readAsBinaryString(file);')) {
    skip = false;
    i++; // skip the '  };' line too
    continue;
  }
  if (!skip) {
    newLines.push(lines[i]);
  }
}
fs.writeFileSync('src/pages/Defects.tsx', newLines.join('\n'));
