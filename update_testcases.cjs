const fs = require('fs');

let content = fs.readFileSync('src/pages/TestCases.tsx', 'utf8');

// 1. Add PapaParse import
content = content.replace(
  "import { useAuth } from '../context/AuthContext';",
  "import { useAuth } from '../context/AuthContext';\nimport Papa from 'papaparse';"
);

// 2. Add lucide-react icons for import/export and advanced filters
content = content.replace(
  "Trash2, X, Plus, Filter, MessageSquare, ListTodo",
  "Trash2, X, Plus, Filter, MessageSquare, ListTodo, Download, Upload"
);

// 3. Add states
const stateTarget = "  const [search, setSearch] = useState('');";
const stateReplacement = `  const [search, setSearch] = useState('');
  const [filterFunctionality, setFilterFunctionality] = useState('');
  const [filterAssignedTo, setFilterAssignedTo] = useState('');
  const [filterStatus, setFilterStatus] = useState('');`;
content = content.replace(stateTarget, stateReplacement);

// 4. Update filtering logic
const filterTarget = `  const filteredCases = activeCases.filter(tc => {
    const assignedTo = tc.assignedTo || '';
    return (
      tc.title.toLowerCase().includes(search.toLowerCase()) || 
      (tc.displayId || tc.id).toLowerCase().includes(search.toLowerCase()) ||
      tc.suite.toLowerCase().includes(search.toLowerCase()) ||
      assignedTo.toLowerCase().includes(search.toLowerCase())
    );
  });`;

const filterReplacement = `  const filteredCases = activeCases.filter(tc => {
    const assignedTo = tc.assignedTo || '';
    const matchSearch = tc.title.toLowerCase().includes(search.toLowerCase()) || 
                        (tc.displayId || tc.id).toLowerCase().includes(search.toLowerCase()) ||
                        tc.suite.toLowerCase().includes(search.toLowerCase()) ||
                        assignedTo.toLowerCase().includes(search.toLowerCase());
                        
    const matchFunc = filterFunctionality ? tc.functionality === filterFunctionality : true;
    const matchAssign = filterAssignedTo ? tc.assignedTo === filterAssignedTo : true;
    const matchStatus = filterStatus ? tc.status === filterStatus : true;
    
    return matchSearch && matchFunc && matchAssign && matchStatus;
  });
  
  // Extract unique values for dropdowns
  const uniqueFunctionalities = Array.from(new Set(activeCases.map(tc => tc.functionality).filter(Boolean)));
  const uniqueAssignees = Array.from(new Set(activeCases.map(tc => tc.assignedTo).filter(Boolean)));
  const uniqueStatuses = Array.from(new Set(activeCases.map(tc => tc.status).filter(Boolean)));
`;
content = content.replace(filterTarget, filterReplacement);

// 5. Add Export / Import Functions
const importExportCode = `
  const handleExportCSV = () => {
    const csvData = sortedCases.map(tc => ({
      DisplayID: tc.displayId || tc.id,
      Suite: tc.suite,
      Functionality: tc.functionality || '',
      Title: tc.title,
      Description: tc.description,
      ExpectedResult: tc.expectedResult,
      ActualResult: tc.actualResult || '',
      Status: tc.status,
      Priority: tc.priority,
      AssignedTo: teamMembers.find(m => m.id === tc.assignedTo)?.displayName || tc.assignedTo || '',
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

  const handleImportCSV = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !releaseId) return;
    
    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete: async (results) => {
        try {
          for (const row of results.data as any[]) {
            if (!row.Title || !row.Suite) continue; // Minimum required fields
            
            // Map assigned to email/name to user ID if possible
            let assigneeId = undefined;
            if (row.AssignedTo) {
               const member = teamMembers.find(m => m.email === row.AssignedTo || m.displayName === row.AssignedTo);
               if (member) assigneeId = member.id;
            }

            const newCase = {
              releaseId: releaseId,
              suite: row.Suite,
              functionality: row.Functionality || '',
              title: row.Title,
              description: row.Description || '',
              expectedResult: row.ExpectedResult || '',
              actualResult: row.ActualResult || '',
              priority: (['Low', 'Medium', 'High'].includes(row.Priority) ? row.Priority : 'Medium') as any,
              status: (['Untested', 'In Progress', 'Passed', 'Failed', 'Blocked'].includes(row.Status) ? row.Status : 'Untested') as any,
              assignedTo: assigneeId,
              comments: row.Comments || ''
            };
            await addTestCase(newCase);
          }
          alert('CSV Import Completed!');
        } catch (err: any) {
          alert('Error during import: ' + err.message);
        }
      },
      error: (error) => {
        alert('CSV Parse Error: ' + error.message);
      }
    });
    
    if (fileInputRef.current) fileInputRef.current.value = '';
  };
`;

const afterSortingTarget = `const numB = parseInt(idB.replace(/\\D/g, ''), 10);
    
    if (!isNaN(numA) && !isNaN(numB) && idA.startsWith('TC-') && idB.startsWith('TC-')) {
      return sortOrder === 'asc' ? numA - numB : numB - numA;
    }
    return sortOrder === 'asc' ? idA.localeCompare(idB) : idB.localeCompare(idA);
  });`;
content = content.replace(afterSortingTarget, afterSortingTarget + importExportCode);

// 6. Add UI controls
const controlsTarget = `          <div className="flex space-x-2">
            <div className="relative">
              <Search className="absolute left-3 top-2.5 text-slate-400" size={16} />
              <input
                type="text"
                placeholder="Search test cases..."
                className="pl-9 pr-4 py-2 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <button onClick={() => openModal()} className="bg-blue-500 hover:bg-blue-600 text-white px-4 py-2 rounded-md font-medium transition-colors flex items-center">
              <Plus size={16} className="mr-1.5" />
              New Test Case
            </button>
          </div>`;

const controlsReplacement = `          <div className="flex flex-col items-end space-y-2">
            <div className="flex space-x-2">
              <input 
                type="file" 
                accept=".csv" 
                ref={fileInputRef} 
                style={{ display: 'none' }} 
                onChange={handleImportCSV} 
              />
              <button onClick={() => fileInputRef.current?.click()} className="px-3 py-2 border border-slate-300 rounded-md text-slate-600 hover:bg-slate-50 transition-colors flex items-center text-sm font-medium">
                <Upload size={16} className="mr-1.5" /> Import
              </button>
              <button onClick={handleExportCSV} className="px-3 py-2 border border-slate-300 rounded-md text-slate-600 hover:bg-slate-50 transition-colors flex items-center text-sm font-medium">
                <Download size={16} className="mr-1.5" /> Export
              </button>
              <div className="relative">
                <Search className="absolute left-3 top-2.5 text-slate-400" size={16} />
                <input
                  type="text"
                  placeholder="Search test cases..."
                  className="pl-9 pr-4 py-2 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 w-64"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
              <button onClick={() => openModal()} className="bg-blue-500 hover:bg-blue-600 text-white px-4 py-2 rounded-md font-medium transition-colors flex items-center">
                <Plus size={16} className="mr-1.5" />
                New Test Case
              </button>
            </div>
            
            <div className="flex space-x-2 text-sm w-full justify-end">
              <div className="flex items-center text-slate-500 font-medium mr-2"><Filter size={14} className="mr-1"/> Filters:</div>
              <select 
                className="border border-slate-300 rounded-md px-2 py-1 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                value={filterFunctionality}
                onChange={(e) => setFilterFunctionality(e.target.value)}
              >
                <option value="">All Functionalities</option>
                {uniqueFunctionalities.map(f => (
                  <option key={f} value={f}>{f}</option>
                ))}
              </select>
              <select 
                className="border border-slate-300 rounded-md px-2 py-1 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                value={filterAssignedTo}
                onChange={(e) => setFilterAssignedTo(e.target.value)}
              >
                <option value="">All Assignees</option>
                {uniqueAssignees.map(a => {
                  const member = teamMembers.find(m => m.id === a);
                  return <option key={a} value={a}>{member?.displayName || a}</option>;
                })}
              </select>
              <select 
                className="border border-slate-300 rounded-md px-2 py-1 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
              >
                <option value="">All Statuses</option>
                {uniqueStatuses.map(s => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
          </div>`;
content = content.replace(controlsTarget, controlsReplacement);

fs.writeFileSync('src/pages/TestCases.tsx', content);
