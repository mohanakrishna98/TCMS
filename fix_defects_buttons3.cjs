const fs = require('fs');
let content = fs.readFileSync('src/pages/Defects.tsx', 'utf8');

content = content.replace(/<button \s*onClick=\{\(\) => fileInputRef\.current\?\.click\(\)\}\s*className="bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 px-4 py-2 rounded-md font-medium transition-colors flex items-center text-sm"\s*>\s*<Upload size=\{18\} className="mr-2" \/>\s*Upload Excel\s*<\/button>/g, '');

fs.writeFileSync('src/pages/Defects.tsx', content);
