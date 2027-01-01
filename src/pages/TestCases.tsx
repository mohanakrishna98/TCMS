import React, { useState, useRef, useEffect, useMemo } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { useQA } from '../context/QAContext';
import { useWorkspaceRole } from '../hooks/useWorkspaceRole';
import { useAuth } from '../context/AuthContext';
import { useWorkspace } from '../context/WorkspaceContext';
import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import ExcelJS from 'exceljs';
import { useSettings } from '../context/SettingsContext';
import { TestCase, TestStatus } from '../types';
import { Plus, Search, CheckCircle2, XCircle, AlertCircle, AlertTriangle, Edit2, Play, Trash2, Upload, Download, Filter, Image as ImageIcon, FileSpreadsheet, X } from 'lucide-react';

import ImageUpload from '../components/ImageUpload';
import ResizableHeader from '../components/ResizableHeader';
import AttachmentViewerModal from '../components/AttachmentViewerModal';
import { supabase } from '../lib/supabase';

export default function TestCases() {
  const { releaseId } = useParams();
  const { viewTestCases } = useWorkspaceRole(releaseId);

  if (!viewTestCases) {
    return (
      <div className="flex-1 flex items-center justify-center bg-slate-50">
        <div className="text-center p-8 bg-white rounded-xl shadow-sm border border-slate-200">
          <AlertCircle size={48} className="mx-auto text-slate-400 mb-4" />
          <h2 className="text-xl font-semibold text-slate-800 mb-2">Access Denied</h2>
          <p className="text-slate-500">You do not have permission to view Test Cases.</p>
        </div>
      </div>
    );
  }

  return <TestCasesPage />;
}

function TestCasesPage() {
  const { releaseId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const { testCases, defects, addTestCase, updateTestCase, deleteTestCase } = useQA();
  const { settingsFor } = useSettings();
  const { canEdit, teamId } = useWorkspaceRole(releaseId);
  const { profile } = useAuth();
  const { teamMembers: workspaceMembers } = useWorkspace();

  const hiddenColumns = settingsFor(teamId).testCasesHiddenColumns;
  const [search, setSearch] = useState('');
  const [filterFunctionality, setFilterFunctionality] = useState('');
  const [filterAssignedTo, setFilterAssignedTo] = useState('');
  const [filterStatus, setFilterStatus] = useState(() => searchParams.get('status') || '');
  const [isModalOpen, setIsModalOpen] = useState(false);

  useEffect(() => {
    const statusParam = searchParams.get('status') || '';
    setFilterStatus(statusParam);
  }, [searchParams, releaseId]);
  const [editingCase, setEditingCase] = useState<TestCase | null>(null);
  const [stepsText, setStepsText] = useState('');
  const [modalImages, setModalImages] = useState<string[]>([]);
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Attachment Viewer Modal State
  const [activeViewer, setActiveViewer] = useState<{
    isOpen: boolean;
    title: string;
    urls: string[];
    initialIndex: number;
  }>({
    isOpen: false,
    title: '',
    urls: [],
    initialIndex: 0
  });

  // Open Defect Warning State when attempting to pass a test case with open defects
  const [openDefectsWarning, setOpenDefectsWarning] = useState<{
    testCase: TestCase;
    targetStatus: TestStatus;
    modalPayload?: any;
    openDefects: any[];
  } | null>(null);

  const [toastMessage, setToastMessage] = useState<string | null>(null);

  useEffect(() => {
    if (toastMessage) {
      const timer = setTimeout(() => setToastMessage(null), 4000);
      return () => clearTimeout(timer);
    }
  }, [toastMessage]);

  // Available assignees strictly scoped to the workspace / organization (preventing leak of external users)
  const availableAssignees = useMemo(() => {
    const map = new Map<string, any>();
    if (profile) {
      const key = (profile.uid || profile.displayName || profile.email || '').toLowerCase();
      if (key) {
        map.set(key, {
          id: profile.uid,
          displayName: profile.displayName || profile.email?.split('@')[0] || 'You',
          email: profile.email
        });
      }
    }
    if (workspaceMembers && Array.isArray(workspaceMembers)) {
      workspaceMembers.forEach((wm: any) => {
        const u = wm.users || wm;
        const memberId = u.id || wm.userId || '';
        const memberEmail = u.email || wm.email || '';
        const memberName = u.displayName || wm.displayName || (memberEmail ? memberEmail.split('@')[0] : 'User');
        const key = (memberId || memberEmail || memberName).toLowerCase();
        
        if (key && !map.has(key)) {
          map.set(key, {
            id: memberId,
            displayName: memberName,
            email: memberEmail
          });
        }
      });
    }
    return Array.from(map.values()).sort((a, b) => 
      (a.displayName || a.email || '').localeCompare(b.displayName || b.email || '')
    );
  }, [workspaceMembers, profile]);

  const getSelectedAssigneeValue = (assignedTo?: string | null) => {
    if (!assignedTo) return '';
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

  const [columnWidths, setColumnWidths] = useState<Record<string, number>>(() => {
    const saved = localStorage.getItem('tcColumnWidths');
    return saved ? JSON.parse(saved) : {
      id: 96,
      title: 200,
      functionality: 150,
      description: 300,
      expectedResult: 200,
      actualResult: 200,
      assignedTo: 150,
      status: 128,
      comments: 150,
      actions: 80
    };
  });

  const handleWidthChange = (id: string, newWidth: number) => {
    setColumnWidths((prev: Record<string, number>) => {
      const next = { ...prev, [id]: newWidth };
      localStorage.setItem('tcColumnWidths', JSON.stringify(next));
      return next;
    });
  };

  // Use all cases if no releaseId (e.g. global view if needed)
  const activeCases = releaseId ? testCases.filter(tc => tc.releaseId === releaseId) : testCases;

  const filteredCases = activeCases.filter(tc => {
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
  const getTestCaseTemplateData = () => {
    const sampleAssignee = availableAssignees[0]?.displayName || availableAssignees[0]?.email || '';
    return [
      {
        'Testcase': 'Verify successful user login with valid credentials',
        'Functionality': 'Login',
        'Steps': '1. Navigate to login page\n2. Enter registered email and password\n3. Click Sign In',
        'Expected Result': 'User is authenticated and redirected to dashboard successfully',
        'Actual Result': '',
        'Status': 'Untested',
        'Assigned To': sampleAssignee,
        'Comments': 'Template sample row - edit or replace with your test cases'
      },
      {
        'Testcase': 'Verify sidebar navigation links are functional',
        'Functionality': 'Sidebar Menu',
        'Steps': '1. Click on Dashboard\n2. Click on Test Cases\n3. Click on Defects',
        'Expected Result': 'Each view loads promptly without errors',
        'Actual Result': '',
        'Status': 'Untested',
        'Assigned To': '',
        'Comments': ''
      }
    ];
  };

  const handleExportCSV = () => {
    const isTemplate = sortedCases.length === 0;
    const csvData = isTemplate 
      ? getTestCaseTemplateData()
      : sortedCases.map(tc => ({
          'ID': tc.displayId || tc.id,
          Testcase: tc.title,
          Functionality: tc.functionality || '',
          Steps: tc.description,
          'Expected Result': tc.expectedResult,
          'Actual Result': tc.actualResult || '',
          Status: tc.status,
          'Assigned To': availableAssignees.find(m => m.id === tc.assignedTo)?.displayName || tc.assignedTo || '',
          Comments: tc.comments || ''
        }));
    
    const csv = Papa.unparse(csvData);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const filename = isTemplate 
      ? `testcase_template.csv` 
      : `testcases_${releaseId || 'export'}.csv`;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleExportExcel = async () => {
    const isTemplate = sortedCases.length === 0;
    const excelData = isTemplate
      ? getTestCaseTemplateData()
      : sortedCases.map(tc => ({
          'ID': tc.displayId || tc.id,
          Testcase: tc.title,
          Functionality: tc.functionality || '',
          Steps: tc.description,
          'Expected Result': tc.expectedResult,
          'Actual Result': tc.actualResult || '',
          Status: tc.status,
          'Assigned To': availableAssignees.find(m => m.id === tc.assignedTo)?.displayName || tc.assignedTo || '',
          Comments: tc.comments || ''
        }));

    const hasComments = excelData.some(row => String(row.Comments ?? '').trim().length > 0);
    const commentsWidth = hasComments ? 30 : 12;

    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet(isTemplate ? 'TestCase_Template' : 'TestCases');

    const columns: Partial<ExcelJS.Column>[] = [
      ...(isTemplate ? [] : [{ header: 'ID', key: 'ID', width: 14 }]),
      { header: 'Testcase', key: 'Testcase', width: 38 },
      { header: 'Functionality', key: 'Functionality', width: 16 },
      { header: 'Steps', key: 'Steps', width: 48 },
      { header: 'Expected Result', key: 'Expected Result', width: 30 },
      { header: 'Actual Result', key: 'Actual Result', width: 30 },
      { header: 'Status', key: 'Status', width: 13 },
      { header: 'Assigned To', key: 'Assigned To', width: 18 },
      { header: 'Comments', key: 'Comments', width: commentsWidth },
    ];
    worksheet.columns = columns;

    const borderStyle: Partial<ExcelJS.Borders> = {
      top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    };

    // Style header row: centered, bold, subtle fill
    const headerRow = worksheet.getRow(1);
    headerRow.height = 24;
    headerRow.eachCell((cell) => {
      cell.font = { bold: true, color: { argb: 'FF0F172A' } };
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFF1F5F9' },
      };
      cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      cell.border = borderStyle;
    });

    excelData.forEach((rowData) => {
      const row = worksheet.addRow(rowData);
      let maxLines = 1;

      row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
        const colKey = columns[colNumber - 1]?.key;
        const isStatus = colKey === 'Status';

        cell.alignment = isStatus
          ? { horizontal: 'center', vertical: 'top', wrapText: true }
          : { horizontal: 'left', vertical: 'top', wrapText: true };
        cell.border = borderStyle;

        const text = String(cell.value ?? '');
        if (text) {
          const explicitLines = text.split(/\r?\n/);
          const colWidth = columns[colNumber - 1]?.width || 20;
          const wrappedLines = explicitLines.reduce(
            (sum, line) => sum + Math.max(1, Math.ceil(line.length / Math.max(8, colWidth - 2))),
            0
          );
          if (wrappedLines > maxLines) maxLines = wrappedLines;
        }
      });

      row.height = Math.max(20, maxLines * 15 + 6);
    });

    const buffer = await workbook.xlsx.writeBuffer();
    const blob = new Blob([buffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const filename = isTemplate 
      ? `testcase_template.xlsx` 
      : `testcases_${releaseId || 'export'}.xlsx`;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !releaseId) return;
    
    const processData = async (data: any[]) => {
      try {
        for (const row of data) {
          const title = row.Testcase || row['Test Case'] || row.Title || row['Testcase Name'] || '';
          if (!title) continue;
          const suite = row.Suite || row['Test Suite'] || 'General';
          
          let assigneeId = undefined;
          const assignedTo = row.AssignedTo || row['Assigned To'];
          if (assignedTo) {
             const member = availableAssignees.find((m: any) => m.email === assignedTo || m.displayName === assignedTo);
             if (member) assigneeId = member.id;
          }

          const statusVal = row.Status;
          
          const newCase = {
            releaseId: releaseId,
            suite: suite,
            functionality: row.Functionality || '',
            title: title,
            description: row.Description || row.Steps || '',
            expectedResult: row.ExpectedResult || row['Expected Result'] || '',
            actualResult: row.ActualResult || row['Actual Result'] || '',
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



  const handleStatusChange = (tc: TestCase, newStatus: TestStatus) => {
    if (newStatus === 'Passed') {
      const openDefects = (defects || []).filter(
        d => d.testCaseId === tc.id && d.status !== 'Closed'
      );
      if (openDefects.length > 0) {
        setOpenDefectsWarning({
          testCase: tc,
          targetStatus: 'Passed',
          openDefects
        });
        return;
      }
    }
    updateTestCase(tc.id, { status: newStatus });
  };

  const statusColors = {
    Passed: 'bg-green-100 text-green-800',
    Failed: 'bg-red-100 text-red-800',
    Blocked: 'bg-amber-100 text-amber-800',
    Untested: 'bg-slate-100 text-slate-800',
    'In Progress': 'bg-yellow-400 text-yellow-900'
  };

  return (
    <div className="h-full flex flex-col space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-semibold text-slate-800">Test Cases & Execution</h1>
          <p className="text-sm text-slate-500 mt-1">Plan, manage, and execute your test suites.</p>
        </div>
        <div className="flex gap-3">
          
          
          {canEdit && (
          <>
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
          </>
          )}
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
                onChange={(e) => {
                  const val = e.target.value;
                  setFilterStatus(val);
                  const next = new URLSearchParams(searchParams);
                  if (val) {
                    next.set('status', val);
                  } else {
                    next.delete('status');
                  }
                  setSearchParams(next, { replace: true });
                }}
              >
                <option value="">All Statuses</option>
                {uniqueStatuses.map((s: any) => (
                  <option key={s} value={s}>{s}</option>
                ))}
                {filterStatus && !uniqueStatuses.includes(filterStatus) && (
                  <option value={filterStatus}>{filterStatus}</option>
                )}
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
              {canEdit && (
                <button onClick={() => fileInputRef.current?.click()} className="px-3 py-2 border border-slate-200 rounded-md text-slate-600 hover:bg-slate-50 transition-colors flex items-center text-sm font-medium">
                  <Upload size={16} className="mr-1.5" /> Import
                </button>
              )}
              <button 
                onClick={handleExportCSV} 
                className="px-3 py-2 border border-slate-200 rounded-md text-slate-600 hover:bg-slate-50 transition-colors flex items-center text-sm font-medium" 
                title={sortedCases.length === 0 ? "No test cases present: Download Test Case Template (CSV)" : "Export as CSV"}
              >
                <Download size={16} className="mr-1.5" /> CSV
              </button>
              <button 
                onClick={handleExportExcel} 
                className="px-3 py-2 border border-slate-200 rounded-md text-slate-600 hover:bg-slate-50 transition-colors flex items-center text-sm font-medium" 
                title={sortedCases.length === 0 ? "No test cases present: Download Test Case Template (Excel)" : "Export as Excel"}
              >
                <Download size={16} className="mr-1.5" /> Excel
              </button>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                <input 
                  type="text" 
                  placeholder="Search test cases..." 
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
                {!hiddenColumns.includes('ID') && (
                  <ResizableHeader 
                    columnId="id" width={columnWidths.id} setWidth={handleWidthChange}
                    className="cursor-pointer hover:bg-slate-50 transition-colors"
                    onClick={() => setSortOrder(prev => prev === 'asc' ? 'desc' : 'asc')}
                  >
                    <div className="flex items-center justify-center">
                      ID
                      <span className="ml-1 text-slate-400">
                        {sortOrder === 'asc' ? '↑' : '↓'}
                      </span>
                    </div>
                  </ResizableHeader>
                )}
                {!hiddenColumns.includes('Test Case') && <ResizableHeader columnId="title" width={columnWidths.title} setWidth={handleWidthChange}>Test Case</ResizableHeader>}
                {!hiddenColumns.includes('Functionality') && <ResizableHeader columnId="functionality" width={columnWidths.functionality || 150} setWidth={handleWidthChange}>Functionality</ResizableHeader>}
                {!hiddenColumns.includes('Steps') && <ResizableHeader columnId="description" width={columnWidths.description} setWidth={handleWidthChange}>Steps</ResizableHeader>}
                {!hiddenColumns.includes('Expected Result') && <ResizableHeader columnId="expectedResult" width={columnWidths.expectedResult} setWidth={handleWidthChange}>Expected Result</ResizableHeader>}
                {!hiddenColumns.includes('Actual Result') && <ResizableHeader columnId="actualResult" width={columnWidths.actualResult} setWidth={handleWidthChange}>Actual Result</ResizableHeader>}
                {!hiddenColumns.includes('Assigned To') && <ResizableHeader columnId="assignedTo" width={columnWidths.assignedTo || 150} setWidth={handleWidthChange}>Assigned To</ResizableHeader>}
                {!hiddenColumns.includes('Status') && <ResizableHeader columnId="status" width={columnWidths.status} setWidth={handleWidthChange}>Status</ResizableHeader>}
                {!hiddenColumns.includes('Comments') && <ResizableHeader columnId="comments" width={columnWidths.comments} setWidth={handleWidthChange}>Comments</ResizableHeader>}
                <th className="px-2 py-3 text-center text-xs font-semibold text-slate-500 uppercase" style={{ width: columnWidths.actions, minWidth: columnWidths.actions, maxWidth: columnWidths.actions }}>Actions</th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-slate-100">
              {sortedCases.map((tc) => (
                <tr key={tc.id} className="hover:bg-slate-50 transition-colors">
                  {!hiddenColumns.includes('ID') && (
                    <td className="px-2 py-3 whitespace-nowrap align-top text-center text-sm font-semibold font-mono text-indigo-500" title={tc.id}>
                      {tc.displayId || tc.id.substring(0, 8) + '...'}
                    </td>
                  )}
                  {!hiddenColumns.includes('Test Case') && (
                    <td className="px-2 py-3 text-sm font-medium text-slate-800 align-top">
                        <div className="flex items-center space-x-1.5 flex-wrap gap-y-1">
                          <div className="text-base font-semibold text-slate-800 break-words">{tc.title}</div>
                          {tc.imageUrls && tc.imageUrls.length > 0 && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setActiveViewer({
                                  isOpen: true,
                                  title: `${tc.displayId ? tc.displayId + ' - ' : ''}${tc.title}`,
                                  urls: tc.imageUrls || [],
                                  initialIndex: 0
                                });
                              }}
                              className="inline-flex items-center space-x-1 px-1.5 py-0.5 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200/80 rounded text-xs font-medium transition-colors shadow-2xs group/att cursor-pointer"
                              title={`Click to view/download ${tc.imageUrls.length} attachment(s)`}
                            >
                              <ImageIcon size={13} className="text-blue-500 group-hover/att:scale-110 transition-transform flex-shrink-0" />
                              <span className="text-[11px] font-semibold">{tc.imageUrls.length}</span>
                            </button>
                          )}
                        </div>
                    </td>
                  )}
                  {!hiddenColumns.includes('Functionality') && (
                    <td className="px-2 py-3 text-sm text-slate-700 align-top">
                      <div className="whitespace-pre-wrap break-words max-h-40 overflow-y-auto pr-2 custom-scrollbar leading-relaxed">{tc.functionality || '-'}</div>
                    </td>
                  )}
                  {!hiddenColumns.includes('Steps') && (
                    <td className="px-2 py-3 text-sm text-slate-700 align-top">
                      {tc.description ? (
                        <ul className="list-disc pl-4 space-y-1 max-h-40 overflow-y-auto pr-2 custom-scrollbar leading-relaxed">
                          {tc.description.split('\n').filter(step => step.trim() !== '').map((step, i) => (
                            <li key={i}>{step.replace(/^\d+[\.\)]\s*/, '')}</li>
                          ))}
                        </ul>
                      ) : (
                        <div className="text-slate-400">-</div>
                      )}
                    </td>
                  )}
                  {!hiddenColumns.includes('Expected Result') && (
                    <td className="px-2 py-3 text-sm text-slate-700 align-top">
                      <div className="whitespace-pre-wrap break-words max-h-40 overflow-y-auto pr-2 custom-scrollbar leading-relaxed">{tc.expectedResult}</div>
                    </td>
                  )}
                  {!hiddenColumns.includes('Actual Result') && (
                    <td className="px-2 py-3 text-sm text-slate-700 align-top">
                      <div className="whitespace-pre-wrap break-words max-h-40 overflow-y-auto pr-2 custom-scrollbar leading-relaxed">{tc.actualResult || '-'}</div>
                    </td>
                  )}
                  {!hiddenColumns.includes('Assigned To') && (
                    <td className="px-2 py-3 text-sm text-slate-700 align-top">
                      <select
                        disabled={!canEdit}
                        value={getSelectedAssigneeValue(tc.assignedTo)}
                        onChange={(e) => {
                          const val = e.target.value;
                          updateTestCase(tc.id, { assignedTo: val });
                        }}
                        className={`w-full max-w-[145px] text-xs rounded-md border transition-all cursor-pointer truncate py-1 px-2 focus:ring-2 focus:ring-blue-500 focus:outline-none ${
                          tc.assignedTo
                            ? 'bg-slate-50 hover:bg-slate-100 text-slate-800 border-slate-200 font-medium'
                            : 'bg-white hover:bg-slate-50 text-slate-400 border-dashed border-slate-300 italic'
                        }`}
                        title={tc.assignedTo ? `Assigned to: ${getSelectedAssigneeLabel(tc.assignedTo)}` : 'Click to assign test case directly'}
                      >
                        <option value="" className="text-slate-400 italic bg-white">
                          Unassigned
                        </option>
                        {availableAssignees.map((member: any) => {
                          const val = member.displayName || member.email;
                          return (
                            <option key={member.id || val} value={val} className="text-slate-800 not-italic bg-white">
                              {member.displayName || member.email}
                            </option>
                          );
                        })}
                        {tc.assignedTo && !availableAssignees.some((m: any) => 
                          m.id === tc.assignedTo || 
                          m.displayName?.toLowerCase() === tc.assignedTo.toLowerCase() || 
                          m.email?.toLowerCase() === tc.assignedTo.toLowerCase()
                        ) && (
                          <option value={tc.assignedTo} className="text-slate-800 not-italic bg-white">
                            {tc.assignedTo}
                          </option>
                        )}
                      </select>
                    </td>
                  )}
                  {!hiddenColumns.includes('Status') && (
                    <td className="px-2 py-3 whitespace-nowrap align-top">
                      <select
                        disabled={!canEdit}
                        value={tc.status}
                        onChange={(e) => handleStatusChange(tc, e.target.value as TestStatus)}
                        className={`px-2 py-1 text-xs font-semibold uppercase tracking-wide rounded-full border-0 cursor-pointer focus:ring-2 focus:ring-blue-500 ${statusColors[tc.status]}`}
                      >
                        <option value="Untested" className="bg-white text-slate-800">UNTESTED</option>
                        <option value="In Progress" className="bg-white text-slate-800">IN PROGRESS</option>
                        <option value="Passed" className="bg-white text-slate-800">PASSED</option>
                        <option value="Failed" className="bg-white text-slate-800">FAILED</option>
                        <option value="Blocked" className="bg-white text-slate-800">BLOCKED</option>
                      </select>
                    </td>
                  )}
                  {!hiddenColumns.includes('Comments') && (
                    <td className="px-2 py-3 text-sm text-slate-700 align-top">
                      <div className="whitespace-pre-wrap break-words">{tc.comments || '-'}</div>
                    </td>
                  )}
                  <td className="px-2 py-3 whitespace-nowrap text-right text-sm font-medium align-top">
                    {canEdit && (
                      <div className="flex items-center justify-end space-x-2">
                        <button onClick={() => handleOpenEdit(tc)} className="text-slate-400 hover:text-blue-500 p-1">
                          <Edit2 size={16} />
                        </button>
                        <button onClick={async () => {
                          await deleteTestCase(tc.id);
                        }} className="text-slate-400 hover:text-red-500 p-1">
                          <Trash2 size={16} />
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
              {sortedCases.length === 0 && (
                <tr>
                  <td colSpan={10} className="px-4 py-12 text-center">
                    <div className="flex flex-col items-center justify-center max-w-md mx-auto">
                      <div className="w-12 h-12 bg-slate-100 rounded-full flex items-center justify-center mb-3">
                        <FileSpreadsheet className="w-6 h-6 text-slate-400" />
                      </div>
                      <h3 className="text-sm font-semibold text-slate-800">No test cases found</h3>
                      <p className="text-xs text-slate-500 mt-1 mb-4 text-center leading-relaxed">
                        {activeCases.length === 0
                          ? "There are no test cases present in this view yet. You can create one manually or download the template below to fill in your test case details and upload."
                          : "No test cases match your current filters. Clear the search filters or download the template."}
                      </p>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={handleExportExcel}
                          className="px-3 py-1.5 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-medium rounded-md shadow-sm flex items-center gap-1.5 transition-colors"
                          title="Download Excel test case template"
                        >
                          <Download size={14} className="text-emerald-600" />
                          Download Excel Template
                        </button>
                        <button
                          type="button"
                          onClick={handleExportCSV}
                          className="px-3 py-1.5 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-medium rounded-md shadow-sm flex items-center gap-1.5 transition-colors"
                          title="Download CSV test case template"
                        >
                          <Download size={14} className="text-blue-600" />
                          Download CSV Template
                        </button>
                      </div>
                    </div>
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
                const formSuite = formData.get('suite') as string;
                const formFunctionality = formData.get('functionality') as string;
                const formComments = formData.get('comments') as string;
                const formAssignedTo = formData.get('assignedTo') as string;

                const newStatus = formData.get('status') as TestStatus;
                const payload = {
                  suite: formSuite,
                  functionality: formFunctionality,
                  title: formData.get('title') as string,
                  description: formData.get('description') as string,
                  expectedResult: formData.get('expectedResult') as string,
                  actualResult: formData.get('actualResult') as string,
                  comments: formComments,
                  assignedTo: formAssignedTo,
                  status: newStatus,
                  releaseId: releaseId || '', // Default to current release
                  imageUrls: modalImages,
                };
                
                if (newStatus === 'Passed' && editingCase) {
                  const openDefects = (defects || []).filter(
                    d => d.testCaseId === editingCase.id && d.status !== 'Closed'
                  );
                  if (openDefects.length > 0) {
                    setOpenDefectsWarning({
                      testCase: editingCase,
                      targetStatus: 'Passed',
                      modalPayload: payload,
                      openDefects
                    });
                    return;
                  }
                }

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
                  <label className="block text-sm font-medium text-slate-700 mb-1">Functionality</label>
                  <input name="functionality" defaultValue={editingCase?.functionality || ''} className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-blue-500 focus:border-blue-500" />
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
                  <label className="block text-sm font-medium text-slate-700 mb-1">Assigned To (Optional)</label>
                  <select 
                    name="assignedTo" 
                    defaultValue={getSelectedAssigneeValue(editingCase?.assignedTo)} 
                    className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-blue-500 focus:border-blue-500 text-sm"
                  >
                    <option value="">Unassigned</option>
                    {availableAssignees.map((member: any) => (
                      <option key={member.id} value={member.displayName || member.email}>
                        {member.displayName || member.email}
                      </option>
                    ))}
                    {editingCase?.assignedTo && !availableAssignees.some((m: any) => 
                      m.id === editingCase.assignedTo || 
                      m.displayName?.toLowerCase() === editingCase.assignedTo.toLowerCase() || 
                      m.email?.toLowerCase() === editingCase.assignedTo.toLowerCase()
                    ) && (
                      <option value={editingCase.assignedTo}>
                        {editingCase.assignedTo}
                      </option>
                    )}
                  </select>
                </div>

                <div className="col-span-2">
                  <label className="block text-sm font-medium text-slate-700 mb-1">Comments (Optional)</label>
                  <textarea name="comments" rows={2} defaultValue={editingCase?.comments || ''} className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-blue-500 focus:border-blue-500" />
                </div>

                <div className="col-span-2">
                  <label className="block text-sm font-medium text-slate-700 mb-1">Attachments</label>
                  <ImageUpload 
                    imageUrls={modalImages} 
                    onChange={setModalImages} 
                    folder="test_cases"
                    teamId={teamId}
                    itemTitle={editingCase?.title || 'Test Case Attachments'}
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Status</label>
                  <select name="status" defaultValue={editingCase?.status || 'Untested'} className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-blue-500 focus:border-blue-500">
                    <option value="Untested">Untested</option>
                    <option value="In Progress">In Progress</option>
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

      {/* Global Attachment Viewer for Table & Modals */}
      <AttachmentViewerModal
        isOpen={activeViewer.isOpen}
        onClose={() => setActiveViewer(prev => ({ ...prev, isOpen: false }))}
        title={activeViewer.title}
        urls={activeViewer.urls}
        initialIndex={activeViewer.initialIndex}
      />

      {/* Open Defect Warning Modal */}
      {openDefectsWarning && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-lg w-full border border-amber-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="p-5 bg-amber-50/70 border-b border-amber-200 flex items-start space-x-3">
              <div className="p-2.5 bg-amber-100 rounded-lg text-amber-700 flex-shrink-0 shadow-xs">
                <AlertTriangle size={24} />
              </div>
              <div className="flex-1">
                <h3 className="text-lg font-bold text-slate-800">Open Defect Warning</h3>
                <p className="text-sm text-slate-600 mt-1">
                  You are attempting to mark <strong className="text-slate-800">{openDefectsWarning.testCase.displayId || openDefectsWarning.testCase.title}</strong> as <strong className="text-emerald-700">Passed</strong>, but it has <strong className="text-amber-800">{openDefectsWarning.openDefects.length} active defect{openDefectsWarning.openDefects.length > 1 ? 's' : ''}</strong> linked that are not yet closed:
                </p>
              </div>
            </div>

            <div className="p-5 space-y-3.5 max-h-80 overflow-y-auto">
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Linked Unresolved Defects:
              </div>
              <div className="space-y-2">
                {openDefectsWarning.openDefects.map((d: any) => (
                  <div key={d.id} className="p-3 bg-slate-50 hover:bg-slate-100/80 transition-colors rounded-lg border border-slate-200 flex items-start justify-between gap-3 text-sm">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center space-x-2">
                        <span className="font-mono text-xs font-bold text-red-700 bg-red-50 border border-red-200 px-1.5 py-0.5 rounded">
                          {d.displayId || d.id.substring(0, 8)}
                        </span>
                        <span className="font-semibold text-slate-800 truncate">{d.title}</span>
                      </div>
                      {d.description && (
                        <p className="text-xs text-slate-500 line-clamp-1 mt-1">{d.description}</p>
                      )}
                    </div>
                    <div className="flex flex-col items-end gap-1 flex-shrink-0">
                      <span className={`text-[11px] font-semibold uppercase px-2 py-0.5 rounded-full ${
                        d.status === 'Open' ? 'bg-red-100 text-red-800' :
                        d.status === 'In Progress' ? 'bg-amber-100 text-amber-800' :
                        d.status === 'Ready for Test' ? 'bg-yellow-200 text-yellow-900' :
                        d.status === 'Resolved' ? 'bg-emerald-100 text-emerald-800' :
                        'bg-slate-100 text-slate-800'
                      }`}>
                        {d.status}
                      </span>
                      <span className="text-[10px] text-slate-500 font-medium">
                        {d.severity}
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              <div className="bg-amber-50 p-3 rounded-lg border border-amber-200 text-xs text-amber-800 flex items-start space-x-2">
                <AlertCircle size={16} className="text-amber-600 flex-shrink-0 mt-0.5" />
                <span>
                  <strong>QA Best Practice:</strong> A test case should only be marked as <em>Passed</em> after all uncovered defects are verified and officially closed.
                </span>
              </div>
            </div>

            <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setOpenDefectsWarning(null)}
                className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-200 rounded-lg transition-colors"
              >
                Keep as {openDefectsWarning.testCase.status} (Cancel)
              </button>
              <button
                type="button"
                onClick={() => {
                  if (openDefectsWarning.modalPayload) {
                    updateTestCase(openDefectsWarning.testCase.id, openDefectsWarning.modalPayload);
                    setIsModalOpen(false);
                  } else {
                    updateTestCase(openDefectsWarning.testCase.id, { status: 'Passed' });
                  }
                  setToastMessage(`Marked ${openDefectsWarning.testCase.displayId || 'test case'} as Passed (Overridden)`);
                  setOpenDefectsWarning(null);
                }}
                className="px-4 py-2 text-sm font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded-lg shadow-sm transition-colors flex items-center space-x-1.5"
              >
                <CheckCircle2 size={16} />
                <span>Confirm & Mark as Passed Anyway</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-5 right-5 z-50 bg-slate-900 text-white px-4 py-3 rounded-lg shadow-xl border border-slate-700 flex items-center space-x-3 animate-in slide-in-from-bottom-5 duration-200">
          <CheckCircle2 size={18} className="text-emerald-400 flex-shrink-0" />
          <span className="text-sm font-medium">{toastMessage}</span>
          <button
            onClick={() => setToastMessage(null)}
            className="text-slate-400 hover:text-white ml-2 p-0.5 rounded transition-colors"
          >
            <X size={16} />
          </button>
        </div>
      )}
    </div>
  );
}
