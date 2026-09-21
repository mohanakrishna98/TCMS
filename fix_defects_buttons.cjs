const fs = require('fs');
let content = fs.readFileSync('src/pages/Defects.tsx', 'utf8');

content = content.replace(/<input [\s\S]*?onChange=\{handleFileUpload\} [\s\S]*?\/>/, '');
content = content.replace(/<button \n             onClick=\{handleExportExcel\}[\s\S]*?<\/button>/, '');
content = content.replace(/<button \n             onClick=\{\(\) => fileInputRef.current\?.click\(\)\}[\s\S]*?Upload Excel\n          <\/button>/, '');

fs.writeFileSync('src/pages/Defects.tsx', content);
