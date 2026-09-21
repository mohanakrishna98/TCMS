const fs = require('fs');
let content = fs.readFileSync('src/pages/Defects.tsx', 'utf8');

// Strip out the old handleExportExcel
content = content.replace(/  const handleExportExcel = \(\) => \{[\s\S]*?XLSX\.writeFile\([\s\S]*?\};\n/, '');
// Strip out handleFileUpload
content = content.replace(/  const handleFileUpload = \(e: React.ChangeEvent<HTMLInputElement>\) => \{[\s\S]*?reader\.readAsArrayBuffer\(file\);\n  \};\n/, '');

// Clean up any remaining references
content = content.replace(/<input type="file" ref=\{fileInputRef\} onChange=\{handleFileUpload\} accept="\.xlsx, \.xls, \.csv" className="hidden" \/>\s*<button onClick=\{handleExportExcel\}[\s\S]*?<\/button>\s*<button onClick=\{[\s\S]*?<\/button>/, '');

fs.writeFileSync('src/pages/Defects.tsx', content);
