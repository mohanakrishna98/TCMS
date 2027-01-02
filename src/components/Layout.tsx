import React, { useState, useEffect, useCallback } from 'react';
import { Link, NavLink, Outlet, useLocation, useParams } from 'react-router-dom';
import { LayoutDashboard, FileSpreadsheet, Bug, Settings, Beaker, Folder, ChevronDown, ChevronRight, Rocket, LogOut, Users, ShieldCheck, Briefcase, Building2, BookOpen, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { useQA } from '../context/QAContext';
import { useWorkspaceRole } from '../hooks/useWorkspaceRole';
import { useAuth } from '../context/AuthContext';

import { useSettings } from '../context/SettingsContext';
import { useWorkspace } from '../context/WorkspaceContext';

const PAGE_TITLES: Record<string, string> = {
  '/organization': 'Organization',
  '/workspace': 'Workspace',
  '/team': 'Workspace',
  '/projects': 'Projects',
  '/compliance': 'Compliance',
  '/settings': 'Settings',
  '/profile': 'Profile',
};

export default function Layout() {
  const { projects, releases } = useQA();
  const { releaseId } = useParams();
  const { pathname } = useLocation();
  const { user, profile, signOut } = useAuth();
  const displayName = profile?.displayName || user?.email || 'User';
  const { role, teamId, viewTestCases, viewDefects, canManageAnySettings, isOrganizationAdmin } = useWorkspaceRole(releaseId);
  const { settingsFor } = useSettings();
  const { teams, rlsError } = useWorkspace();

  const [sidebarWidth, setSidebarWidth] = useState(() => {
    const savedWidth = localStorage.getItem('sidebarWidth');
    return savedWidth ? parseInt(savedWidth, 10) : 256;
  });
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(() => {
    return localStorage.getItem('sidebarCollapsed') === 'true';
  });
  const [isResizing, setIsResizing] = useState(false);

  const toggleSidebarCollapsed = useCallback(() => {
    setIsSidebarCollapsed(prev => {
      const next = !prev;
      localStorage.setItem('sidebarCollapsed', String(next));
      return next;
    });
  }, []);

  const startResizing = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    setIsResizing(true);
  }, []);

  const stopResizing = useCallback(() => {
    if (isResizing) {
      setIsResizing(false);
      localStorage.setItem('sidebarWidth', sidebarWidth.toString());
    }
  }, [isResizing, sidebarWidth]);

  const resize = useCallback((e: MouseEvent) => {
    if (isResizing) {
      const newWidth = Math.max(200, Math.min(e.clientX, 800));
      setSidebarWidth(newWidth);
    }
  }, [isResizing]);

  useEffect(() => {
    if (isResizing) {
      window.addEventListener("mousemove", resize);
      window.addEventListener("mouseup", stopResizing);
    }
    return () => {
      window.removeEventListener("mousemove", resize);
      window.removeEventListener("mouseup", stopResizing);
    };
  }, [isResizing, resize, stopResizing]);
  
  
  
  
  const isProfileHidden = settingsFor(teamId).profileRestriction === 'hidden' && !canManageAnySettings;
  
  // State for expanded projects in sidebar
  const [expandedProjects, setExpandedProjects] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    projects.forEach(p => initial[p.id] = true);
    return initial;
  });

  const [expandedWorkspaces, setExpandedWorkspaces] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    if (teams) {
       teams.forEach(t => initial[t.id] = true);
    }
    initial['unassigned'] = true;
    return initial;
  });

  const toggleWorkspace = (id: string) => {
    setExpandedWorkspaces(prev => ({ ...prev, [id]: !prev[id] }));
  };

  const toggleProject = (id: string) => {
    setExpandedProjects(prev => ({ ...prev, [id]: !prev[id] }));
  };

  const getInitials = (name: string | null) => {
    if (!name) return 'U';
    return name.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase();
  };

  const navItems = [];
  if (releaseId) {
    navItems.push({ to: `/${releaseId}/planning`, icon: <LayoutDashboard size={20} />, label: 'Test Planning' });
    if (viewTestCases) {
      navItems.push({ to: `/${releaseId}/cases`, icon: <FileSpreadsheet size={20} />, label: 'Test Cases' });
    }
    if (viewDefects) {
      navItems.push({ to: `/${releaseId}/defects`, icon: <Bug size={20} />, label: 'Defects' });
    }
  }

  const currentRelease = releases.find(r => r.id === releaseId);
  const currentProject = projects.find(p => p.id === currentRelease?.projectId);

  return (
    <div className="flex h-screen bg-slate-50 text-slate-800 font-sans" style={{ cursor: isResizing ? 'col-resize' : 'default', userSelect: isResizing ? 'none' : 'auto' }}>
      {/* Sidebar */}
      <aside 
        aria-hidden={isSidebarCollapsed}
        style={{ width: isSidebarCollapsed ? '0px' : `${sidebarWidth}px` }}
        className={`bg-slate-900 flex flex-col relative flex-shrink-0 overflow-hidden ${
          isResizing ? 'transition-none' : 'transition-[width] duration-200 ease-in-out'
        }`}
      >
        {!isSidebarCollapsed && (
          <div 
            className="absolute top-0 right-0 w-2 h-full cursor-col-resize hover:bg-blue-500/50 active:bg-blue-500 z-10"
            style={{ marginRight: '-1px' }}
            onMouseDown={startResizing}
          />
        )}
        <div
          style={{ width: `${sidebarWidth}px` }}
          className={`flex flex-col flex-1 min-h-0 py-6 px-4 transition-opacity duration-150 ${
            isSidebarCollapsed ? 'opacity-0 pointer-events-none' : 'opacity-100'
          }`}
        >
        <div className="flex items-center justify-between text-white font-extrabold text-xl mb-8 px-2 whitespace-nowrap">
          <Link to="/" className="flex items-center min-w-0" title="Platform Guide & Steps">
            <div className="w-6 h-6 bg-blue-500 rounded mr-3 flex items-center justify-center flex-shrink-0">
              <Beaker className="text-white" size={18} />
            </div>
            <span className="truncate">QA Buddy</span>
          </Link>
          <button
            type="button"
            onClick={toggleSidebarCollapsed}
            className="text-slate-400 hover:text-white hover:bg-slate-800 p-1.5 rounded-md transition-colors cursor-pointer flex-shrink-0"
            title="Collapse sidebar"
            aria-label="Collapse sidebar"
          >
            <PanelLeftClose size={18} />
          </button>
        </div>
        
        <nav className="flex-1 overflow-y-auto">
          <div className="mb-6 space-y-1">
            <NavLink
              to="/dashboard"
              className={({ isActive }) =>
                `flex items-center w-full px-2 py-2 rounded-md transition-colors font-semibold text-base ${
                  isActive
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`
              }
            >
              <LayoutDashboard size={20} className="mr-2" />
              Dashboard
            </NavLink>
            {isOrganizationAdmin && (
              <NavLink
                to="/organization"
                className={({ isActive }) =>
                  `flex items-center w-full px-2 py-2 rounded-md transition-colors font-semibold text-base ${
                    isActive
                      ? 'bg-slate-800 text-white'
                      : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                  }`
                }
              >
                <Building2 size={20} className="mr-2" />
                Organization
              </NavLink>
            )}
            <NavLink
              to="/workspace"
              className={({ isActive }) =>
                `flex items-center w-full px-2 py-2 rounded-md transition-colors font-semibold text-base ${
                  isActive
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`
              }
            >
              <Briefcase size={20} className="mr-2" />
              Workspace
            </NavLink>
            <NavLink
              to="/projects"
              className={({ isActive }) =>
                `flex items-center w-full px-2 py-2 rounded-md transition-colors font-semibold text-base ${
                  isActive
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`
              }
            >
              <Folder size={20} className="mr-2" />
              Projects
            </NavLink>
            <NavLink
              to="/compliance"
              className={({ isActive }) =>
                `flex items-center w-full px-2 py-2 rounded-md transition-colors font-semibold text-base ${
                  isActive
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`
              }
            >
              <ShieldCheck size={20} className="mr-2 text-emerald-400" />
              Compliance
            </NavLink>
          </div>

          <div className="text-sm font-semibold text-slate-500 uppercase tracking-wider mb-3 px-2">
            Workspaces
          </div>
          {[...(teams || []), { id: 'unassigned', name: 'Unassigned Projects' }].map(team => {
            const isWorkspaceArchived = team.id !== 'unassigned' && team.isArchived;
            if (isWorkspaceArchived) return null;

            let teamProjects = projects.filter(p => p.teamId === team.id);
            if (team.id === 'unassigned') {
              teamProjects = projects.filter(p => !p.teamId || !(teams || []).find(t => t.id === p.teamId));
            }
            teamProjects = teamProjects.filter(p => !p.isArchived);

            if (teamProjects.length === 0 && team.id === 'unassigned') return null;

            const isTeamExpanded = expandedWorkspaces[team.id];

            return (
              <div key={team.id} className="mb-4">
                <button 
                  onClick={() => toggleWorkspace(team.id)}
                  className="w-full flex items-center text-slate-300 hover:text-white font-semibold text-base mb-2 px-2 transition-colors"
                >
                  {isTeamExpanded ? <ChevronDown size={18} className="mr-1" /> : <ChevronRight size={18} className="mr-1" />}
                  <Folder size={18} className="mr-2" />
                  <span className="truncate">{team.name}</span>
                </button>
                
                {isTeamExpanded && (
                  <div className="ml-2 border-l border-slate-700 pl-2">
                    {teamProjects.map(project => {
                      const projectReleases = releases.filter(r => r.projectId === project.id && !r.isArchived);
                      const isExpanded = expandedProjects[project.id];
                      
                      return (
                        <div key={project.id} className="mb-2">
                          <button 
                            onClick={() => toggleProject(project.id)}
                            className="w-full flex items-center text-slate-400 hover:text-slate-200 font-medium text-base mb-1 px-2 transition-colors"
                          >
                            {isExpanded ? <ChevronDown size={14} className="mr-1" /> : <ChevronRight size={14} className="mr-1" />}
                            <span className="truncate">{project.name}</span>
                          </button>
                          
                          {isExpanded && (
                            <ul className="space-y-1 ml-4 border-l border-slate-700 pl-2">
                              {projectReleases.map(release => (
                                <li key={release.id}>
                                  <NavLink
                                    to={`/${release.id}/planning`}
                                    className={({ isActive }) =>
                                      `flex items-center px-3 py-1.5 rounded-md transition-colors text-sm ${
                                        releaseId === release.id
                                          ? 'bg-slate-800 text-white font-medium'
                                          : 'text-slate-500 hover:bg-slate-800 hover:text-white'
                                      }`
                                    }
                                  >
                                    <Rocket size={12} className="mr-2 text-slate-500 min-w-3" />
                                    <span className="truncate">{release.name}</span>
                                  </NavLink>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>
        
        <div className="pt-4 border-t border-slate-800 mt-4">
          {canManageAnySettings && (
            <NavLink 
              to="/settings"
              className={({ isActive }) =>
                `flex items-center text-base transition-colors w-full px-4 py-3 rounded-md ${
                  isActive ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-white hover:bg-slate-800'
                }`
              }
            >
              <Settings size={20} className="mr-3" />
              Settings
            </NavLink>
          )}
          <NavLink
            to="/"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center text-sm transition-colors w-full px-4 py-2.5 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 mt-1"
            title="Open Platform Guide & Steps"
          >
            <BookOpen size={18} className="mr-3 text-blue-400" />
            Platform Guide &amp; Steps
          </NavLink>
          <div className="flex items-center justify-between px-4 py-3 mt-2">
            {isProfileHidden ? (
              <div className="flex items-center flex-1 overflow-hidden">
                <div className="w-8 h-8 bg-blue-600 rounded-full mr-3 flex-shrink-0 flex items-center justify-center text-white text-sm font-medium">
                  {getInitials(displayName)}
                </div>
                <div className="text-base text-slate-200 truncate">
                  <div className="font-medium truncate">{displayName}</div>
                  <div className="text-sm text-slate-500 truncate capitalize">{role || 'No workspace'}</div>
                </div>
              </div>
            ) : (
              <NavLink to="/profile" className="flex items-center flex-1 overflow-hidden hover:opacity-80 transition-opacity">
                <div className="w-8 h-8 bg-blue-600 rounded-full mr-3 flex-shrink-0 flex items-center justify-center text-white text-sm font-medium">
                  {getInitials(displayName)}
                </div>
                <div className="text-base text-slate-200 truncate">
                  <div className="font-medium truncate">{displayName}</div>
                  <div className="text-sm text-slate-500 truncate capitalize">{role || 'No workspace'}</div>
                </div>
              </NavLink>
            )}
            <button onClick={signOut} className="text-slate-500 hover:text-red-400 p-2 rounded-md transition-colors" title="Sign Out">
              <LogOut size={18} />
            </button>
          </div>
        </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col overflow-hidden">
        {rlsError && (
          <div className="bg-red-500 text-white px-6 py-3 font-medium flex items-center justify-between">
            <div className="flex items-center">
              <Bug className="w-5 h-5 mr-3" />
              <span>Database Error: Infinite recursion detected. You must run the <code>supabase_rls_fix.sql</code> script in your Supabase SQL Editor.</span>
            </div>
          </div>
        )}
        <header className="h-16 bg-white border-b border-slate-200 flex items-center justify-between px-6 md:px-8 z-10">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={toggleSidebarCollapsed}
              className="p-2 -ml-2 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer flex-shrink-0"
              title={isSidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-label={isSidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              {isSidebarCollapsed ? <PanelLeftOpen size={20} /> : <PanelLeftClose size={20} />}
            </button>
            <h2 className="text-xl font-semibold text-slate-800 truncate">
              {currentProject && currentRelease ? (
                <span>{currentProject.name} <span className="text-slate-400 font-normal mx-2">/</span> {currentRelease.name}</span>
              ) : PAGE_TITLES[pathname] || 'Dashboard'}
            </h2>
          </div>
          
          {releaseId && (
            <div className="flex items-center gap-2 bg-slate-100 p-1 rounded-lg">
              {navItems.map(item => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    `flex items-center px-4 py-1.5 rounded-md transition-colors text-base font-medium ${
                      isActive
                        ? 'bg-white text-blue-600 shadow-sm'
                        : 'text-slate-500 hover:text-slate-800'
                    }`
                  }
                >
                  <span className="mr-2">{item.icon}</span>
                  {item.label}
                </NavLink>
              ))}
            </div>
          )}
        </header>
        <div className="flex-1 overflow-auto p-6 md:p-8 bg-slate-50">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
