const fs = require('fs');
let content = fs.readFileSync('src/pages/Defects.tsx', 'utf8');

// 1. Add PapaParse and Filter import
content = content.replace("import * as XLSX from 'xlsx';", "import Papa from 'papaparse';\nimport { Filter } from 'lucide-react';\nimport { supabase } from '../lib/supabase';");

// 2. Add state
const stateTarget = "  const [search, setSearch] = useState('');";
const stateReplacement = `  const [search, setSearch] = useState('');
  const [filterFunctionality, setFilterFunctionality] = useState('');
  const [filterAssignedTo, setFilterAssignedTo] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [teamMembers, setTeamMembers] = useState<any[]>([]);

  React.useEffect(() => {
    const fetchUsers = async () => {
      const { data } = await supabase.from('users').select('*');
      if (data) setTeamMembers(data);
    };
    fetchUsers();
  }, []);
`;
content = content.replace(stateTarget, stateReplacement);

// 3. Update filtering logic
const filterTarget = `  const filteredDefects = activeDefects.filter(d => 
    d.title.toLowerCase().includes(search.toLowerCase()) || 
    (d.displayId || d.id).toLowerCase().includes(search.toLowerCase())
  );`;

const filterReplacement = `  const filteredDefects = activeDefects.filter(d => {
    const assignedTo = d.assignedTo || '';
    const matchSearch = d.title.toLowerCase().includes(search.toLowerCase()) || 
                        (d.displayId || d.id).toLowerCase().includes(search.toLowerCase()) ||
                        assignedTo.toLowerCase().includes(search.toLowerCase());
                        
    const matchFunc = filterFunctionality ? d.functionality === filterFunctionality : true;
    const matchAssign = filterAssignedTo ? d.assignedTo === filterAssignedTo : true;
    const matchStatus = filterStatus ? d.status === filterStatus : true;
    
    return matchSearch && matchFunc && matchAssign && matchStatus;
  });
  
  const uniqueFunctionalities = Array.from(new Set(activeDefects.map(d => d.functionality).filter(Boolean)));
  const uniqueAssignees = Array.from(new Set(activeDefects.map(d => d.assignedTo).filter(Boolean)));
  const uniqueStatuses = Array.from(new Set(activeDefects.map(d => d.status).filter(Boolean)));
`;
content = content.replace(filterTarget, filterReplacement);

// 4. Import / Export
const importExportCode = `
  const handleExportCSV = () => {
    const csvData = sortedDefects.map(d => ({
      DisplayID: d.displayId || d.id,
      Title: d.title,
      Functionality: d.functionality || '',
      Description: d.description,
      Status: d.status,
      Severity: d.severity,
      Priority: d.priority || '',
      AssignedTo: teamMembers.find(m => m.id === d.assignedTo)?.displayName || d.assignedTo || '',
      TestCaseID: d.testCaseId || ''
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

  const handleImportCSV = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !releaseId) return;
    
    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete: async (results) => {
        try {
          for (const row of results.data as any[]) {
            if (!row.Title) continue;
            
            let assigneeId = undefined;
            if (row.AssignedTo) {
               const member = teamMembers.find(m => m.email === row.AssignedTo || m.displayName === row.AssignedTo);
               if (member) assigneeId = member.id;
            }

            const newDefect = {
              releaseId: releaseId,
              title: row.Title,
              functionality: row.Functionality || '',
              description: row.Description || '',
              status: (['Open', 'In Progress', 'Ready for Test', 'Resolved', 'Closed', 'Deferred/Backlogged'].includes(row.Status) ? row.Status : 'Open') as any,
              severity: (['Low', 'Medium', 'High', 'Critical'].includes(row.Severity) ? row.Severity : 'Medium') as any,
              priority: (['Low', 'Medium', 'High'].includes(row.Priority) ? row.Priority : 'Medium') as any,
              assignedTo: assigneeId,
              testCaseId: row.TestCaseID || undefined
            };
            await addDefect(newDefect);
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

const afterSortingTarget = `return idA.localeCompare(idB);
  });`;
content = content.replace(afterSortingTarget, afterSortingTarget + importExportCode);

// 5. Add UI controls (import, export, filters)
const controlsTarget = `          <div className="relative">
            <Search className="absolute left-3 top-2.5 text-slate-400" size={16} />
            <input 
              type="text" 
              placeholder="Search defects..." 
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-10 pr-4 py-2 rounded-md border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm"
            />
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
              <button onClick={() => fileInputRef.current?.click()} className="px-3 py-2 border border-slate-200 rounded-md text-slate-600 hover:bg-slate-50 transition-colors flex items-center text-sm font-medium">
                <Upload size={16} className="mr-1.5" /> Import
              </button>
              <button onClick={handleExportCSV} className="px-3 py-2 border border-slate-200 rounded-md text-slate-600 hover:bg-slate-50 transition-colors flex items-center text-sm font-medium">
                <Download size={16} className="mr-1.5" /> Export
              </button>
              <div className="relative">
                <Search className="absolute left-3 top-2.5 text-slate-400" size={16} />
                <input 
                  type="text" 
                  placeholder="Search defects..." 
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-64 pl-10 pr-4 py-2 rounded-md border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm"
                />
              </div>
            </div>
            
            <div className="flex space-x-2 text-sm w-full justify-end">
              <div className="flex items-center text-slate-500 font-medium mr-2"><Filter size={14} className="mr-1"/> Filters:</div>
              <select 
                className="border border-slate-200 rounded-md px-2 py-1 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                value={filterFunctionality}
                onChange={(e) => setFilterFunctionality(e.target.value)}
              >
                <option value="">All Functionalities</option>
                {uniqueFunctionalities.map((f: any) => (
                  <option key={f} value={f}>{f}</option>
                ))}
              </select>
              <select 
                className="border border-slate-200 rounded-md px-2 py-1 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                value={filterAssignedTo}
                onChange={(e) => setFilterAssignedTo(e.target.value)}
              >
                <option value="">All Assignees</option>
                {uniqueAssignees.map((a: any) => {
                  const member = teamMembers.find(m => m.id === a);
                  return <option key={a} value={a}>{member?.displayName || a}</option>;
                })}
              </select>
              <select 
                className="border border-slate-200 rounded-md px-2 py-1 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
              >
                <option value="">All Statuses</option>
                {uniqueStatuses.map((s: any) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
          </div>`;
content = content.replace(controlsTarget, controlsReplacement);

// 6. Fix missing form inputs for Functionality and Assigned To in Defect Modal
const formTarget = `                <label className="block text-sm font-medium text-slate-700 mb-1">Status</label>`;
const formReplacement = `                <label className="block text-sm font-medium text-slate-700 mb-1">Functionality</label>
                <input
                  type="text"
                  required
                  value={editingDefect?.functionality || ''}
                  onChange={(e) => setEditingDefect(editingDefect ? { ...editingDefect, functionality: e.target.value } : null)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 mb-4"
                  placeholder="e.g. Authentication"
                />
                
                <label className="block text-sm font-medium text-slate-700 mb-1">Assigned To</label>
                <select
                  value={editingDefect?.assignedTo || ''}
                  onChange={(e) => setEditingDefect(editingDefect ? { ...editingDefect, assignedTo: e.target.value } : null)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 mb-4"
                >
                  <option value="">Unassigned</option>
                  {teamMembers.map(user => (
                    <option key={user.id} value={user.id}>{user.displayName}</option>
                  ))}
                </select>

                <label className="block text-sm font-medium text-slate-700 mb-1">Status</label>`;

content = content.replace(formTarget, formReplacement);

fs.writeFileSync('src/pages/Defects.tsx', content);
