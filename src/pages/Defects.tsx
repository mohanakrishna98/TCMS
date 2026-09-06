import React, { useState, useRef } from 'react';
import { useParams } from 'react-router-dom';
import { useQA } from '../context/QAContext';
import { useSettings } from '../context/SettingsContext';
import { useAuth } from '../context/AuthContext';
import { Defect, DefectSeverity, DefectStatus } from '../types';
import { Plus, Search, Bug, Edit2, Trash2, XCircle, AlertCircle, Download, Upload, Image as ImageIcon } from 'lucide-react';
import * as XLSX from 'xlsx';
import ImageUpload from '../components/ImageUpload';
import ResizableHeader from '../components/ResizableHeader';

export default function Defects() {
  const { releaseId } = useParams();
  const { defects, testCases, addDefect, updateDefect, deleteDefect } = useQA();
  const { settings } = useSettings();
  const { profile } = useAuth();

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
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingDefect, setEditingDefect] = useState<Defect | null>(null);
  const [modalImages, setModalImages] = useState<string[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [columnWidths, setColumnWidths] = useState<Record<string, number>>(() => {
    const saved = localStorage.getItem('defectColumnWidths');
    return saved ? JSON.parse(saved) : {
      id: 160,
      title: 400,
      severity: 130,
      status: 130,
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

  const filteredDefects = activeDefects.filter(d => 
    d.title.toLowerCase().includes(search.toLowerCase()) || 
    (d.displayId || d.id).toLowerCase().includes(search.toLowerCase())
  );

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

  const handleExportExcel = () => {
    const data = activeDefects.map(d => ({
      'ID': d.displayId || d.id,
      'Title': d.title,
      'Description': d.description,
      'Severity': d.severity,
      'Status': d.status,
      'Linked Test Case': d.testCaseId || '',
    }));

    const worksheet = XLSX.utils.json_to_sheet(data);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Defects');
    
    XLSX.writeFile(workbook, `Defects_${releaseId || 'All'}.xlsx`);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (evt) => {
      const data = evt.target?.result;
      if (!data) return;
      try {
        const workbook = XLSX.read(data, { type: 'binary' });
        const firstSheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[firstSheetName];
        const json = XLSX.utils.sheet_to_json<any>(worksheet, { defval: "" });

        const parseDefectStatus = (val: any, fallback: DefectStatus): DefectStatus => {
          if (!val) return fallback;
          const s = String(val).trim().toLowerCase();
          if (s.includes('prog') || s === 'wip') return 'In Progress';
          if (s.startsWith('resolv') || s === 'done' || s === 'fixed') return 'Resolved';
          if (s.startsWith('clos')) return 'Closed';
          if (s.startsWith('open') || s === 'new') return 'Open';
          return fallback;
        };

        const parseSeverity = (val: any, fallback: DefectSeverity): DefectSeverity => {
          if (!val) return fallback;
          const s = String(val).trim().toLowerCase();
          if (s.startsWith('crit') || s.startsWith('high')) return 'Critical';
          if (s.startsWith('maj') || s.startsWith('med')) return 'Major';
          if (s.startsWith('min') || s.startsWith('low')) return 'Minor';
          return fallback;
        };

        let currentMaxId = defects.reduce((max, d) => {
          if (d.displayId && d.displayId.startsWith('BUG-')) {
            const num = parseInt(d.displayId.replace('BUG-', ''), 10);
            return !isNaN(num) && num > max ? num : max;
          }
          return max;
        }, 0);

        json.forEach((rawRow) => {
          // Normalize keys to avoid whitespace issues
          const row: any = {};
          for (const k in rawRow) {
            row[k.trim()] = rawRow[k];
          }

          const rowId = row['ID'] ? String(row['ID']).trim() : '';
          const rowTitle = String(row['Title'] !== undefined ? row['Title'] : (row['Defect'] || '')).trim();

          let existing = rowId ? defects.find(d => d.displayId === rowId || d.id === rowId) : null;

          if (!existing && rowTitle) {
            existing = defects.find(d => d.title.trim() === rowTitle);
          }

          if (existing) {
            updateDefect(existing.id, {
              title: row['Title'] !== undefined ? row['Title'] : (row['Defect'] !== undefined ? row['Defect'] : existing.title),
              description: row['Description'] !== undefined ? row['Description'] : existing.description,
              severity: parseSeverity(row['Severity'], existing.severity),
              status: parseDefectStatus(row['Status'], existing.status),
            });
          } else {
            currentMaxId++;
            const newDisplayId = `BUG-${String(currentMaxId).padStart(3, '0')}`;
            
            addDefect({
              displayId: rowId && String(rowId).startsWith('BUG-') ? rowId : newDisplayId,
              title: row['Title'] || row['Defect'] || 'Untitled',
              description: row['Description'] || '',
              severity: parseSeverity(row['Severity'], 'Minor'),
              status: parseDefectStatus(row['Status'], 'Open'),
              releaseId: releaseId || '',
            });
          }
        });
      } catch (err) {
        console.error('Error parsing excel file', err);
      }
      
      // Reset input
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    };
    reader.readAsBinaryString(file);
  };

  const statusColors = {
    'Open': 'bg-blue-100 text-blue-800',
    'In Progress': 'bg-purple-100 text-purple-800',
    'Resolved': 'bg-green-100 text-green-800',
    'Closed': 'bg-slate-100 text-slate-800'
  };

  const severityColors = {
    'Minor': 'text-slate-600',
    'Major': 'text-orange-600 font-medium',
    'Critical': 'text-red-600 font-bold'
  };

  return (
    <div className="h-full flex flex-col space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-semibold text-slate-800">Defect Tracker</h1>
          <p className="text-sm text-slate-500 mt-1">Log, assign, and track bugs to resolution.</p>
        </div>
        <div className="flex gap-3">
          <input 
            type="file" 
            ref={fileInputRef} 
            onChange={handleFileUpload} 
            accept=".xlsx, .xls, .csv" 
            className="hidden" 
          />
          <button 
            onClick={handleExportExcel}
            disabled={activeDefects.length === 0}
            className={`bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 px-4 py-2 rounded-md font-medium transition-colors flex items-center text-sm ${activeDefects.length === 0 ? 'opacity-50 cursor-not-allowed hover:bg-white' : ''}`}
          >
            <Download size={18} className="mr-2" />
            Export Excel
          </button>
          <button 
            onClick={() => fileInputRef.current?.click()}
            className="bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 px-4 py-2 rounded-md font-medium transition-colors flex items-center text-sm"
          >
            <Upload size={18} className="mr-2" />
            Upload Excel
          </button>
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
          <div className="relative w-72">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
            <input 
              type="text" 
              placeholder="Search defects..." 
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-10 pr-4 py-2 rounded-md border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm"
            />
          </div>
        </div>

        <div className="flex-1 overflow-auto">
          <table className="w-full table-fixed divide-y divide-slate-100">
            <thead className="bg-white sticky top-0 z-10 border-b-2 border-slate-100">
              <tr>
                {!hiddenColumns.includes('ID') && <ResizableHeader columnId="id" width={columnWidths.id} setWidth={handleWidthChange}>ID / Linked TC</ResizableHeader>}
                {!hiddenColumns.includes('Title & Description') && <ResizableHeader columnId="title" width={columnWidths.title} setWidth={handleWidthChange}>Title & Description</ResizableHeader>}
                {!hiddenColumns.includes('Severity') && <ResizableHeader columnId="severity" width={columnWidths.severity} setWidth={handleWidthChange}>Severity</ResizableHeader>}
                {!hiddenColumns.includes('Status') && <ResizableHeader columnId="status" width={columnWidths.status} setWidth={handleWidthChange}>Status</ResizableHeader>}
                <th className="px-2 py-3 text-center text-xs font-semibold text-slate-500 uppercase" style={{ width: columnWidths.actions, minWidth: columnWidths.actions, maxWidth: columnWidths.actions }}>Actions</th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-slate-100">
              {filteredDefects.map((defect) => (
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
                          <span className="text-sm font-medium text-slate-800 whitespace-pre-wrap break-words">{defect.title}</span>
                          {defect.imageUrls && defect.imageUrls.length > 0 && (
                            <ImageIcon size={14} className="text-blue-500 flex-shrink-0" title={`${defect.imageUrls.length} attachment(s)`} />
                          )}
                        </div>
                        <div className="text-xs text-slate-500 whitespace-pre-wrap break-words">{defect.description}</div>
                      </div>
                    </td>
                  )}
                  {!hiddenColumns.includes('Severity') && (
                    <td className="px-2 py-3 whitespace-nowrap align-top text-sm text-center">
                      <span className={severityColors[defect.severity]}>{defect.severity}</span>
                    </td>
                  )}
                  {!hiddenColumns.includes('Status') && (
                    <td className="px-2 py-3 whitespace-nowrap align-top text-center">
                      <select
                        value={defect.status}
                        onChange={(e) => updateDefect(defect.id, { status: e.target.value as DefectStatus })}
                        className={`text-xs font-semibold uppercase tracking-wide rounded-full px-2.5 py-0.5 border-0 cursor-pointer focus:ring-0 ${statusColors[defect.status]}`}
                      >
                        <option value="Open">Open</option>
                        <option value="In Progress">In Progress</option>
                        <option value="Resolved">Resolved</option>
                        <option value="Closed">Closed</option>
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
              {filteredDefects.length === 0 && (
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
                const payload = {
                  title: formData.get('title') as string,
                  description: formData.get('description') as string,
                  severity: formData.get('severity') as DefectSeverity,
                  status: formData.get('status') as DefectStatus,
                  testCaseId: formData.get('testCaseId') as string,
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
                
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">Severity</label>
                    <select name="severity" defaultValue={editingDefect?.severity || 'Major'} className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-blue-500 focus:border-blue-500">
                      <option value="Minor">Minor</option>
                      <option value="Major">Major</option>
                      <option value="Critical">Critical</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">Status</label>
                    <select name="status" defaultValue={editingDefect?.status || 'Open'} className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-blue-500 focus:border-blue-500">
                      <option value="Open">Open</option>
                      <option value="In Progress">In Progress</option>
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
