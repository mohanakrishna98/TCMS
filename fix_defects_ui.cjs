const fs = require('fs');
let content = fs.readFileSync('src/pages/Defects.tsx', 'utf8');

// Replace the Search and the surrounding div in the Table Header
const searchTarget = `          <div className="relative w-72">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
            <input 
              type="text" 
              placeholder="Search defects..." 
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-10 pr-4 py-2 rounded-md border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm"
            />
          </div>`;

const searchReplacement = `          <div className="flex flex-1 items-center justify-between w-full">
            <div className="flex space-x-2 text-sm">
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
                  const member = teamMembers.find((m: any) => m.id === a);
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
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                <input 
                  type="text" 
                  placeholder="Search defects..." 
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-64 pl-10 pr-4 py-2 rounded-md border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm"
                />
              </div>
            </div>
          </div>`;

content = content.replace(searchTarget, searchReplacement);

fs.writeFileSync('src/pages/Defects.tsx', content);
