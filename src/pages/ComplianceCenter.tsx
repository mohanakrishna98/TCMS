import React, { useState, useEffect, useMemo } from 'react';
import { 
  ShieldCheck, 
  Lock, 
  FileText, 
  Download, 
  CheckCircle2, 
  AlertTriangle, 
  Search, 
  Filter, 
  Eye, 
  Clock, 
  User, 
  Database, 
  RefreshCw,
  KeyRound,
  FileSpreadsheet,
  Activity,
  Layers,
  ChevronRight,
  Sparkles,
  ExternalLink,
  Sliders
} from 'lucide-react';
import { useWorkspaceRole } from '../hooks/useWorkspaceRole';
import { useSessionSecurity } from '../context/SessionSecurityContext';
import {
  fetchRecentAuditLogs, fetchAllAuditLogs, fetchSecurityStatus, exportAuditLogsToCSV, exportAuditEvidence,
  logAppEvent, AuditLogEntry, RECENT_LIMIT,
} from '../lib/auditLogger';

export default function ComplianceCenter() {
  const { ownedTeams } = useWorkspaceRole();
  const { inactivityTimeoutMinutes, setInactivityTimeoutMinutes, lockNow } = useSessionSecurity();

  const [activeTab, setActiveTab] = useState<'standards' | 'audit' | 'policies' | 'rbac'>('standards');
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [logError, setLogError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [selectedLog, setSelectedLog] = useState<AuditLogEntry | null>(null);

  // Filters for Audit Log
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedSeverity, setSelectedSeverity] = useState<string>('all');

  // Automated Security Scan state
  const [isScanning, setIsScanning] = useState(false);
  const [lastScanResult, setLastScanResult] = useState<{
    timestamp: string;
    checks: { title: string; passed: boolean; note: string }[];
  } | null>(null);

  useEffect(() => {
    loadLogs();
  }, []);

  const loadLogs = async () => {
    setLoadingLogs(true);
    try {
      setAuditLogs(await fetchRecentAuditLogs());
      setLogError(null);
    } catch (e: any) {
      setLogError(e.message);
    } finally {
      setLoadingLogs(false);
    }
  };

  const handleExport = async (format: 'csv' | 'evidence') => {
    setExporting(true);
    try {
      const logs = await fetchAllAuditLogs();
      if (format === 'csv') exportAuditLogsToCSV(logs);
      else exportAuditEvidence(logs, await fetchSecurityStatus());
      await logAppEvent('COMPLIANCE_AUDIT_LOG_EXPORTED', 'compliance', 'info', { format, entries: logs.length });
      loadLogs();
    } catch (e: any) {
      alert('Could not export the audit log: ' + e.message);
    } finally {
      setExporting(false);
    }
  };

  const handleRunSecurityScan = async () => {
    setIsScanning(true);
    try {
      const status = await fetchSecurityStatus();
      const checks = [
        {
          title: 'Audit log is intact',
          passed: status.log.valid,
          note: status.log.valid
            ? `SHA-256 hashes of all ${status.log.checked} entries match.`
            : `Entry ${status.log.firstProblem} or the one before it was changed or removed.`
        },
        {
          title: 'Audit log is locked',
          passed: status.logLocked,
          note: status.logLocked ? 'The database refuses to change or delete entries.' : 'The protection against changes has been switched off.'
        },
        {
          title: 'All changes are recorded',
          passed: status.tablesNotRecorded.length === 0,
          note: status.tablesNotRecorded.length ? `Not recorded: ${status.tablesNotRecorded.join(', ')}` : 'Every data table writes to the audit log.'
        },
        {
          title: 'Access rules are on',
          passed: status.tablesWithoutRules.length === 0,
          note: status.tablesWithoutRules.length ? `No access rules on: ${status.tablesWithoutRules.join(', ')}` : 'Every table has row-level security switched on.'
        },
        {
          title: 'Two-step sign-in is enforced',
          passed: status.tablesWithoutTwoStep?.length === 0,
          note: !status.tablesWithoutTwoStep
            ? 'Run 09_two_step_sign_in.sql in the Supabase SQL Editor.'
            : status.tablesWithoutTwoStep.length
              ? `Not protected: ${status.tablesWithoutTwoStep.join(', ')}. Run 09_two_step_sign_in.sql again.`
              : 'For people who use it, the database refuses all data until the code is entered.'
        },
        {
          title: 'Encrypted connection',
          passed: window.location.protocol === 'https:',
          note: window.location.protocol === 'https:' ? 'This page is loaded over HTTPS.' : 'This page is not loaded over HTTPS.'
        },
        {
          title: 'Inactivity lock',
          passed: inactivityTimeoutMinutes <= 15,
          note: `Locks after ${inactivityTimeoutMinutes} minutes on this device. 15 minutes or less is recommended.`
        }
      ];
      setLastScanResult({ timestamp: new Date().toISOString(), checks });
      setActiveTab('standards');
      await logAppEvent('COMPLIANCE_CHECK_RUN', 'compliance', checks.every(c => c.passed) ? 'info' : 'warn', {
        passed: checks.filter(c => c.passed).length,
        failed: checks.filter(c => !c.passed).map(c => c.title)
      });
      loadLogs();
    } catch (e: any) {
      alert('Could not run the security check: ' + e.message);
    } finally {
      setIsScanning(false);
    }
  };

  // Filtered Audit Logs
  const filteredLogs = useMemo(() => {
    return auditLogs.filter(log => {
      if (selectedCategory !== 'all' && log.category !== selectedCategory) return false;
      if (selectedSeverity !== 'all' && log.severity !== selectedSeverity) return false;
      if (searchTerm) {
        const query = searchTerm.toLowerCase();
        const matchAction = `${log.action} ${JSON.stringify(log.details)}`.toLowerCase().includes(query);
        const matchEmail = (log.actorEmail || '').toLowerCase().includes(query);
        const matchResource = (log.resourceType || '').toLowerCase().includes(query);
        const matchId = log.id.toLowerCase().includes(query);
        if (!matchAction && !matchEmail && !matchResource && !matchId) return false;
      }
      return true;
    });
  }, [auditLogs, selectedCategory, selectedSeverity, searchTerm]);

  return (
    <div className="space-y-6 pb-12">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-blue-950 rounded-2xl p-6 md:p-8 text-white shadow-xl relative overflow-hidden border border-slate-700/60">
        <div className="absolute right-0 top-0 w-96 h-96 bg-blue-500/10 rounded-full blur-3xl pointer-events-none" />
        
        <div className="relative z-10 flex flex-col md:flex-row md:items-center md:justify-between gap-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-500/20 text-blue-300 text-xs font-semibold tracking-wide border border-blue-400/30">
              <ShieldCheck size={14} className="text-emerald-400" />
              <span>Security controls and audit log</span>
            </div>
            <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight">
              Security & Compliance Center
            </h1>
            <p className="text-sm md:text-base text-slate-300 max-w-2xl">
              See who changed what, check that the audit log is intact, and export evidence for an auditor.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={handleRunSecurityScan}
              disabled={isScanning}
              className="flex items-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-500 active:bg-blue-700 text-white text-sm font-medium rounded-xl transition-all shadow-md cursor-pointer disabled:opacity-50"
            >
              <RefreshCw size={16} className={isScanning ? 'animate-spin' : ''} />
              {isScanning ? 'Checking...' : 'Run Security Check'}
            </button>

            <button
              onClick={() => handleExport('csv')}
              disabled={exporting}
              className="flex items-center gap-2 px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm font-medium rounded-xl border border-slate-700 transition-all cursor-pointer"
            >
              <Download size={16} />
              Export CSV
            </button>
          </div>
        </div>

        <p className="relative z-10 mt-6 pt-5 border-t border-slate-700/60 text-sm text-slate-300">
          These controls support your own compliance work. QA Buddy itself is not certified under any security standard.
        </p>
      </div>

      {/* Tabs Navigation */}
      <div className="flex border-b border-slate-200 bg-white rounded-xl shadow-xs px-2 pt-2 gap-2">
        <button
          onClick={() => setActiveTab('standards')}
          className={`px-4 py-3 text-sm font-semibold border-b-2 flex items-center gap-2 cursor-pointer transition-colors ${
            activeTab === 'standards'
              ? 'border-blue-600 text-blue-600'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          <ShieldCheck size={18} />
          Standards & Evidence
        </button>

        <button
          onClick={() => setActiveTab('audit')}
          className={`px-4 py-3 text-sm font-semibold border-b-2 flex items-center gap-2 cursor-pointer transition-colors ${
            activeTab === 'audit'
              ? 'border-blue-600 text-blue-600'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          <Activity size={18} />
          Audit Trail Explorer
          <span className="ml-1 text-xs px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-bold">
            {auditLogs.length}
          </span>
        </button>

        <button
          onClick={() => setActiveTab('policies')}
          className={`px-4 py-3 text-sm font-semibold border-b-2 flex items-center gap-2 cursor-pointer transition-colors ${
            activeTab === 'policies'
              ? 'border-blue-600 text-blue-600'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          <Sliders size={18} />
          Session & Access Policies
        </button>

        <button
          onClick={() => setActiveTab('rbac')}
          className={`px-4 py-3 text-sm font-semibold border-b-2 flex items-center gap-2 cursor-pointer transition-colors ${
            activeTab === 'rbac'
              ? 'border-blue-600 text-blue-600'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          <Layers size={18} />
          RBAC Matrix
        </button>
      </div>

      {/* Tab 1: Standards & Evidence */}
      {activeTab === 'standards' && (
        <div className="space-y-6">
          {lastScanResult && (() => {
            const failed = lastScanResult.checks.filter(c => !c.passed).length;
            return (
              <div className={`border rounded-2xl p-6 ${failed ? 'bg-amber-50 border-amber-200' : 'bg-emerald-50 border-emerald-200'}`}>
                <h3 className="text-base font-bold text-slate-900">
                  {failed ? `${failed} of ${lastScanResult.checks.length} checks need attention` : `All ${lastScanResult.checks.length} checks passed`}
                </h3>
                <p className="text-xs text-slate-600">Checked at {new Date(lastScanResult.timestamp).toLocaleTimeString()}</p>
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 mt-4">
                  {lastScanResult.checks.map(c => (
                    <div key={c.title} className="bg-white/80 rounded-xl p-3.5 border border-slate-200 flex items-start gap-3">
                      {c.passed
                        ? <CheckCircle2 size={16} className="text-emerald-600 flex-shrink-0 mt-0.5" />
                        : <AlertTriangle size={16} className="text-amber-600 flex-shrink-0 mt-0.5" />}
                      <div>
                        <div className="text-sm font-bold text-slate-800">{c.title}</div>
                        <div className="text-xs text-slate-600">{c.note}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })()}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs flex flex-col gap-4">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-extrabold text-[11px] border border-blue-100">
                  <ShieldCheck size={22} />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900">Access and Audit Controls</h3>
                  <p className="text-xs text-slate-500">Who can get in, and what gets recorded</p>
                </div>
              </div>
              <div className="space-y-2.5 text-xs pt-2 border-t border-slate-100 flex-1">
                <div className="flex items-start justify-between gap-4 py-1 border-b border-slate-50">
                  <span className="font-medium text-slate-700">Access control</span>
                  <span className="text-right text-slate-600">Password sign-in, access rules in the database, inactivity lock</span>
                </div>
                <div className="flex items-start justify-between gap-4 py-1 border-b border-slate-50">
                  <span className="font-medium text-slate-700">Role-based access</span>
                  <span className="text-right text-slate-600">Owner, Member, Viewer and custom roles in each workspace</span>
                </div>
                <div className="flex items-start justify-between gap-4 py-1 border-b border-slate-50">
                  <span className="font-medium text-slate-700">Monitoring</span>
                  <span className="text-right text-slate-600">Audit log protected with SHA-256</span>
                </div>
                <div className="flex items-start justify-between gap-4 py-1 border-b border-slate-50">
                  <span className="font-medium text-slate-700">Change tracking</span>
                  <span className="text-right text-slate-600">Every change recorded with person and time</span>
                </div>
              </div>
              <button onClick={() => handleExport('evidence')} disabled={exporting} className="w-full py-2 bg-slate-50 hover:bg-slate-100 text-slate-700 font-medium rounded-xl text-xs flex items-center justify-center gap-2 border border-slate-200 transition-colors cursor-pointer">
                <Download size={14} /> Download evidence (JSON)
              </button>
            </div>

            <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs flex flex-col gap-4">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center font-extrabold text-[11px] border border-purple-100">
                  <Lock size={22} />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900">Data Protection</h3>
                  <p className="text-xs text-slate-500">How your data and the audit log are protected</p>
                </div>
              </div>
              <div className="space-y-2.5 text-xs pt-2 border-t border-slate-100 flex-1">
                <div className="flex items-start justify-between gap-4 py-1 border-b border-slate-50">
                  <span className="font-medium text-slate-700">Workspace separation</span>
                  <span className="text-right text-slate-600">People only see the workspaces they belong to</span>
                </div>
                <div className="flex items-start justify-between gap-4 py-1 border-b border-slate-50">
                  <span className="font-medium text-slate-700">Secure sign-in</span>
                  <span className="text-right text-slate-600">Password sign-in and inactivity lock</span>
                </div>
                <div className="flex items-start justify-between gap-4 py-1 border-b border-slate-50">
                  <span className="font-medium text-slate-700">Locked audit log</span>
                  <span className="text-right text-slate-600">Entries cannot be changed or deleted in the app</span>
                </div>
                <div className="flex items-start justify-between gap-4 py-1 border-b border-slate-50">
                  <span className="font-medium text-slate-700">Cryptography</span>
                  <span className="text-right text-slate-600">HTTPS, and SHA-256 on the audit log</span>
                </div>
              </div>
              <button onClick={() => handleExport('csv')} disabled={exporting} className="w-full py-2 bg-slate-50 hover:bg-slate-100 text-slate-700 font-medium rounded-xl text-xs flex items-center justify-center gap-2 border border-slate-200 transition-colors cursor-pointer">
                <Download size={14} /> Download audit log (CSV)
              </button>
            </div>

            <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs flex flex-col gap-4">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center font-extrabold text-[11px] border border-indigo-100">
                  GDPR
                </div>
                <div>
                  <h3 className="font-bold text-slate-900">GDPR</h3>
                  <p className="text-xs text-slate-500">Tools for handling personal data requests</p>
                </div>
              </div>
              <div className="space-y-2.5 text-xs pt-2 border-t border-slate-100 flex-1">
                <div className="flex items-start justify-between gap-4 py-1 border-b border-slate-50">
                  <span className="font-medium text-slate-700">Art. 15 Access</span>
                  <span className="text-right text-slate-600">Your details are on the Profile page</span>
                </div>
                <div className="flex items-start justify-between gap-4 py-1 border-b border-slate-50">
                  <span className="font-medium text-slate-700">Art. 17 Erasure</span>
                  <span className="text-right text-slate-600">Delete your account on the Profile page</span>
                </div>
                <div className="flex items-start justify-between gap-4 py-1 border-b border-slate-50">
                  <span className="font-medium text-slate-700">Art. 20 Portability</span>
                  <span className="text-right text-slate-600">Download your data as JSON</span>
                </div>
                <div className="flex items-start justify-between gap-4 py-1 border-b border-slate-50">
                  <span className="font-medium text-slate-700">Art. 32 Security</span>
                  <span className="text-right text-slate-600">Access rules, encryption and audit log</span>
                </div>
              </div>
              <a href="/profile" className="w-full py-2 bg-slate-50 hover:bg-slate-100 text-slate-700 font-medium rounded-xl text-xs flex items-center justify-center gap-2 border border-slate-200 transition-colors cursor-pointer">
                <User size={14} /> Open Profile
              </a>
            </div>

            <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs flex flex-col gap-4">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center font-extrabold text-[11px] border border-amber-100">
                  OWASP
                </div>
                <div>
                  <h3 className="font-bold text-slate-900">OWASP Top 10</h3>
                  <p className="text-xs text-slate-500">Protections against common web risks</p>
                </div>
              </div>
              <div className="space-y-2.5 text-xs pt-2 border-t border-slate-100 flex-1">
                <div className="flex items-start justify-between gap-4 py-1 border-b border-slate-50">
                  <span className="font-medium text-slate-700">A01 Broken access control</span>
                  <span className="text-right text-slate-600">Roles enforced by the database, not only the screen</span>
                </div>
                <div className="flex items-start justify-between gap-4 py-1 border-b border-slate-50">
                  <span className="font-medium text-slate-700">A03 Injection</span>
                  <span className="text-right text-slate-600">Dangerous tags removed from text you enter</span>
                </div>
                <div className="flex items-start justify-between gap-4 py-1 border-b border-slate-50">
                  <span className="font-medium text-slate-700">A07 Authentication</span>
                  <span className="text-right text-slate-600">Inactivity lock and limited unlock attempts</span>
                </div>
                <div className="flex items-start justify-between gap-4 py-1 border-b border-slate-50">
                  <span className="font-medium text-slate-700">A09 Logging</span>
                  <span className="text-right text-slate-600">Changes, sign-ins and failed unlocks recorded</span>
                </div>
              </div>
              <button onClick={lockNow} className="w-full py-2 bg-slate-50 hover:bg-slate-100 text-slate-700 font-medium rounded-xl text-xs flex items-center justify-center gap-2 border border-slate-200 transition-colors cursor-pointer">
                <Lock size={14} /> Test the lock screen
              </button>
            </div>

          </div>
        </div>
      )}

      {/* Tab 2: Audit Trail Explorer */}
      {activeTab === 'audit' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          {/* Filter Bar */}
          <div className="p-4 md:p-6 border-b border-slate-200 flex flex-col md:flex-row gap-4 items-center justify-between bg-slate-50/50">
            <div className="relative w-full md:w-80">
              <Search size={16} className="absolute left-3 top-3 text-slate-400" />
              <input
                type="text"
                placeholder="Search audit actions, actors, resources..."
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-4 py-2 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                <Filter size={14} />
                Category:
              </div>
              <select
                value={selectedCategory}
                onChange={e => setSelectedCategory(e.target.value)}
                className="px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="all">All Categories</option>
                <option value="authentication">Authentication</option>
                <option value="access_control">Access Control</option>
                <option value="data_mutation">Data Mutation</option>
                <option value="compliance">Compliance</option>
                <option value="security_policy">Security Policy</option>
              </select>

              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 ml-2">
                Severity:
              </div>
              <select
                value={selectedSeverity}
                onChange={e => setSelectedSeverity(e.target.value)}
                className="px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="all">All Severities</option>
                <option value="info">Info</option>
                <option value="warn">Warning</option>
                <option value="critical">Critical</option>
              </select>

              <button
                onClick={loadLogs}
                disabled={loadingLogs}
                className="p-2 text-slate-500 hover:text-slate-800 bg-white border border-slate-200 rounded-lg cursor-pointer"
                title="Refresh Audit Trail"
              >
                <RefreshCw size={14} className={loadingLogs ? 'animate-spin' : ''} />
              </button>
            </div>
          </div>

          {logError && (
            <div className="m-4 p-3 rounded-xl bg-amber-50 border border-amber-200 text-sm text-amber-900">{logError}</div>
          )}
          <p className="px-4 md:px-6 py-3 text-xs text-slate-500 border-b border-slate-100">
            {ownedTeams.length > 0
              ? 'Shows your own activity and everything in the workspaces you own.'
              : 'Shows your own activity. Workspace owners see everything in their workspace.'}
            {auditLogs.length === RECENT_LIMIT && ` Only the newest ${RECENT_LIMIT} entries are listed here. Exports contain all of them.`}
          </p>

          {/* Audit Logs Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-100/70 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider">
                  <th className="py-3 px-4">Timestamp</th>
                  <th className="py-3 px-4">Action</th>
                  <th className="py-3 px-4">Actor</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Severity</th>
                  <th className="py-3 px-4">Target Resource</th>
                  <th className="py-3 px-4 text-right">Evidence</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredLogs.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="text-center py-12 text-slate-500">
                      {logError ? 'The audit log could not be loaded.' : loadingLogs ? 'Loading...' : 'No entries match.'}
                    </td>
                  </tr>
                ) : (
                  filteredLogs.map(log => {
                    const severityColors = {
                      info: 'bg-blue-50 text-blue-700 border-blue-200',
                      warn: 'bg-amber-50 text-amber-700 border-amber-200',
                      critical: 'bg-red-50 text-red-700 border-red-200'
                    };

                    return (
                      <tr key={log.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-3 px-4 whitespace-nowrap text-slate-500 font-mono text-[11px]">
                          {new Date(log.createdAt).toLocaleString()}
                        </td>
                        <td className="py-3 px-4 font-mono font-semibold text-slate-800">
                          {log.action}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-medium text-slate-800 truncate max-w-[140px]">
                            {log.actorEmail || log.actorId || 'System'}
                          </div>
                          <div className="text-[10px] text-slate-400 capitalize">{log.actorRole || ''}</div>
                        </td>
                        <td className="py-3 px-4">
                          <span className="capitalize px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-medium">
                            {log.category.replace('_', ' ')}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          <span className={`uppercase text-[10px] font-bold px-2 py-0.5 rounded border ${severityColors[log.severity]}`}>
                            {log.severity}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-slate-600 truncate max-w-[140px]">
                          <span className="font-semibold text-slate-700">{log.resourceType}</span>
                          {(log.details.displayId || log.details.name || log.details.email) && (
                            <span className="text-slate-400 ml-1">{log.details.displayId || log.details.name || log.details.email}</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            onClick={() => setSelectedLog(log)}
                            className="px-2.5 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium text-xs transition-colors inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Eye size={12} /> Details
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 3: Session & Access Policies */}
      {activeTab === 'policies' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs space-y-6">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold">
                <Lock size={20} />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">Session Inactivity Lock</h3>
                <p className="text-xs text-slate-500">Prevents shoulder-surfing and unauthorized physical workstation access.</p>
              </div>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">
                  Inactivity Timeout Threshold
                </label>
                <select
                  value={inactivityTimeoutMinutes}
                  onChange={(e) => setInactivityTimeoutMinutes(parseInt(e.target.value, 10))}
                  className="w-full px-4 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value={5}>5 minutes</option>
                  <option value={15}>15 minutes (recommended)</option>
                  <option value={30}>30 minutes</option>
                  <option value={60}>60 minutes</option>
                </select>
                <p className="mt-1.5 text-xs text-slate-500">
                  When no user input (mouse, keyboard, scroll) is detected for this duration, the application screen blurs and requests authentication to resume.
                </p>
              </div>

              <div className="pt-2 flex items-center justify-between border-t border-slate-100">
                <span className="text-xs text-slate-600 font-medium">Verify Lock Screen Behavior</span>
                <button
                  onClick={lockNow}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl flex items-center gap-2 cursor-pointer shadow-xs"
                >
                  <Lock size={14} /> Test Lock Screen Now
                </button>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs space-y-6">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold">
                <ShieldCheck size={20} />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">Cryptographic & Transit Controls</h3>
                <p className="text-xs text-slate-500">Encryption standards and cryptographic protections.</p>
              </div>
            </div>

            <div className="space-y-3 text-xs text-slate-600">
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-100 flex items-center justify-between">
                <div>
                  <div className="font-semibold text-slate-800">Transport Layer Security (TLS)</div>
                  <div className="text-slate-500">The site and the database are only reached over HTTPS</div>
                </div>
                <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold text-[10px]">Active</span>
              </div>

              <div className="p-3 bg-slate-50 rounded-xl border border-slate-100 flex items-center justify-between">
                <div>
                  <div className="font-semibold text-slate-800">Data At Rest Encryption</div>
                  <div className="text-slate-500">Supabase encrypts stored data with AES-256</div>
                </div>
                <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold text-[10px]">Active</span>
              </div>

              <div className="p-3 bg-slate-50 rounded-xl border border-slate-100 flex items-center justify-between">
                <div>
                  <div className="font-semibold text-slate-800">No secret keys in the app</div>
                  <div className="text-slate-500">The app only uses the public key, so the database rules decide access</div>
                </div>
                <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold text-[10px]">Active</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab 4: RBAC Matrix */}
      {activeTab === 'rbac' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 space-y-6">
          <div>
            <h3 className="text-lg font-bold text-slate-900">Role-Based Access Control (RBAC) Matrix</h3>
            <p className="text-xs text-slate-500">
              What each role can do in a workspace. Custom roles work like Member, limited by the permissions set for them in Settings.
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border border-slate-200 rounded-xl overflow-hidden">
              <thead>
                <tr className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
                  <th className="py-3 px-4">Capability / Permission</th>
                  <th className="py-3 px-4 text-center text-blue-700 bg-blue-50/50">Owner</th>
                  <th className="py-3 px-4 text-center text-slate-700">Member</th>
                  <th className="py-3 px-4 text-center text-slate-700">Viewer</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {[
                  { name: 'Change settings and custom roles', owner: true, member: false, viewer: false },
                  { name: 'Invite, remove and change the role of members', owner: true, member: false, viewer: false },
                  { name: 'Rename, archive or delete the workspace', owner: true, member: false, viewer: false },
                  { name: 'Create, edit and delete projects and releases', owner: true, member: true, viewer: false },
                  { name: 'Create, edit and delete test cases and defects', owner: true, member: true, viewer: false },
                  { name: 'Edit test plans', owner: true, member: true, viewer: false },
                  { name: 'View projects, test cases and defects', owner: true, member: true, viewer: true },
                  { name: 'Export test cases and defects', owner: true, member: true, viewer: true },
                  { name: 'Download your own data', owner: true, member: true, viewer: true },
                ].map((row, idx) => (
                  <tr key={idx} className="hover:bg-slate-50 transition-colors">
                    <td className="py-3 px-4 font-medium text-slate-800">{row.name}</td>
                    <td className="py-3 px-4 text-center bg-blue-50/20">
                      {row.owner ? <CheckCircle2 size={16} className="text-blue-600 inline" /> : <span className="text-slate-300">-</span>}
                    </td>
                    <td className="py-3 px-4 text-center">
                      {row.member ? <CheckCircle2 size={16} className="text-emerald-600 inline" /> : <span className="text-slate-300">-</span>}
                    </td>
                    <td className="py-3 px-4 text-center">
                      {row.viewer ? <CheckCircle2 size={16} className="text-emerald-600 inline" /> : <span className="text-slate-300">-</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Log Detail Inspector Modal */}
      {selectedLog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 animate-in fade-in duration-200">
          <div className="w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
            <div className="p-6 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center font-bold">
                  <FileText size={20} />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-base">Audit Event Inspector</h3>
                  <p className="text-xs text-slate-500 font-mono">{selectedLog.id}</p>
                </div>
              </div>
              <button
                onClick={() => setSelectedLog(null)}
                className="text-slate-400 hover:text-slate-600 p-2 rounded-lg cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="p-6 space-y-4 max-h-[70vh] overflow-y-auto text-xs">
              <div className="grid grid-cols-2 gap-4">
                <div className="bg-slate-50 p-3 rounded-xl">
                  <div className="text-slate-500 font-semibold mb-1">Timestamp</div>
                  <div className="font-mono text-slate-800">{new Date(selectedLog.createdAt).toISOString()}</div>
                </div>
                <div className="bg-slate-50 p-3 rounded-xl">
                  <div className="text-slate-500 font-semibold mb-1">Action Code</div>
                  <div className="font-mono font-bold text-blue-600">{selectedLog.action}</div>
                </div>
                <div className="bg-slate-50 p-3 rounded-xl">
                  <div className="text-slate-500 font-semibold mb-1">Actor Email</div>
                  <div className="text-slate-800 font-medium">{selectedLog.actorEmail || 'System'}</div>
                  <div className="text-[10px] text-slate-400 font-mono">UID: {selectedLog.actorId}</div>
                </div>
                <div className="bg-slate-50 p-3 rounded-xl">
                  <div className="text-slate-500 font-semibold mb-1">Classification</div>
                  <div className="text-slate-800 capitalize font-medium">{selectedLog.category} ({selectedLog.severity})</div>
                </div>
              </div>

              <div>
                <div className="text-slate-700 font-semibold mb-1.5">Recorded by</div>
                <div className="p-3 bg-slate-50 rounded-xl font-mono text-[11px] text-slate-600 break-all">
                  {selectedLog.source === 'database' ? 'Database' : `App: ${selectedLog.userAgent || 'unknown browser'}`}
                </div>
              </div>

              <div>
                <div className="text-slate-700 font-semibold mb-1.5">Details</div>
                <pre className="p-4 bg-slate-900 text-slate-100 rounded-xl font-mono text-[11px] overflow-x-auto">
                  {JSON.stringify(selectedLog.details, null, 2)}
                </pre>
              </div>

              <div>
                <div className="text-slate-700 font-semibold mb-1.5">SHA-256 (entry {selectedLog.seq})</div>
                <div className="p-3 bg-slate-50 rounded-xl font-mono text-[11px] text-slate-600 break-all space-y-1">
                  <div>This entry: {selectedLog.hash}</div>
                  <div>Previous: {selectedLog.prevHash || 'none, this is the first entry'}</div>
                </div>
              </div>
            </div>

            <div className="p-4 bg-slate-50 border-t border-slate-200 flex justify-end">
              <button
                onClick={() => setSelectedLog(null)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white font-medium rounded-xl text-xs cursor-pointer"
              >
                Close Inspector
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
