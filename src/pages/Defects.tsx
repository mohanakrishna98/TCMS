import React, { useState, useRef, useMemo } from 'react';
import { useParams } from 'react-router-dom';
import { useQA } from '../context/QAContext';
import { useSettings } from '../context/SettingsContext';
import { useAuth } from '../context/AuthContext';
import { useWorkspace } from '../context/WorkspaceContext';
import { Defect, DefectSeverity, DefectStatus } from '../types';
import { Plus, Search, Bug, Edit2, Trash2, XCircle, AlertCircle, Download, Upload, Image as ImageIcon } from 'lucide-react';
import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import { Filter } from 'lucide-react';
import { supabase } from '../lib/supabase';
import ImageUpload from '../components/ImageUpload';
import ResizableHeader from '../components/ResizableHeader';

export default function Defects() {
  const { releaseId } = useParams();
  const { defects, testCases, addDefect, updateDefect, deleteDefect } = useQA();
  const { settings } = useSettings();
  const { profile } = useAuth();
  const { teamMembers: workspaceMembers } = useWorkspace();

  if (profile?.permissions?.viewDefects === false) {
    return (
      <div className="flex-1 flex items-center justify-center bg-slate-50">
        <div className="text-center p-8 bg-white rounded-xl shadow-sm border border-slate-200">
          <AlertCircle size={48} className="mx-auto text-slate-400 mb-4" />
          <h2 className="text-xl font-semibold text-slate-800 mb-2">Access Denied</h2>
          <p className="text-slate-500">You do not have permission to view Defects.</p>
        </div>
      </div>
    );
  }

  const hiddenColumns = settings?.defectsHiddenColumns || [];
  const [search, setSearch] = useState('');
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

  // Merge registered users and workspace members to provide complete assignee list
  const availableAssignees = useMemo(() => {
    const map = new Map<string, any>();
    teamMembers.forEach(m => {
      const key = (m.id || m.displayName || m.email || '').toLowerCase();
      if (key) map.set(key, m);
    });
    if (workspaceMembers && Array.isArray(workspaceMembers)) {
      workspaceMembers.forEach((wm: any) => {
        const u = wm.users || wm;
        const key = (u.id || wm.userId || u.displayName || u.email || '').toLowerCase();
        if (key && !map.has(key)) {
          map.set(key, {
            id: u.id || wm.userId,
            displayName: u.displayName,
            email: u.email
          });
        }
      });
    }
    return Array.from(map.values()).sort((a, b) => 
      (a.displayName || a.email || '').localeCompare(b.displayName || b.email || '')
    );
  }, [teamMembers, workspaceMembers]);

  const getSelectedAssigneeValue = (assignedTo?: string | null) => {
    if (!assignedTo) return '';
    const match = availableAssignees.find((m: any) => 
      m.id === assignedTo || 
      m.displayName?.toLowerCase() === assignedTo.toLowerCase() || 
      m.email?.toLowerCase() === assignedTo.toLowerCase()
    );
    if (match) {
      return match.id || match.displayName;
    }
    return assignedTo;
  };

  const getSelectedAssigneeLabel = (assignedTo?: string | null) => {
    if (!assignedTo) return 'Unassigned';
    const match = availableAssignees.find((m: any) => 
      m.id === assignedTo || 
      m.displayName?.toLowerCase() === assignedTo.toLowerCase() || 
      m.email?.toLowerCase() === assignedTo.toLowerCase()
    );
    if (match) {
      return match.displayName || match.email;
    }
    return assignedTo;
  };

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingDefect, setEditingDefect] = useState<Defect | null>(null);
  const [modalImages, setModalImages] = useState<string[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [columnWidths, setColumnWidths] = useState<Record<string, number>>(() => {
    const saved = localStorage.getItem('defectColumnWidths');
    return saved ? JSON.parse(saved) : {
      id: 160,
      title: 350,
      severity: 110,
      priority: 100,
      assignedTo: 140,
      status: 120,
      actions: 80
    };
  });

  const handleWidthChange = (id: string, newWidth: number) => {
    setColumnWidths((prev: Record<string, number>) => {
      const next = { ...prev, [id]: newWidth };
      localStorage.setItem('defectColumnWidths', JSON.stringify(next));
      return next;
    });
  };

  const activeDefects = releaseId ? defects.filter(d => d.releaseId === releaseId) : defects;
  const activeTestCases = releaseId ? testCases.filter(tc => tc.releaseId === releaseId) : testCases;

  const filteredDefects = activeDefects.filter(d => {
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


  const sortedDefects = [...filteredDefects].sort((a, b) => {
    const idA = a.displayId || a.id;
    const idB = b.displayId || b.id;
    const numA = parseInt(idA.replace(/\D/g, ''), 10);
    const numB = parseInt(idB.replace(/\D/g, ''), 10);
    if (!isNaN(numA) && !isNaN(numB) && idA.startsWith('BUG-') && idB.startsWith('BUG-')) {
      return numA - numB;
    }
    return idA.localeCompare(idB);
  });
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
    link.setAttribute('download', `defects_${releaseId || 'export'}.csv`);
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
    XLSX.writeFile(workbook, `defects_${releaseId || 'export'}.xlsx`);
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


  const handleOpenNew = () => {
    setEditingDefect(null);
    setModalImages([]);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (defect: Defect) => {
    setEditingDefect(defect);
    setModalImages(defect.imageUrls || []);
    setIsModalOpen(true);
  };




  const statusColors: Record<DefectStatus, string> = {
    'Open': 'bg-blue-100 text-blue-800',
    'In Progress': 'bg-purple-100 text-purple-800',
    'Ready for Test': 'bg-yellow-400 text-yellow-900',
    'Resolved': 'bg-green-100 text-green-800',
    'Closed': 'bg-slate-100 text-slate-800',
    'Deferred/Backlogged': 'bg-yellow-100 text-yellow-800'
  };

  const priorityColors: Record<string, string> = {
    'Low': 'bg-slate-100 text-slate-700',
    'Medium': 'bg-orange-100 text-orange-800',
    'High': 'bg-red-100 text-red-800'
  };

  const severityColors = {
    'Low': 'text-slate-500',
    'Medium': 'text-orange-500 font-medium',
    'High': 'text-red-500 font-bold',
    'Critical': 'text-red-700 font-extrabold'
  };

  return (
    <div className="h-full flex flex-col space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-semibold text-slate-800">Defect Tracker</h1>
          <p className="text-sm text-slate-500 mt-1">Log, assign, and track bugs to resolution.</p>
        </div>
        <div className="flex gap-3">
          
            
          
          <button 
            onClick={handleOpenNew}
            className="bg-blue-500 hover:bg-blue-600 text-white px-4 py-2 rounded-md font-medium transition-colors flex items-center text-sm"
          >
            <Plus size={18} className="mr-2" />
            Report Defect
          </button>
        </div>
      </div>

      <div className="bg-white rounded-lg border border-slate-200 flex-1 flex flex-col overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex items-center justify-between">
          <div className="flex flex-1 items-center justify-between w-full">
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
                  const member = availableAssignees.find((m: any) => m.id === a || m.displayName?.toLowerCase() === a.toLowerCase() || m.email?.toLowerCase() === a.toLowerCase());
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
                accept=".csv,.xlsx,.xls" 
                ref={fileInputRef} 
                style={{ display: 'none' }} 
                onChange={handleImportFile} 
              />
              <button onClick={() => fileInputRef.current?.click()} className="px-3 py-2 border border-slate-200 rounded-md text-slate-600 hover:bg-slate-50 transition-colors flex items-center text-sm font-medium">
                <Upload size={16} className="mr-1.5" /> Import
              </button>
              <button onClick={handleExportCSV} className="px-3 py-2 border border-slate-200 rounded-md text-slate-600 hover:bg-slate-50 transition-colors flex items-center text-sm font-medium" title="Export as CSV">
                <Download size={16} className="mr-1.5" /> CSV
              </button>
              <button onClick={handleExportExcel} className="px-3 py-2 border border-slate-200 rounded-md text-slate-600 hover:bg-slate-50 transition-colors flex items-center text-sm font-medium" title="Export as Excel">
                <Download size={16} className="mr-1.5" /> Excel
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
          </div>
        </div>

        <div className="flex-1 overflow-auto">
          <table className="w-full table-fixed divide-y divide-slate-100">
            <thead className="bg-white sticky top-0 z-10 border-b-2 border-slate-100">
              <tr>
                {!hiddenColumns.includes('ID') && <ResizableHeader columnId="id" width={columnWidths.id} setWidth={handleWidthChange}>ID / Linked TC</ResizableHeader>}
                {!hiddenColumns.includes('Title & Description') && <ResizableHeader columnId="title" width={columnWidths.title} setWidth={handleWidthChange}>Title & Description</ResizableHeader>}
                {!hiddenColumns.includes('Severity') && <ResizableHeader columnId="severity" width={columnWidths.severity} setWidth={handleWidthChange}>Severity</ResizableHeader>}
                {!hiddenColumns.includes('Priority') && <ResizableHeader columnId="priority" width={columnWidths.priority || 100} setWidth={handleWidthChange}>Priority</ResizableHeader>}
                {!hiddenColumns.includes('Assigned To') && <ResizableHeader columnId="assignedTo" width={columnWidths.assignedTo || 140} setWidth={handleWidthChange}>Assigned To</ResizableHeader>}
                {!hiddenColumns.includes('Status') && <ResizableHeader columnId="status" width={columnWidths.status} setWidth={handleWidthChange}>Status</ResizableHeader>}
                <th className="px-2 py-3 text-center text-xs font-semibold text-slate-500 uppercase" style={{ width: columnWidths.actions, minWidth: columnWidths.actions, maxWidth: columnWidths.actions }}>Actions</th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-slate-100">
              {sortedDefects.map((defect) => (
                <tr key={defect.id} className="hover:bg-slate-50 transition-colors">
                  {!hiddenColumns.includes('ID') && (
                    <td className="px-2 py-3 whitespace-nowrap align-top text-center">
                      <div className="text-sm font-semibold font-mono text-indigo-500 flex items-center justify-center" title={defect.id}>
                        <Bug size={14} className="mr-1.5" /> {defect.displayId || defect.id.substring(0, 8) + '...'}
                      </div>
                      {defect.testCaseId && (
                        <div className="text-xs text-slate-500 mt-1">
                          Found in: {activeTestCases.find(tc => tc.id === defect.testCaseId)?.displayId || defect.testCaseId.substring(0, 8)}
                        </div>
                      )}
                    </td>
                  )}
                  {!hiddenColumns.includes('Title & Description') && (
                    <td className="px-2 py-3 align-top">
                      <div className="flex flex-col space-y-1">
                        <div className="flex items-center space-x-1">
                          <div className="text-base font-semibold text-slate-800 break-words mb-1">{defect.title}</div>
                          {defect.imageUrls && defect.imageUrls.length > 0 && (
                            <ImageIcon size={14} className="text-blue-500 flex-shrink-0" title={`${defect.imageUrls.length} attachment(s)`} />
                          )}
                        </div>
                        <div className="text-sm text-slate-700 whitespace-pre-wrap break-words max-h-40 overflow-y-auto pr-2 custom-scrollbar leading-relaxed">{defect.description}</div>
                      </div>
                    </td>
                  )}
                  {!hiddenColumns.includes('Severity') && (
                    <td className="px-2 py-3 whitespace-nowrap align-top text-sm text-center">
                      <span className={severityColors[defect.severity]}>{defect.severity}</span>
                    </td>
                  )}
                  {!hiddenColumns.includes('Priority') && (
                    <td className="px-2 py-3 whitespace-nowrap align-top text-center">
                      <span className={`text-xs font-semibold uppercase tracking-wide rounded-full px-2.5 py-0.5 ${priorityColors[defect.priority || 'Medium']}`}>
                        {defect.priority || 'Medium'}
                      </span>
                    </td>
                  )}
                  {!hiddenColumns.includes('Assigned To') && (
                    <td className="px-2 py-3 whitespace-nowrap align-top text-center">
                      <select
                        value={getSelectedAssigneeValue(defect.assignedTo)}
                        onChange={(e) => updateDefect(defect.id, { assignedTo: e.target.value })}
                        className={`w-full max-w-[140px] text-xs rounded-md border transition-all cursor-pointer truncate py-1 px-2 focus:ring-2 focus:ring-blue-500 focus:outline-none ${
                          defect.assignedTo
                            ? 'bg-slate-50 hover:bg-slate-100 text-slate-800 border-slate-200 font-medium'
                            : 'bg-white hover:bg-slate-50 text-slate-400 border-dashed border-slate-300 italic'
                        }`}
                        title={defect.assignedTo ? `Assigned to: ${getSelectedAssigneeLabel(defect.assignedTo)}` : 'Click to assign defect directly'}
                      >
                        <option value="" className="text-slate-400 italic bg-white">
                          Unassigned
                        </option>
                        {availableAssignees.map((member: any) => {
                          const val = member.id || member.displayName;
                          return (
                            <option key={member.id || val} value={val} className="text-slate-800 not-italic bg-white">
                              {member.displayName || member.email}
                            </option>
                          );
                        })}
                        {defect.assignedTo && !availableAssignees.some((m: any) => 
                          m.id === defect.assignedTo || 
                          m.displayName?.toLowerCase() === defect.assignedTo.toLowerCase() || 
                          m.email?.toLowerCase() === defect.assignedTo.toLowerCase()
                        ) && (
                          <option value={defect.assignedTo} className="text-slate-800 not-italic bg-white">
                            {defect.assignedTo}
                          </option>
                        )}
                      </select>
                    </td>
                  )}
                  {!hiddenColumns.includes('Status') && (
                    <td className="px-2 py-3 whitespace-nowrap align-top text-center">
                      <select
                        value={defect.status}
                        onChange={(e) => updateDefect(defect.id, { status: e.target.value as DefectStatus })}
                        className={`text-xs font-semibold uppercase tracking-wide rounded-full px-2.5 py-0.5 border-0 cursor-pointer focus:ring-0 ${statusColors[defect.status]}`}
                      >
                        <option value="Open" className="bg-white text-slate-800">Open</option>
                        <option value="In Progress" className="bg-white text-slate-800">In Progress</option>
                        <option value="Ready for Test" className="bg-white text-slate-800">Ready for Test</option>
                        <option value="Resolved" className="bg-white text-slate-800">Resolved</option>
                        <option value="Closed" className="bg-white text-slate-800">Closed</option>
                      <option value="Deferred/Backlogged" className="bg-white text-slate-800">Deferred/Backlogged</option>
                      </select>
                    </td>
                  )}
                  <td className="px-2 py-3 whitespace-nowrap text-right text-sm font-medium align-top">
                    <div className="flex items-center justify-end space-x-3">
                      <button onClick={() => handleOpenEdit(defect)} className="text-slate-400 hover:text-blue-500 p-1">
                        <Edit2 size={16} />
                      </button>
                      <button onClick={() => deleteDefect(defect.id)} className="text-slate-400 hover:text-red-500 p-1">
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {sortedDefects.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-slate-400">
                    No defects found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add/Edit Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-lg overflow-hidden flex flex-col max-h-[90vh]">
            <div className="px-6 py-4 border-b border-slate-200 flex justify-between items-center">
              <h2 className="text-lg font-semibold text-slate-800">{editingDefect ? 'Edit Defect' : 'Report Defect'}</h2>
              <button onClick={() => setIsModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <XCircle size={20} />
              </button>
            </div>
            
            <form 
              className="p-6 overflow-y-auto space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                const formData = new FormData(e.currentTarget);
                const testCaseIdVal = formData.get('testCaseId') as string;
                const payload = {
                  title: formData.get('title') as string,
                  functionality: formData.get('functionality') as string || '',
                  assignedTo: formData.get('assignedTo') as string || null,
                  description: formData.get('description') as string,
                  severity: formData.get('severity') as DefectSeverity,
                  priority: formData.get('priority') as any,
                  status: formData.get('status') as DefectStatus,
                  testCaseId: testCaseIdVal ? testCaseIdVal : null,
                  releaseId: releaseId || '', // Default to current release
                  imageUrls: modalImages,
                };
                
                if (editingDefect) {
                  updateDefect(editingDefect.id, payload);
                } else {
                  addDefect(payload);
                }
                setIsModalOpen(false);
              }}
            >
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Title</label>
                  <input required name="title" defaultValue={editingDefect?.title} className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-blue-500 focus:border-blue-500" />
                </div>
                
                <div className="grid grid-cols-3 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">Severity</label>
                    <select name="severity" defaultValue={editingDefect?.severity || 'Medium'} className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-blue-500 focus:border-blue-500">
                      <option value="Low">Low</option>
                      <option value="Medium">Medium</option>
                      <option value="High">High</option>
                      <option value="Critical">Critical</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">Priority</label>
                    <select name="priority" defaultValue={editingDefect?.priority || 'Medium'} className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-blue-500 focus:border-blue-500">
                      <option value="Low">Low</option>
                      <option value="Medium">Medium</option>
                      <option value="High">High</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">Functionality</label>
                <input
                  type="text"
                  required
                  value={editingDefect?.functionality || ''}
                  name="functionality" onChange={(e) => setEditingDefect(editingDefect ? { ...editingDefect, functionality: e.target.value } : null)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 mb-4"
                  placeholder="e.g. Authentication"
                />
                
                <label className="block text-sm font-medium text-slate-700 mb-1">Assigned To</label>
                <select
                  value={getSelectedAssigneeValue(editingDefect?.assignedTo)}
                  name="assignedTo" onChange={(e) => setEditingDefect(editingDefect ? { ...editingDefect, assignedTo: e.target.value } : null)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 mb-4 text-sm"
                >
                  <option value="">Unassigned</option>
                  {availableAssignees.map(user => (
                    <option key={user.id} value={user.id}>{user.displayName || user.email}</option>
                  ))}
                  {editingDefect?.assignedTo && !availableAssignees.some((m: any) => 
                    m.id === editingDefect.assignedTo || 
                    m.displayName?.toLowerCase() === editingDefect.assignedTo.toLowerCase() || 
                    m.email?.toLowerCase() === editingDefect.assignedTo.toLowerCase()
                  ) && (
                    <option value={editingDefect.assignedTo}>
                      {editingDefect.assignedTo}
                    </option>
                  )}
                </select>

                <label className="block text-sm font-medium text-slate-700 mb-1">Status</label>
                    <select name="status" defaultValue={editingDefect?.status || 'Open'} className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-blue-500 focus:border-blue-500">
                      <option value="Open">Open</option>
                      <option value="In Progress">In Progress</option>
                      <option value="Ready for Test">Ready for Test</option>
                      <option value="Resolved">Resolved</option>
                      <option value="Closed">Closed</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Linked Test Case (Optional)</label>
                  <select name="testCaseId" defaultValue={editingDefect?.testCaseId || ''} className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-blue-500 focus:border-blue-500">
                    <option value="">None</option>
                    {activeTestCases.map(tc => (
                      <option key={tc.id} value={tc.id}>{tc.displayId || tc.id.substring(0, 8)} - {tc.title}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Description & Steps to Reproduce</label>
                  <textarea required name="description" rows={4} defaultValue={editingDefect?.description} className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-blue-500 focus:border-blue-500" />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Attachments</label>
                  <ImageUpload 
                    imageUrls={modalImages} 
                    onChange={setModalImages} 
                    folder="defects"
                  />
                </div>
              </div>

              <div className="pt-4 mt-6 border-t border-slate-200 flex justify-end space-x-3">
                <button type="button" onClick={() => setIsModalOpen(false)} className="px-4 py-2 border border-slate-300 rounded-md text-slate-700 hover:bg-slate-50 font-medium">Cancel</button>
                <button type="submit" className="px-4 py-2 bg-blue-500 text-white rounded-md hover:bg-blue-600 font-medium">Save Defect</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
