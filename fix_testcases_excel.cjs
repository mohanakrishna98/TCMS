const fs = require('fs');
let content = fs.readFileSync('src/pages/TestCases.tsx', 'utf8');

// Ensure XLSX import exists
if (!content.includes("import * as XLSX from 'xlsx';")) {
  content = content.replace("import Papa from 'papaparse';", "import Papa from 'papaparse';\nimport * as XLSX from 'xlsx';");
}

// Replace Export / Import functions
const exportImportRegex = /const handleExportCSV = \(\) => \{[\s\S]*?if \(fileInputRef\.current\) fileInputRef\.current\.value = '';\n  \};/m;

const newFunctions = `
  const handleExportCSV = () => {
    const csvData = sortedCases.map(tc => ({
      'Display ID': tc.displayId || tc.id,
      Suite: tc.suite,
      Functionality: tc.functionality || '',
      Title: tc.title,
      Description: tc.description,
      'Expected Result': tc.expectedResult,
      'Actual Result': tc.actualResult || '',
      Status: tc.status,
      Priority: tc.priority,
      'Assigned To': teamMembers.find(m => m.id === tc.assignedTo)?.displayName || tc.assignedTo || '',
      Comments: tc.comments || ''
    }));
    
    const csv = Papa.unparse(csvData);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', \`testcases_\${releaseId || 'export'}.csv\`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleExportExcel = () => {
    const excelData = sortedCases.map(tc => ({
      'Display ID': tc.displayId || tc.id,
      Suite: tc.suite,
      Functionality: tc.functionality || '',
      Title: tc.title,
      Description: tc.description,
      'Expected Result': tc.expectedResult,
      'Actual Result': tc.actualResult || '',
      Status: tc.status,
      Priority: tc.priority,
      'Assigned To': teamMembers.find(m => m.id === tc.assignedTo)?.displayName || tc.assignedTo || '',
      Comments: tc.comments || ''
    }));
    
    const worksheet = XLSX.utils.json_to_sheet(excelData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'TestCases');
    XLSX.writeFile(workbook, \`testcases_\${releaseId || 'export'}.xlsx\`);
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !releaseId) return;
    
    const processData = async (data: any[]) => {
      try {
        for (const row of data) {
          if (!row.Title || !row.Suite) continue; 
          
          let assigneeId = undefined;
          const assignedTo = row.AssignedTo || row['Assigned To'];
          if (assignedTo) {
             const member = teamMembers.find((m: any) => m.email === assignedTo || m.displayName === assignedTo);
             if (member) assigneeId = member.id;
          }

          const statusVal = row.Status;
          const priorityVal = row.Priority;
          
          const newCase = {
            releaseId: releaseId,
            suite: row.Suite,
            functionality: row.Functionality || '',
            title: row.Title,
            description: row.Description || '',
            expectedResult: row.ExpectedResult || row['Expected Result'] || '',
            actualResult: row.ActualResult || row['Actual Result'] || '',
            priority: (['Low', 'Medium', 'High'].includes(priorityVal) ? priorityVal : 'Medium') as any,
            status: (['Untested', 'In Progress', 'Passed', 'Failed', 'Blocked'].includes(statusVal) ? statusVal : 'Untested') as any,
            assignedTo: assigneeId,
            comments: row.Comments || ''
          };
          await addTestCase(newCase);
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
content = content.replace(/Import CSV/, 'Import');

const exportCSVBtn = /<button onClick=\{handleExportCSV\} className="px-3 py-2 border border-slate-200 rounded-md text-slate-600 hover:bg-slate-50 transition-colors flex items-center text-sm font-medium">\s*<Download size=\{16\} className="mr-1\.5" \/> Export CSV\s*<\/button>/;
const exportBtns = `
              <button onClick={handleExportCSV} className="px-3 py-2 border border-slate-200 rounded-md text-slate-600 hover:bg-slate-50 transition-colors flex items-center text-sm font-medium" title="Export as CSV">
                <Download size={16} className="mr-1.5" /> CSV
              </button>
              <button onClick={handleExportExcel} className="px-3 py-2 border border-slate-200 rounded-md text-slate-600 hover:bg-slate-50 transition-colors flex items-center text-sm font-medium" title="Export as Excel">
                <Download size={16} className="mr-1.5" /> Excel
              </button>
`;
content = content.replace(exportCSVBtn, exportBtns.trim());

fs.writeFileSync('src/pages/TestCases.tsx', content);
