import React, { useState, useRef, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { useQA } from '../context/QAContext';
import { TestCase, Priority, TestStatus } from '../types';
import { Plus, Search, CheckCircle2, XCircle, AlertCircle, Edit2, Play, Trash2, Upload, Download, Image as ImageIcon } from 'lucide-react';
import * as XLSX from 'xlsx';
import ImageUpload from '../components/ImageUpload';

export default function TestCases() {
  const { releaseId } = useParams();
  const { testCases, addTestCase, updateTestCase, deleteTestCase, deleteTestCases } = useQA();
  const [search, setSearch] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCase, setEditingCase] = useState<TestCase | null>(null);
  const [stepsText, setStepsText] = useState('');
  const [modalImages, setModalImages] = useState<string[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Sync selectedIds with available testCases (e.g. if one is deleted individually)
  useEffect(() => {
    setSelectedIds(prev => {
      const validIds = prev.filter(id => testCases.some(tc => tc.id === id));
      return validIds.length === prev.length ? prev : validIds;
    });
  }, [testCases]);

  // Use all cases if no releaseId (e.g. global view if needed)
  const activeCases = releaseId ? testCases.filter(tc => tc.releaseId === releaseId) : testCases;

  const filteredCases = activeCases.filter(tc => 
    tc.title.toLowerCase().includes(search.toLowerCase()) || 
    (tc.displayId || tc.id).toLowerCase().includes(search.toLowerCase()) ||
    tc.suite.toLowerCase().includes(search.toLowerCase())
  );

  const sortedCases = [...filteredCases].sort((a, b) => {
    const idA = a.displayId || a.id;
    const idB = b.displayId || b.id;
    // Extract numbers for proper numeric sorting if possible
    const numA = parseInt(idA.replace(/\D/g, ''), 10);
    const numB = parseInt(idB.replace(/\D/g, ''), 10);
    
    if (!isNaN(numA) && !isNaN(numB) && idA.startsWith('TC-') && idB.startsWith('TC-')) {
      return sortOrder === 'asc' ? numA - numB : numB - numA;
    }
    return sortOrder === 'asc' ? idA.localeCompare(idB) : idB.localeCompare(idA);
  });

  const handleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.checked) {
      setSelectedIds(sortedCases.map(tc => tc.id));
    } else {
      setSelectedIds([]);
    }
  };

  const handleSelectOne = (id: string) => {
    setSelectedIds(prev => 
      prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]
    );
  };

  const [isDeleting, setIsDeleting] = useState(false);

  const handleBulkDelete = async () => {
    if (window.confirm(`Are you sure you want to delete ${selectedIds.length} test cases? This may take a moment for large selections.`)) {
      setIsDeleting(true);
      try {
        const successfulIds = await deleteTestCases(selectedIds);
        setSelectedIds(prev => prev.filter(id => !successfulIds.includes(id)));
      } finally {
        setIsDeleting(false);
      }
    }
  };

  const handleOpenNew = () => {
    setEditingCase(null);
    setStepsText('1. ');
    setModalImages([]);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (tc: TestCase) => {
    setEditingCase(tc);
    setStepsText(tc.description);
    setModalImages(tc.imageUrls || []);
    setIsModalOpen(true);
  };

  const handleStepsKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const lines = stepsText.split('\n');
      let nextNum = 1;
      for (let i = lines.length - 1; i >= 0; i--) {
        const match = lines[i].match(/^(\d+)\./);
        if (match) {
          nextNum = parseInt(match[1], 10) + 1;
          break;
        }
      }
      setStepsText(stepsText + `\n${nextNum}. `);
    }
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
        const json = XLSX.utils.sheet_to_json<any>(worksheet);

        let currentMaxId = testCases.reduce((max, t) => {
          if (t.displayId && t.displayId.startsWith('TC-')) {
            const num = parseInt(t.displayId.replace('TC-', ''), 10);
            return !isNaN(num) && num > max ? num : max;
          }
          return max;
        }, 0);

        json.forEach((row) => {
          currentMaxId++;
          const newDisplayId = `TC-${String(currentMaxId).padStart(3, '0')}`;
          
          addTestCase({
            displayId: row['ID'] && String(row['ID']).startsWith('TC-') ? row['ID'] : newDisplayId,
            suite: row['Suite'] || row['Test Suite'] || 'General',
            title: row['Test Case'] || row['Title'] || 'Untitled',
            description: row['Steps'] || row['Description'] || '',
            expectedResult: row['Expected Result'] || '',
            actualResult: row['Actual Result'] || '',
            comments: row['Comments'] || '',
            priority: (row['Priority'] || 'Medium') as Priority,
            status: (row['Status'] || 'Untested') as TestStatus,
            releaseId: releaseId || '',
          });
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

  const handleExportExcel = () => {
    const data = activeCases.map(tc => ({
      'ID': tc.displayId || tc.id,
      'Test Suite': tc.suite,
      'Test Case': tc.title,
      'Steps': tc.description,
      'Expected Result': tc.expectedResult,
      'Actual Result': tc.actualResult || '',
      'Comments': tc.comments || '',
      'Priority': tc.priority,
      'Status': tc.status,
    }));

    const worksheet = XLSX.utils.json_to_sheet(data);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Test Cases');
    
    XLSX.writeFile(workbook, `TestCases_${releaseId || 'All'}.xlsx`);
  };

  const statusColors = {
    Passed: 'bg-green-100 text-green-800',
    Failed: 'bg-red-100 text-red-800',
    Blocked: 'bg-amber-100 text-amber-800',
    Untested: 'bg-slate-100 text-slate-800'
  };

  const priorityColors = {
    Low: 'text-slate-600',
    Medium: 'text-blue-600',
    High: 'text-orange-600',
    Critical: 'text-red-600 font-medium'
  };

  return (
    <div className="h-full flex flex-col space-y-6 max-w-7xl mx-auto">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-semibold text-slate-800">Test Cases & Execution</h1>
          <p className="text-sm text-slate-500 mt-1">Plan, manage, and execute your test suites.</p>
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
            disabled={activeCases.length === 0}
            className={`bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 px-4 py-2 rounded-md font-medium transition-colors flex items-center text-sm ${activeCases.length === 0 ? 'opacity-50 cursor-not-allowed hover:bg-white' : ''}`}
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
            New Test Case
          </button>
        </div>
      </div>

      <div className="bg-white rounded-lg border border-slate-200 flex-1 flex flex-col overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex items-center justify-between">
          <div className="relative w-72">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
            <input 
              type="text" 
              placeholder="Search by ID, Title, or Suite..." 
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-10 pr-4 py-2 rounded-md border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm"
            />
          </div>
          {selectedIds.length > 0 && (
            <button 
              onClick={handleBulkDelete}
              disabled={isDeleting}
              className={`bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 px-4 py-2 rounded-md font-medium transition-colors flex items-center text-sm ${isDeleting ? 'opacity-50 cursor-not-allowed' : ''}`}
            >
              <Trash2 size={18} className={`mr-2 ${isDeleting ? 'animate-pulse' : ''}`} />
              {isDeleting ? `Deleting...` : `Delete ${selectedIds.length} Selected`}
            </button>
          )}
        </div>

        <div className="flex-1 overflow-auto">
          <table className="min-w-full divide-y divide-slate-100">
            <thead className="bg-white sticky top-0 z-10 border-b-2 border-slate-100">
              <tr>
                <th className="px-4 py-3 text-left w-10">
                  <input 
                    type="checkbox" 
                    onChange={handleSelectAll} 
                    checked={selectedIds.length > 0 && selectedIds.length === sortedCases.length} 
                    className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                  />
                </th>
                <th 
                  className="px-4 py-3 text-left text-xs font-semibold text-slate-500 uppercase cursor-pointer hover:bg-slate-50 transition-colors"
                  onClick={() => setSortOrder(prev => prev === 'asc' ? 'desc' : 'asc')}
                >
                  <div className="flex items-center">
                    ID
                    <span className="ml-1 text-slate-400">
                      {sortOrder === 'asc' ? '↑' : '↓'}
                    </span>
                  </div>
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-slate-500 uppercase">Test Case</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-slate-500 uppercase">Steps</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-slate-500 uppercase">Expected Result</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-slate-500 uppercase">Actual Result</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-slate-500 uppercase">Status</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-slate-500 uppercase">Comments</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-slate-500 uppercase text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-slate-100">
              {sortedCases.map((tc) => (
                <tr key={tc.id} className="hover:bg-slate-50 transition-colors">
                  <td className="px-4 py-3 whitespace-nowrap">
                    <input 
                      type="checkbox" 
                      checked={selectedIds.includes(tc.id)}
                      onChange={() => handleSelectOne(tc.id)}
                      className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-sm font-semibold font-mono text-indigo-500" title={tc.id}>
                    {tc.displayId || tc.id.substring(0, 8) + '...'}
                  </td>
                  <td className="px-4 py-3 text-sm font-medium text-slate-800 min-w-[200px]">
                    <div className="flex flex-col space-y-1">
                      <div className="flex items-center space-x-1">
                        <span className="whitespace-pre-wrap break-words">{tc.title}</span>
                        {tc.imageUrls && tc.imageUrls.length > 0 && (
                          <ImageIcon size={14} className="text-blue-500 flex-shrink-0" title={`${tc.imageUrls.length} attachment(s)`} />
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600 min-w-[200px]">
                    <div className="whitespace-pre-wrap break-words">{tc.description}</div>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600 min-w-[200px]">
                    <div className="whitespace-pre-wrap break-words">{tc.expectedResult}</div>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600 min-w-[200px]">
                    <div className="whitespace-pre-wrap break-words">{tc.actualResult || '-'}</div>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <select
                      value={tc.status}
                      onChange={(e) => updateTestCase(tc.id, { status: e.target.value as TestStatus })}
                      className={`px-2 py-1 text-xs font-semibold uppercase tracking-wide rounded-full border-0 cursor-pointer focus:ring-2 focus:ring-blue-500 ${statusColors[tc.status]}`}
                    >
                      <option value="Untested" className="bg-white text-slate-800">UNTESTED</option>
                      <option value="Passed" className="bg-white text-slate-800">PASSED</option>
                      <option value="Failed" className="bg-white text-slate-800">FAILED</option>
                      <option value="Blocked" className="bg-white text-slate-800">BLOCKED</option>
                    </select>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600 min-w-[200px]">
                    <div className="whitespace-pre-wrap break-words">{tc.comments || '-'}</div>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-right text-sm font-medium">
                    <div className="flex items-center justify-end space-x-2">
                      <button onClick={() => handleOpenEdit(tc)} className="text-slate-400 hover:text-blue-500 p-1">
                        <Edit2 size={16} />
                      </button>
                      <button onClick={async () => {
                        await deleteTestCase(tc.id);
                        setSelectedIds(prev => prev.filter(id => id !== tc.id));
                      }} className="text-slate-400 hover:text-red-500 p-1">
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {sortedCases.length === 0 && (
                <tr>
                  <td colSpan={9} className="px-4 py-10 text-center text-slate-400">
                    No test cases found.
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
          <div className="bg-white rounded-lg shadow-xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="px-6 py-4 border-b border-slate-200 flex justify-between items-center">
              <h2 className="text-lg font-semibold text-slate-800">{editingCase ? 'Edit Test Case' : 'New Test Case'}</h2>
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
                  suite: formData.get('suite') as string,
                  title: formData.get('title') as string,
                  description: formData.get('description') as string,
                  expectedResult: formData.get('expectedResult') as string,
                  actualResult: formData.get('actualResult') as string,
                  comments: formData.get('comments') as string,
                  priority: formData.get('priority') as Priority,
                  status: formData.get('status') as TestStatus,
                  releaseId: releaseId || '', // Default to current release
                  imageUrls: modalImages,
                };
                
                if (editingCase) {
                  updateTestCase(editingCase.id, payload);
                } else {
                  addTestCase(payload);
                }
                setIsModalOpen(false);
              }}
            >
              <div className="grid grid-cols-2 gap-4">
                <div className="col-span-2">
                  <label className="block text-sm font-medium text-slate-700 mb-1">Test Case</label>
                  <input required name="title" defaultValue={editingCase?.title} placeholder="Enter test case name" className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-blue-500 focus:border-blue-500" />
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Test Suite</label>
                  <input required name="suite" defaultValue={editingCase?.suite || 'General'} className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-blue-500 focus:border-blue-500" />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Priority</label>
                  <select name="priority" defaultValue={editingCase?.priority || 'Medium'} className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-blue-500 focus:border-blue-500">
                    <option value="Low">Low</option>
                    <option value="Medium">Medium</option>
                    <option value="High">High</option>
                    <option value="Critical">Critical</option>
                  </select>
                </div>

                <div className="col-span-2">
                  <label className="block text-sm font-medium text-slate-700 mb-1">Steps</label>
                  <textarea 
                    required 
                    name="description" 
                    rows={4} 
                    placeholder="1. ..." 
                    value={stepsText}
                    onChange={(e) => setStepsText(e.target.value)}
                    onKeyDown={handleStepsKeyDown}
                    className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-blue-500 focus:border-blue-500" 
                  />
                </div>

                <div className="col-span-2">
                  <label className="block text-sm font-medium text-slate-700 mb-1">Expected Result</label>
                  <textarea required name="expectedResult" rows={2} defaultValue={editingCase?.expectedResult} className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-blue-500 focus:border-blue-500" />
                </div>

                <div className="col-span-2">
                  <label className="block text-sm font-medium text-slate-700 mb-1">Actual Result (Optional)</label>
                  <textarea name="actualResult" rows={2} defaultValue={editingCase?.actualResult} className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-blue-500 focus:border-blue-500" />
                </div>

                <div className="col-span-2">
                  <label className="block text-sm font-medium text-slate-700 mb-1">Comments (Optional)</label>
                  <textarea name="comments" rows={2} defaultValue={editingCase?.comments} className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-blue-500 focus:border-blue-500" />
                </div>

                <div className="col-span-2">
                  <label className="block text-sm font-medium text-slate-700 mb-1">Attachments</label>
                  <ImageUpload 
                    imageUrls={modalImages} 
                    onChange={setModalImages} 
                    folder="test_cases"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Status</label>
                  <select name="status" defaultValue={editingCase?.status || 'Untested'} className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-blue-500 focus:border-blue-500">
                    <option value="Untested">Untested</option>
                    <option value="Passed">Passed</option>
                    <option value="Failed">Failed</option>
                    <option value="Blocked">Blocked</option>
                  </select>
                </div>
              </div>

              <div className="pt-4 mt-6 border-t border-slate-200 flex justify-end space-x-3">
                <button type="button" onClick={() => setIsModalOpen(false)} className="px-4 py-2 border border-slate-300 rounded-md text-slate-700 hover:bg-slate-50 font-medium">Cancel</button>
                <button type="submit" className="px-4 py-2 bg-blue-500 text-white rounded-md hover:bg-blue-600 font-medium">Save Test Case</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
