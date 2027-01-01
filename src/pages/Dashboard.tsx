import React, { useState, useEffect, useMemo } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { useQA } from '../context/QAContext';
import { useWorkspaceRole } from '../hooks/useWorkspaceRole';
import { useWorkspace } from '../context/WorkspaceContext';
import { PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer, Legend } from 'recharts';
import { 
  CheckCircle2, 
  XCircle, 
  AlertTriangle, 
  ListTodo, 
  ShieldAlert, 
  Filter, 
  Layers, 
  Folder, 
  Rocket, 
  RotateCcw, 
  ChevronRight, 
  SlidersHorizontal,
  ExternalLink,
  Info,
  X
} from 'lucide-react';

export default function Dashboard() {
  const { testCases, defects, releases, projects, updateRelease } = useQA();
  const { teams } = useWorkspace();
  const { releaseId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  
  const { canEdit, viewTestCases: canViewTestCases, viewDefects: canViewDefects } = useWorkspaceRole(releaseId);

  // Filter states - Default to 'all'
  const [selectedWorkspaceId, setSelectedWorkspaceId] = useState<string>('all');
  const [selectedProjectId, setSelectedProjectId] = useState<string>('all');
  const [selectedReleaseId, setSelectedReleaseId] = useState<string>('all');

  const [isEditingPlan, setIsEditingPlan] = useState(false);
  const [planText, setPlanText] = useState('');
  const [kpiAlertMessage, setKpiAlertMessage] = useState<string | null>(null);

  const isReleaseView = Boolean(releaseId);

  useEffect(() => {
    setKpiAlertMessage(null);
  }, [releaseId]);

  useEffect(() => {
    if (!kpiAlertMessage) return;
    const timer = setTimeout(() => setKpiAlertMessage(null), 4000);
    return () => clearTimeout(timer);
  }, [kpiAlertMessage]);

  // When on the Main Dashboard, guarantee it always defaults to all workspaces,
  // projects, and releases whenever moving to or from different screens.
  useEffect(() => {
    if (!releaseId) {
      setSelectedWorkspaceId('all');
      setSelectedProjectId('all');
      setSelectedReleaseId('all');
    }
  }, [releaseId, location.pathname, location.key]);

  // Available Workspaces (non-archived)
  const availableWorkspaces = useMemo(() => {
    return (teams || []).filter(t => !t.isArchived);
  }, [teams]);

  // Check if unassigned projects exist
  const hasUnassignedProjects = useMemo(() => {
    return projects.some(p => !p.teamId && !p.isArchived);
  }, [projects]);

  // Available Projects based on selected Workspace
  const availableProjects = useMemo(() => {
    const nonArchived = projects.filter(p => !p.isArchived);
    if (selectedWorkspaceId === 'all') {
      return nonArchived;
    }
    if (selectedWorkspaceId === 'unassigned') {
      return nonArchived.filter(p => !p.teamId);
    }
    return nonArchived.filter(p => p.teamId === selectedWorkspaceId);
  }, [projects, selectedWorkspaceId]);

  // Available Releases based on selected Project / Workspace
  const availableReleases = useMemo(() => {
    const nonArchived = releases.filter(r => !r.isArchived);
    if (selectedProjectId !== 'all') {
      return nonArchived.filter(r => r.projectId === selectedProjectId);
    }
    if (selectedWorkspaceId !== 'all') {
      const allowedProjectIds = new Set(availableProjects.map(p => p.id));
      return nonArchived.filter(r => allowedProjectIds.has(r.projectId));
    }
    return nonArchived;
  }, [releases, selectedProjectId, selectedWorkspaceId, availableProjects]);

  // Workspace change handler
  const handleWorkspaceChange = (workspaceId: string) => {
    setSelectedWorkspaceId(workspaceId);
    
    // Validate if current project is still applicable
    if (workspaceId !== 'all' && selectedProjectId !== 'all') {
      const currentProj = projects.find(p => p.id === selectedProjectId);
      const isStillValid = workspaceId === 'unassigned' 
        ? !currentProj?.teamId 
        : currentProj?.teamId === workspaceId;

      if (!isStillValid) {
        setSelectedProjectId('all');
        setSelectedReleaseId('all');
      }
    }
  };

  // Project change handler
  const handleProjectChange = (projectId: string) => {
    setSelectedProjectId(projectId);
    
    if (projectId !== 'all') {
      const proj = projects.find(p => p.id === projectId);
      // Align workspace filter with chosen project if mismatched
      if (proj) {
        const expectedWorkspace = proj.teamId || 'unassigned';
        if (selectedWorkspaceId !== 'all' && selectedWorkspaceId !== expectedWorkspace) {
          setSelectedWorkspaceId(expectedWorkspace);
        }
      }
      // Check if current release is still in this project
      if (selectedReleaseId !== 'all') {
        const rel = releases.find(r => r.id === selectedReleaseId);
        if (rel?.projectId !== projectId) {
          setSelectedReleaseId('all');
        }
      }
    }
  };

  // Release change handler
  const handleReleaseChange = (relId: string) => {
    setSelectedReleaseId(relId);
    
    if (relId !== 'all') {
      const rel = releases.find(r => r.id === relId);
      if (rel) {
        setSelectedProjectId(rel.projectId);
        const proj = projects.find(p => p.id === rel.projectId);
        if (proj) {
          const expectedWorkspace = proj.teamId || 'unassigned';
          if (selectedWorkspaceId !== 'all' && selectedWorkspaceId !== expectedWorkspace) {
            setSelectedWorkspaceId(expectedWorkspace);
          }
        }
      }
    }
  };

  // Reset all filters to default ('all')
  const handleResetFilters = () => {
    setSelectedWorkspaceId('all');
    setSelectedProjectId('all');
    setSelectedReleaseId('all');
  };

  const isFiltered = !isReleaseView && (selectedWorkspaceId !== 'all' || selectedProjectId !== 'all' || selectedReleaseId !== 'all');

  // Calculate in-scope releases
  const inScopeReleaseIds = useMemo(() => {
    if (isReleaseView && releaseId) {
      return new Set([releaseId]);
    }
    if (selectedReleaseId !== 'all') {
      return new Set([selectedReleaseId]);
    }
    return new Set(availableReleases.map(r => r.id));
  }, [isReleaseView, releaseId, selectedReleaseId, availableReleases]);

  // Filter test cases & defects according to the in-scope releases
  const activeTestCases = useMemo(() => {
    if (isReleaseView && releaseId) {
      return testCases.filter(tc => tc.releaseId === releaseId);
    }
    if (selectedWorkspaceId === 'all' && selectedProjectId === 'all' && selectedReleaseId === 'all') {
      // By default show all test cases matching non-archived projects/releases
      const nonArchivedRelIds = new Set(releases.filter(r => !r.isArchived).map(r => r.id));
      return testCases.filter(tc => nonArchivedRelIds.has(tc.releaseId));
    }
    return testCases.filter(tc => inScopeReleaseIds.has(tc.releaseId));
  }, [isReleaseView, releaseId, testCases, releases, selectedWorkspaceId, selectedProjectId, selectedReleaseId, inScopeReleaseIds]);

  const activeDefects = useMemo(() => {
    if (isReleaseView && releaseId) {
      return defects.filter(d => d.releaseId === releaseId);
    }
    if (selectedWorkspaceId === 'all' && selectedProjectId === 'all' && selectedReleaseId === 'all') {
      const nonArchivedRelIds = new Set(releases.filter(r => !r.isArchived).map(r => r.id));
      return defects.filter(d => nonArchivedRelIds.has(d.releaseId));
    }
    return defects.filter(d => inScopeReleaseIds.has(d.releaseId));
  }, [isReleaseView, releaseId, defects, releases, selectedWorkspaceId, selectedProjectId, selectedReleaseId, inScopeReleaseIds]);

  // Current release document
  const currentRelease = useMemo(() => {
    if (isReleaseView && releaseId) {
      return releases.find(r => r.id === releaseId) || null;
    }
    if (selectedReleaseId !== 'all') {
      return releases.find(r => r.id === selectedReleaseId) || null;
    }
    return null;
  }, [isReleaseView, releaseId, selectedReleaseId, releases]);

  const currentProject = useMemo(() => {
    if (!currentRelease) return null;
    return projects.find(p => p.id === currentRelease.projectId) || null;
  }, [currentRelease, projects]);

  const currentWorkspace = useMemo(() => {
    if (!currentProject?.teamId) return null;
    return (teams || []).find(t => t.id === currentProject.teamId) || null;
  }, [currentProject, teams]);

  // Sync plan text when release changes
  useEffect(() => {
    if (currentRelease) {
      setPlanText(currentRelease.testPlan || '');
    }
  }, [currentRelease]);

  const handleSavePlan = () => {
    if (currentRelease) {
      updateRelease(currentRelease.id, { testPlan: planText });
      setIsEditingPlan(false);
    }
  };

  // Header display info for global dashboard
  const headerInfo = useMemo(() => {
    if (selectedReleaseId !== 'all') {
      const rel = releases.find(r => r.id === selectedReleaseId);
      const proj = projects.find(p => p.id === rel?.projectId);
      return {
        title: `${rel?.name || 'Release'} Overview`,
        subtitle: `Filtered view for release "${rel?.name}" under project "${proj?.name || 'Unknown'}"`,
      };
    }
    if (selectedProjectId !== 'all') {
      const proj = projects.find(p => p.id === selectedProjectId);
      return {
        title: `${proj?.name || 'Project'} Overview`,
        subtitle: `Aggregated metrics across all releases in "${proj?.name}"`,
      };
    }
    if (selectedWorkspaceId !== 'all') {
      const wsName = selectedWorkspaceId === 'unassigned' 
        ? 'Unassigned Projects' 
        : teams.find(t => t.id === selectedWorkspaceId)?.name || 'Workspace';
      return {
        title: `${wsName} Overview`,
        subtitle: `Aggregated metrics across all projects and releases in "${wsName}"`,
      };
    }
    return {
      title: null, // the top bar already says Dashboard
      subtitle: 'Comprehensive overview across all workspaces, projects, and releases.',
    };
  }, [selectedWorkspaceId, selectedProjectId, selectedReleaseId, releases, projects, teams]);

  // Stats calculation
  const totalCases = activeTestCases.length;
  const passedCases = activeTestCases.filter(tc => tc.status === 'Passed').length;
  const failedCases = activeTestCases.filter(tc => tc.status === 'Failed').length;
  const blockedCases = activeTestCases.filter(tc => tc.status === 'Blocked').length;
  const untestedCases = activeTestCases.filter(tc => tc.status === 'Untested').length;
  const inProgressCases = activeTestCases.filter(tc => tc.status === 'In Progress').length;
  
  const passRate = totalCases > 0 ? Math.round((passedCases / totalCases) * 100) : 0;
  
  const openDefects = activeDefects.filter(d => d.status === 'Open' || d.status === 'In Progress' || d.status === 'Ready for Test').length;
  const criticalDefects = activeDefects.filter(d => (d.status === 'Open' || d.status === 'In Progress' || d.status === 'Ready for Test') && d.severity === 'Critical').length;

  const handleTotalTestCasesClick = () => {
    if (!isReleaseView || !releaseId) return;
    if (totalCases > 0) {
      navigate(`/${releaseId}/cases`);
    } else {
      setKpiAlertMessage('There are no active test cases.');
    }
  };

  const handlePassRateClick = () => {
    if (!isReleaseView || !releaseId) return;
    if (passedCases > 0) {
      navigate(`/${releaseId}/cases?status=Passed`);
    } else {
      setKpiAlertMessage('There are no Passed test cases.');
    }
  };

  const handleActiveDefectsClick = () => {
    if (!isReleaseView || !releaseId) return;
    if (openDefects > 0) {
      navigate(`/${releaseId}/defects`);
    } else {
      setKpiAlertMessage('There are no active defects.');
    }
  };

  const handleBlockedCasesClick = () => {
    if (!isReleaseView || !releaseId) return;
    if (blockedCases > 0) {
      navigate(`/${releaseId}/cases?status=Blocked`);
    } else {
      setKpiAlertMessage('There are no Blocked test cases.');
    }
  };

  // Chart Data
  const statusData = [
    { name: 'Passed', value: passedCases, color: '#22c55e' },
    { name: 'Failed', value: failedCases, color: '#ef4444' },
    { name: 'Blocked', value: blockedCases, color: '#f59e0b' },
    { name: 'Untested', value: untestedCases, color: '#94a3b8' },
    { name: 'In Progress', value: inProgressCases, color: '#facc15' },
  ].filter(d => d.value > 0);

  const severityData = [
    { name: 'Low', value: activeDefects.filter(d => d.severity === 'Low' && d.status !== 'Closed').length },
    { name: 'Medium', value: activeDefects.filter(d => d.severity === 'Medium' && d.status !== 'Closed').length },
    { name: 'High', value: activeDefects.filter(d => d.severity === 'High' && d.status !== 'Closed').length },
    { name: 'Critical', value: activeDefects.filter(d => d.severity === 'Critical' && d.status !== 'Closed').length },
  ];

  // Helper map for project names
  const projectMap = useMemo(() => {
    const map = new Map<string, string>();
    projects.forEach(p => map.set(p.id, p.name));
    return map;
  }, [projects]);

  // Helper map for workspace names
  const workspaceMap = useMemo(() => {
    const map = new Map<string, string>();
    (teams || []).forEach(t => map.set(t.id, t.name));
    return map;
  }, [teams]);

  return (
    <div className="space-y-6">
      {/* Header: Dedicated Release Planning Header or Global Dashboard Header */}
      {isReleaseView ? (
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pb-2 border-b border-slate-200">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-blue-700 bg-blue-50 px-2.5 py-0.5 rounded-md border border-blue-200/80 flex items-center gap-1.5">
                <Rocket size={12} />
                Test Planning
              </span>
              {currentProject && (
                <span className="text-xs font-medium text-slate-600 flex items-center gap-1 bg-slate-100 px-2 py-0.5 rounded-md">
                  <Folder size={12} className="text-slate-500" />
                  <span>Project: <strong className="text-slate-800">{currentProject.name}</strong></span>
                </span>
              )}
              {currentWorkspace && (
                <span className="text-xs font-medium text-slate-600 flex items-center gap-1 bg-slate-100 px-2 py-0.5 rounded-md">
                  <Layers size={12} className="text-slate-500" />
                  <span>Workspace: <strong className="text-slate-800">{currentWorkspace.name}</strong></span>
                </span>
              )}
              {currentRelease && (
                <span className={`text-xs font-semibold px-2 py-0.5 rounded-md ${
                  currentRelease.status === 'Active' ? 'bg-emerald-100 text-emerald-800 border border-emerald-200' :
                  currentRelease.status === 'Planning' ? 'bg-blue-100 text-blue-800 border border-blue-200' :
                  'bg-slate-200 text-slate-700 border border-slate-300'
                }`}>
                  {currentRelease.status}
                </span>
              )}
            </div>
            <h1 id="release-dashboard-title" className="text-2xl font-bold text-slate-900 tracking-tight">
              {currentRelease?.name || 'Release Planning'}
            </h1>
            <p id="release-dashboard-subtitle" className="text-sm text-slate-500 mt-0.5">
              Dedicated testing metrics, test plan documentation, and live defect tracking for this release.
            </p>
          </div>
        </div>
      ) : (
        <>
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div>
              {headerInfo.title && (
                <h1 id="dashboard-title" className="text-2xl font-bold text-slate-800 mb-1">
                  {headerInfo.title}
                </h1>
              )}
              <p id="dashboard-subtitle" className="text-sm text-slate-500">
                {headerInfo.subtitle}
              </p>
            </div>

            {isFiltered && (
              <button
                id="reset-dashboard-filters-btn"
                onClick={handleResetFilters}
                className="inline-flex items-center gap-1.5 self-start md:self-auto px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg shadow-sm transition-colors cursor-pointer"
              >
                <RotateCcw size={14} />
                Reset to All
              </button>
            )}
          </div>

          {/* Filter Control Bar (Only on global Dashboard page) */}
          <div id="dashboard-filter-bar" className="bg-white rounded-xl shadow-sm border border-slate-200 p-4">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <SlidersHorizontal size={14} className="text-blue-500" />
                <span>Dashboard Scope Filters</span>
              </div>

              <div className="text-xs text-slate-400">
                Showing <span className="font-semibold text-slate-700">{totalCases}</span> test cases across <span className="font-semibold text-slate-700">{inScopeReleaseIds.size}</span> release{inScopeReleaseIds.size === 1 ? '' : 's'}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {/* Workspace Filter */}
              <div className="relative">
                <label htmlFor="workspace-filter-select" className="block text-xs font-medium text-slate-600 mb-1">
                  Workspace
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                    <Layers size={15} />
                  </div>
                  <select
                    id="workspace-filter-select"
                    value={selectedWorkspaceId}
                    onChange={(e) => handleWorkspaceChange(e.target.value)}
                    className="w-full pl-9 pr-8 py-2 bg-slate-50 hover:bg-white focus:bg-white border border-slate-200 hover:border-slate-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 rounded-lg text-sm text-slate-800 font-medium transition-colors cursor-pointer appearance-none"
                  >
                    <option value="all">All Workspaces ({availableWorkspaces.length + (hasUnassignedProjects ? 1 : 0)})</option>
                    {availableWorkspaces.map(w => (
                      <option key={w.id} value={w.id}>
                        {w.name}
                      </option>
                    ))}
                    {hasUnassignedProjects && (
                      <option value="unassigned">Unassigned Projects</option>
                    )}
                  </select>
                  <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none text-slate-400">
                    <ChevronRight size={14} className="rotate-90" />
                  </div>
                </div>
              </div>

              {/* Project Filter */}
              <div className="relative">
                <label htmlFor="project-filter-select" className="block text-xs font-medium text-slate-600 mb-1">
                  Project
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                    <Folder size={15} />
                  </div>
                  <select
                    id="project-filter-select"
                    value={selectedProjectId}
                    onChange={(e) => handleProjectChange(e.target.value)}
                    className="w-full pl-9 pr-8 py-2 bg-slate-50 hover:bg-white focus:bg-white border border-slate-200 hover:border-slate-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 rounded-lg text-sm text-slate-800 font-medium transition-colors cursor-pointer appearance-none"
                  >
                    <option value="all">All Projects ({availableProjects.length})</option>
                    {availableProjects.map(p => {
                      const wsName = p.teamId ? workspaceMap.get(p.teamId) : 'Unassigned';
                      return (
                        <option key={p.id} value={p.id}>
                          {p.name} {selectedWorkspaceId === 'all' && wsName ? `(${wsName})` : ''}
                        </option>
                      );
                    })}
                  </select>
                  <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none text-slate-400">
                    <ChevronRight size={14} className="rotate-90" />
                  </div>
                </div>
              </div>

              {/* Release Filter */}
              <div className="relative">
                <label htmlFor="release-filter-select" className="block text-xs font-medium text-slate-600 mb-1">
                  Release
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                    <Rocket size={15} />
                  </div>
                  <select
                    id="release-filter-select"
                    value={selectedReleaseId}
                    onChange={(e) => handleReleaseChange(e.target.value)}
                    className="w-full pl-9 pr-8 py-2 bg-slate-50 hover:bg-white focus:bg-white border border-slate-200 hover:border-slate-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 rounded-lg text-sm text-slate-800 font-medium transition-colors cursor-pointer appearance-none"
                  >
                    <option value="all">All Releases ({availableReleases.length})</option>
                    {availableReleases.map(r => {
                      const pName = projectMap.get(r.projectId);
                      return (
                        <option key={r.id} value={r.id}>
                          {r.name} {selectedProjectId === 'all' && pName ? `• ${pName}` : ''} [{r.status}]
                        </option>
                      );
                    })}
                  </select>
                  <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none text-slate-400">
                    <ChevronRight size={14} className="rotate-90" />
                  </div>
                </div>
              </div>
            </div>

            {/* Active Filter Badges */}
            {isFiltered && (
              <div className="flex flex-wrap items-center gap-2 mt-3 pt-3 border-t border-slate-100 text-xs">
                <span className="text-slate-400 font-medium">Active Filters:</span>
                {selectedWorkspaceId !== 'all' && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-blue-50 text-blue-700 font-medium border border-blue-100">
                    Workspace: {selectedWorkspaceId === 'unassigned' ? 'Unassigned' : (teams.find(t => t.id === selectedWorkspaceId)?.name || selectedWorkspaceId)}
                    <button
                      type="button"
                      onClick={() => handleWorkspaceChange('all')}
                      className="hover:text-blue-900 ml-1 cursor-pointer"
                      title="Remove workspace filter"
                    >
                      ×
                    </button>
                  </span>
                )}
                {selectedProjectId !== 'all' && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-indigo-50 text-indigo-700 font-medium border border-indigo-100">
                    Project: {projects.find(p => p.id === selectedProjectId)?.name || selectedProjectId}
                    <button
                      type="button"
                      onClick={() => handleProjectChange('all')}
                      className="hover:text-indigo-900 ml-1 cursor-pointer"
                      title="Remove project filter"
                    >
                      ×
                    </button>
                  </span>
                )}
                {selectedReleaseId !== 'all' && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-purple-50 text-purple-700 font-medium border border-purple-100">
                    Release: {releases.find(r => r.id === selectedReleaseId)?.name || selectedReleaseId}
                    <button
                      type="button"
                      onClick={() => handleReleaseChange('all')}
                      className="hover:text-purple-900 ml-1 cursor-pointer"
                      title="Remove release filter"
                    >
                      ×
                    </button>
                  </span>
                )}
              </div>
            )}
          </div>
        </>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {canViewTestCases && (
          <>
            <div
              id="kpi-total-test-cases"
              role={isReleaseView ? 'button' : undefined}
              tabIndex={isReleaseView ? 0 : undefined}
              onClick={isReleaseView ? handleTotalTestCasesClick : undefined}
              onKeyDown={isReleaseView ? (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  handleTotalTestCasesClick();
                }
              } : undefined}
              className={`bg-white rounded-xl shadow-sm border border-slate-200 p-5 ${
                isReleaseView ? 'cursor-pointer hover:border-blue-300 hover:shadow-md transition-all group focus:outline-none focus:ring-2 focus:ring-blue-500' : ''
              }`}
            >
              <div className="text-slate-500 text-xs font-semibold uppercase tracking-wider mb-2 flex items-center justify-between">
                <span>Total Test Cases</span>
                <ListTodo size={16} className={isReleaseView ? 'text-slate-400 group-hover:text-blue-500 transition-colors' : 'text-slate-400'} />
              </div>
              <div className="text-3xl font-extrabold text-slate-800">{totalCases}</div>
              <div className="text-xs text-slate-500 mt-2 flex items-center justify-between">
                <span>
                  {isReleaseView || selectedReleaseId !== 'all' ? 'In this release' : selectedProjectId !== 'all' ? 'Across all project releases' : 'Across filtered scope'}
                </span>
                {isReleaseView && (
                  <ChevronRight size={14} className="text-slate-400 group-hover:text-blue-600 group-hover:translate-x-0.5 transition-all" />
                )}
              </div>
            </div>
            
            <div
              id="kpi-pass-rate"
              role={isReleaseView ? 'button' : undefined}
              tabIndex={isReleaseView ? 0 : undefined}
              onClick={isReleaseView ? handlePassRateClick : undefined}
              onKeyDown={isReleaseView ? (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  handlePassRateClick();
                }
              } : undefined}
              className={`bg-white rounded-xl shadow-sm border border-slate-200 p-5 ${
                isReleaseView ? 'cursor-pointer hover:border-green-300 hover:shadow-md transition-all group focus:outline-none focus:ring-2 focus:ring-green-500' : ''
              }`}
            >
              <div className="text-slate-500 text-xs font-semibold uppercase tracking-wider mb-2 flex items-center justify-between">
                <span>Pass Rate</span>
                <CheckCircle2 size={16} className="text-green-500" />
              </div>
              <div className="flex items-baseline justify-between">
                <div className="text-3xl font-extrabold text-slate-800">{passRate}%</div>
                {isReleaseView && (
                  <span className="text-xs text-slate-400 group-hover:text-green-600 transition-colors flex items-center gap-0.5">
                    {passedCases} Passed
                    <ChevronRight size={13} className="group-hover:translate-x-0.5 transition-transform" />
                  </span>
                )}
              </div>
              <div className="w-full h-2 bg-slate-100 rounded-full mt-3 overflow-hidden">
                <div 
                  className={`h-full rounded-full transition-all duration-500 ${passRate >= 80 ? 'bg-green-500' : passRate >= 50 ? 'bg-amber-500' : 'bg-red-500'}`} 
                  style={{ width: `${passRate}%` }}
                />
              </div>
            </div>
          </>
        )}

        {canViewDefects && (
          <div
            id="kpi-active-defects"
            role={isReleaseView ? 'button' : undefined}
            tabIndex={isReleaseView ? 0 : undefined}
            onClick={isReleaseView ? handleActiveDefectsClick : undefined}
            onKeyDown={isReleaseView ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                handleActiveDefectsClick();
              }
            } : undefined}
            className={`bg-white rounded-xl shadow-sm border border-slate-200 p-5 ${
              isReleaseView ? 'cursor-pointer hover:border-red-300 hover:shadow-md transition-all group focus:outline-none focus:ring-2 focus:ring-red-500' : ''
            }`}
          >
            <div className="text-slate-500 text-xs font-semibold uppercase tracking-wider mb-2 flex items-center justify-between">
              <span>Active Defects</span>
              <ShieldAlert size={16} className="text-red-500" />
            </div>
            <div className="text-3xl font-extrabold text-red-500">{openDefects}</div>
            <div className="text-xs text-slate-500 mt-2 flex items-center justify-between">
              <span>
                <span className="font-semibold text-red-600">{criticalDefects} Critical</span> • {openDefects - criticalDefects} Others
              </span>
              {isReleaseView && (
                <ChevronRight size={14} className="text-slate-400 group-hover:text-red-500 group-hover:translate-x-0.5 transition-all" />
              )}
            </div>
          </div>
        )}

        {canViewTestCases && (
          <div
            id="kpi-blocked-cases"
            role={isReleaseView ? 'button' : undefined}
            tabIndex={isReleaseView ? 0 : undefined}
            onClick={isReleaseView ? handleBlockedCasesClick : undefined}
            onKeyDown={isReleaseView ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                handleBlockedCasesClick();
              }
            } : undefined}
            className={`bg-white rounded-xl shadow-sm border border-slate-200 p-5 ${
              isReleaseView ? 'cursor-pointer hover:border-amber-300 hover:shadow-md transition-all group focus:outline-none focus:ring-2 focus:ring-amber-500' : ''
            }`}
          >
            <div className="text-slate-500 text-xs font-semibold uppercase tracking-wider mb-2 flex items-center justify-between">
              <span>Blocked Cases</span>
              <AlertTriangle size={16} className="text-amber-500" />
            </div>
            <div className="text-3xl font-extrabold text-amber-500">{blockedCases}</div>
            <div className="text-xs text-slate-500 mt-2 flex items-center justify-between">
              <span>Requires immediate attention</span>
              {isReleaseView && (
                <ChevronRight size={14} className="text-slate-400 group-hover:text-amber-600 group-hover:translate-x-0.5 transition-all" />
              )}
            </div>
          </div>
        )}
      </div>

      {/* Test Plan Document Section (Visible when a specific release is selected) */}
      {currentRelease && (
        <div id="test-plan-card" className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
          <div className="p-4 bg-slate-50/50 border-b border-slate-100 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Rocket size={18} className="text-blue-500" />
              <h3 className="font-semibold text-slate-800">
                Test Plan Document: <span className="text-blue-600 font-bold">{currentRelease.name}</span>
              </h3>
            </div>
            {!canEdit ? null : !isEditingPlan ? (
              <button 
                id="edit-test-plan-btn"
                onClick={() => setIsEditingPlan(true)}
                className="text-sm text-blue-600 hover:text-blue-700 font-semibold px-3 py-1 rounded hover:bg-blue-50 transition-colors cursor-pointer"
              >
                Edit Plan
              </button>
            ) : (
              <div className="flex gap-2">
                <button 
                  id="cancel-test-plan-btn"
                  onClick={() => setIsEditingPlan(false)}
                  className="text-sm text-slate-500 hover:text-slate-700 font-medium px-3 py-1 cursor-pointer"
                >
                  Cancel
                </button>
                <button 
                  id="save-test-plan-btn"
                  onClick={handleSavePlan}
                  className="text-sm bg-blue-600 text-white hover:bg-blue-700 px-3 py-1 rounded-md font-medium shadow-sm transition-colors cursor-pointer"
                >
                  Save Plan
                </button>
              </div>
            )}
          </div>
          <div className="p-5">
            {isEditingPlan ? (
              <textarea
                id="test-plan-textarea"
                value={planText}
                onChange={(e) => setPlanText(e.target.value)}
                placeholder="Enter test plan details, methodology, and scope here..."
                className="w-full h-48 p-3 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm font-sans"
              />
            ) : (
              <div className="prose prose-sm max-w-none text-slate-700 whitespace-pre-wrap min-h-[4rem]">
                {currentRelease.testPlan ? (
                  currentRelease.testPlan
                ) : (
                  <span className="text-slate-400 italic">No test plan documented yet for this release. Click 'Edit Plan' to add one.</span>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Charts Section */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {canViewTestCases && (
          <div id="chart-test-status" className="bg-white rounded-xl shadow-sm border border-slate-200 flex flex-col">
            <div className="p-4 border-b border-slate-100 font-semibold text-slate-800 flex items-center justify-between">
              <span>Test Execution Status</span>
              <span className="text-xs font-normal text-slate-400">{totalCases} Total</span>
            </div>
            <div className="h-64 p-4">
              {totalCases > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={statusData}
                      cx="50%"
                      cy="50%"
                      innerRadius={60}
                      outerRadius={80}
                      paddingAngle={5}
                      dataKey="value"
                    >
                      {statusData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <RechartsTooltip />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full flex items-center justify-center text-slate-400 text-sm">
                  {isReleaseView ? 'No test cases created yet for this release' : 'No test data available for selected filter scope'}
                </div>
              )}
            </div>
          </div>
        )}

        {canViewDefects && (
          <div id="chart-defects-severity" className="bg-white rounded-xl shadow-sm border border-slate-200 flex flex-col">
            <div className="p-4 border-b border-slate-100 font-semibold text-slate-800 flex items-center justify-between">
              <span>Active Defects by Severity</span>
              <span className="text-xs font-normal text-slate-400">{openDefects} Active</span>
            </div>
            <div className="h-64 p-4">
              {openDefects > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={severityData} margin={{ top: 20, right: 30, left: 0, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e7eb" />
                    <XAxis dataKey="name" axisLine={false} tickLine={false} />
                    <YAxis axisLine={false} tickLine={false} allowDecimals={false} />
                    <RechartsTooltip cursor={{ fill: '#f3f4f6' }} />
                    <Bar dataKey="value" fill="#6366f1" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full flex items-center justify-center text-slate-400 text-sm">
                  {isReleaseView ? 'No active defects logged for this release' : 'No active defects for selected filter scope'}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Releases in Scope Table (Displayed ONLY on global Dashboard when viewing all releases) */}
      {!isReleaseView && selectedReleaseId === 'all' && availableReleases.length > 0 && (
        <div id="releases-in-scope-table" className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
          <div className="p-4 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h3 className="font-semibold text-slate-800">Releases in Current Scope</h3>
              <p className="text-xs text-slate-500 mt-0.5">Click any release to open its dedicated planning dashboard</p>
            </div>
            <span className="text-xs bg-slate-100 text-slate-600 font-semibold px-2.5 py-1 rounded-full">
              {availableReleases.length} Release{availableReleases.length === 1 ? '' : 's'}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-slate-600">
              <thead className="bg-slate-50 text-xs uppercase font-semibold text-slate-500 border-b border-slate-100">
                <tr>
                  <th className="py-3 px-4">Release</th>
                  <th className="py-3 px-4">Project</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Test Cases</th>
                  <th className="py-3 px-4">Pass Rate</th>
                  <th className="py-3 px-4">Open Defects</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {availableReleases.map(rel => {
                  const relCases = testCases.filter(tc => tc.releaseId === rel.id);
                  const relPassed = relCases.filter(tc => tc.status === 'Passed').length;
                  const relPassRate = relCases.length > 0 ? Math.round((relPassed / relCases.length) * 100) : 0;
                  const relOpenDefects = defects.filter(d => d.releaseId === rel.id && d.status !== 'Closed' && d.status !== 'Resolved').length;
                  const projectName = projectMap.get(rel.projectId) || 'Unknown';

                  return (
                    <tr 
                      key={rel.id} 
                      className="hover:bg-slate-50/80 transition-colors cursor-pointer group"
                      onClick={() => navigate(`/${rel.id}/planning`)}
                    >
                      <td className="py-3 px-4 font-semibold text-slate-800 flex items-center gap-2">
                        <Rocket size={15} className="text-blue-500 flex-shrink-0" />
                        <span>{rel.name}</span>
                      </td>
                      <td className="py-3 px-4 text-slate-600">
                        {projectName}
                      </td>
                      <td className="py-3 px-4">
                        <span className={`inline-block px-2 py-0.5 rounded text-xs font-semibold ${
                          rel.status === 'Active' ? 'bg-green-100 text-green-700' :
                          rel.status === 'Planning' ? 'bg-blue-100 text-blue-700' :
                          'bg-slate-100 text-slate-700'
                        }`}>
                          {rel.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-medium text-slate-700">
                        {relCases.length}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <div className="w-16 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                            <div 
                              className={`h-full rounded-full ${relPassRate >= 80 ? 'bg-green-500' : relPassRate >= 50 ? 'bg-amber-500' : 'bg-red-500'}`} 
                              style={{ width: `${relPassRate}%` }} 
                            />
                          </div>
                          <span className="text-xs font-semibold text-slate-700">{relPassRate}%</span>
                        </div>
                      </td>
                      <td className="py-3 px-4 font-medium">
                        {relOpenDefects > 0 ? (
                          <span className="text-red-500 font-semibold">{relOpenDefects}</span>
                        ) : (
                          <span className="text-slate-400">0</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            navigate(`/${rel.id}/planning`);
                          }}
                          className="text-xs text-blue-600 group-hover:text-blue-700 font-semibold inline-flex items-center gap-1 hover:underline cursor-pointer"
                        >
                          Open Planning
                          <ChevronRight size={13} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Release KPI Empty-State Toast Notification */}
      {kpiAlertMessage && (
        <div
          role="alert"
          className="fixed top-6 left-1/2 -translate-x-1/2 z-50 bg-slate-900 text-white px-4 py-3 rounded-lg shadow-xl border border-slate-700 flex items-center space-x-3 animate-in fade-in slide-in-from-top-3 duration-200"
        >
          <Info size={18} className="text-amber-400 flex-shrink-0" />
          <span className="text-sm font-medium">{kpiAlertMessage}</span>
          <button
            type="button"
            onClick={() => setKpiAlertMessage(null)}
            className="text-slate-400 hover:text-white ml-2 p-0.5 rounded transition-colors cursor-pointer"
            aria-label="Dismiss notification"
          >
            <X size={16} />
          </button>
        </div>
      )}
    </div>
  );
}

