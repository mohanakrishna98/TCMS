const fs = require('fs');
let content = fs.readFileSync('src/pages/Defects.tsx', 'utf8');

let startIndex = content.indexOf('  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {');
if (startIndex !== -1) {
  let endIndex = content.indexOf('  };', startIndex + 50); // find the end of this block
  if (endIndex !== -1) {
     content = content.substring(0, startIndex) + content.substring(endIndex + 5);
  }
}
fs.writeFileSync('src/pages/Defects.tsx', content);
