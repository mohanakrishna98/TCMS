const fs = require('fs');
let content = fs.readFileSync('src/pages/TestCases.tsx', 'utf8');

let lines = content.split('\n');
let newLines = [];
let skip = false;

for (let i = 0; i < lines.length; i++) {
  if (lines[i].includes('const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {')) {
    skip = true;
  }
  if (skip && lines[i].includes('reader.readAsBinaryString(file);')) {
    skip = false;
    i++; // skip '  };'
    continue;
  }
  if (lines[i].includes('const handleExportExcel = () => {')) {
    skip = true;
  }
  if (skip && lines[i].includes('XLSX.writeFile(workbook, `TestCases_${releaseId || \'All\'}.xlsx`);')) {
    skip = false;
    i++; // skip '  };'
    continue;
  }
  
  if (!skip) {
    newLines.push(lines[i]);
  }
}

fs.writeFileSync('src/pages/TestCases.tsx', newLines.join('\n'));
