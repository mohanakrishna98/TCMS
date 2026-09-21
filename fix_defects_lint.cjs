const fs = require('fs');
let content = fs.readFileSync('src/pages/Defects.tsx', 'utf8');

// Strip out any remaining XLSX logic
content = content.replace(/    const worksheet = XLSX\.utils\.json_to_sheet\(data\);\n    const workbook = XLSX\.utils\.book_new\(\);\n    XLSX\.utils\.book_append_sheet\(workbook, worksheet, 'Defects'\);\n/g, '');

// Also looks like the button might still exist? Wait, line 325 says handleExportExcel is missing
content = content.replace(/          <button \n             onClick=\{handleExportExcel\}[\s\S]*?<\/button>\n/g, '');

fs.writeFileSync('src/pages/Defects.tsx', content);
