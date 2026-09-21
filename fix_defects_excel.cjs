const fs = require('fs');
let content = fs.readFileSync('src/pages/Defects.tsx', 'utf8');

// Ensure XLSX import exists
if (!content.includes("import * as XLSX from 'xlsx';")) {
  content = content.replace("import Papa from 'papaparse';", "import Papa from 'papaparse';\nimport * as XLSX from 'xlsx';");
}

// Replace Export / Import functions
const exportImportRegex = /const handleExportCSV = \(\) => \{[\s\S]*?if \(fileInputRef\.current\) fileInputRef\.current\.value = '';\n  \};/m;

const newFunctions = `
  const handleExportCSV = () => {
    const csvData = sortedDefects.map(d => ({
      'Display ID': d.displayId || d.id,
      Title: d.title,
      Functionality: d.functionality || '',
      Description: d.description,
      Status: d.status,
      Severity: d.severity,
      Priority: d.priority || '',
      'Assigned To': teamMembers.find(m => m.id === d.assignedTo)?.displayName || d.assignedTo || '',
      'Test Case ID': d.testCaseId || ''
    }));
    
    const csv = Papa.unparse(csvData);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', \`defects_\${releaseId || 'export'}.csv\`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleExportExcel = () => {
    const excelData = sortedDefects.map(d => ({
      'Display ID': d.displayId || d.id,
      Title: d.title,
      Functionality: d.functionality || '',
      Description: d.description,
      Status: d.status,
      Severity: d.severity,
      Priority: d.priority || '',
      'Assigned To': teamMembers.find(m => m.id === d.assignedTo)?.displayName || d.assignedTo || '',
      'Test Case ID': d.testCaseId || ''
    }));
    
    const worksheet = XLSX.utils.json_to_sheet(excelData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Defects');
    XLSX.writeFile(workbook, \`defects_\${releaseId || 'export'}.xlsx\`);
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !releaseId) return;
    
    const processData = async (data: any[]) => {
      try {
        for (const row of data) {
          if (!row.Title) continue;
          
          let assigneeId = undefined;
          const assignedTo = row.AssignedTo || row['Assigned To'];
          if (assignedTo) {
             const member = teamMembers.find((m: any) => m.email === assignedTo || m.displayName === assignedTo);
             if (member) assigneeId = member.id;
          }

          const statusVal = row.Status;
          const severityVal = row.Severity;
          const priorityVal = row.Priority;

          const newDefect = {
            releaseId: releaseId,
            title: row.Title,
            functionality: row.Functionality || '',
            description: row.Description || '',
            status: (['Open', 'In Progress', 'Ready for Test', 'Resolved', 'Closed', 'Deferred/Backlogged'].includes(statusVal) ? statusVal : 'Open') as any,
            severity: (['Low', 'Medium', 'High', 'Critical'].includes(severityVal) ? severityVal : 'Medium') as any,
            priority: (['Low', 'Medium', 'High'].includes(priorityVal) ? priorityVal : 'Medium') as any,
            assignedTo: assigneeId,
            testCaseId: row.TestCaseID || row['Test Case ID'] || undefined
          };
          await addDefect(newDefect);
        }
        alert('Import Completed!');
      } catch (err: any) {
        alert('Error during import: ' + err.message);
      }
    };

    if (file.name.endsWith('.csv')) {
      Papa.parse(file, {
        header: true,
        skipEmptyLines: true,
        complete: (results) => processData(results.data),
        error: (error: any) => alert('CSV Parse Error: ' + error.message)
      });
    } else {
      const reader = new FileReader();
      reader.onload = (evt) => {
        const bstr = evt.target?.result;
        if (!bstr) return;
        try {
          const workbook = XLSX.read(bstr, { type: 'binary' });
          const firstSheetName = workbook.SheetNames[0];
          const worksheet = workbook.Sheets[firstSheetName];
          const json = XLSX.utils.sheet_to_json(worksheet, { defval: "" });
          processData(json);
        } catch (err) {
          alert('Excel Parse Error');
        }
      };
      reader.readAsBinaryString(file);
    }
    
    if (fileInputRef.current) fileInputRef.current.value = '';
  };
`;

content = content.replace(exportImportRegex, newFunctions.trim());

// Update UI buttons
content = content.replace(/accept="\.csv"/, 'accept=".csv,.xlsx,.xls"');
content = content.replace(/onChange=\{handleImportCSV\}/, 'onChange={handleImportFile}');

const exportCSVBtn = /<button onClick=\{handleExportCSV\} className="px-3 py-2 border border-slate-200 rounded-md text-slate-600 hover:bg-slate-50 transition-colors flex items-center text-sm font-medium">\s*<Download size=\{16\} className="mr-1\.5" \/> Export\s*<\/button>/;
const exportBtns = `
              <button onClick={handleExportCSV} className="px-3 py-2 border border-slate-200 rounded-md text-slate-600 hover:bg-slate-50 transition-colors flex items-center text-sm font-medium" title="Export as CSV">
                <Download size={16} className="mr-1.5" /> CSV
              </button>
              <button onClick={handleExportExcel} className="px-3 py-2 border border-slate-200 rounded-md text-slate-600 hover:bg-slate-50 transition-colors flex items-center text-sm font-medium" title="Export as Excel">
                <Download size={16} className="mr-1.5" /> Excel
              </button>
`;
content = content.replace(exportCSVBtn, exportBtns.trim());

fs.writeFileSync('src/pages/Defects.tsx', content);
