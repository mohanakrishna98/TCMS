import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useWorkspaceRole } from '../hooks/useWorkspaceRole';
import { useQA } from '../context/QAContext';
import { useWorkspace } from '../context/WorkspaceContext';
import { Folder, Rocket, Plus, Edit2, Trash2, XCircle, Archive, ArchiveRestore, ChevronDown, ChevronRight } from 'lucide-react';
import { useSettings } from '../context/SettingsContext';
import ConfirmModal from '../components/ConfirmModal';
import { Project, Release } from '../types';

export default function Projects() {
  const navigate = useNavigate();
  const { projects, releases, addProject, updateProject, deleteProject, addRelease, updateRelease, deleteRelease } = useQA();
  const { teams, activeTeam } = useWorkspace();
  const { forTeam, editableTeams } = useWorkspaceRole();
  const { settings, updateSettings } = useSettings();
  const [showArchived, setShowArchived] = useState(false);
  const [expandedProjects, setExpandedProjects] = useState<Set<string>>(new Set());
  const [confirmModal, setConfirmModal] = useState<{isOpen: boolean, type: 'project' | 'release' | null, id: string | null, title: string, message: string}>({
    isOpen: false, type: null, id: null, title: '', message: ''
  });
  
  
  
  
  const [isProjectModalOpen, setIsProjectModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);

  const [isReleaseModalOpen, setIsReleaseModalOpen] = useState(false);
  const [editingRelease, setEditingRelease] = useState<Release | null>(null);
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');

  const teamProjectsRaw = activeTeam 
    ? projects.filter(p => p.teamId === activeTeam.id) 
    : projects;
  const teamProjects = teamProjectsRaw.filter(p => showArchived ? true : !p.isArchived);

  const openNewProject = () => {
    setEditingProject(null);
    setIsProjectModalOpen(true);
  };

  const openEditProject = (p: Project) => {
    setEditingProject(p);
    setIsProjectModalOpen(true);
  };

  const openNewRelease = (projectId: string) => {
    setEditingRelease(null);
    setSelectedProjectId(projectId);
    setIsReleaseModalOpen(true);
  };

  const openEditRelease = (r: Release) => {
    setEditingRelease(r);
    setSelectedProjectId(r.projectId);
    setIsReleaseModalOpen(true);
  };

  const toggleProjectExpansion = (id: string) => {
    setExpandedProjects(prev => {
      const newSet = new Set(prev);
      if (newSet.has(id)) newSet.delete(id);
      else newSet.add(id);
      return newSet;
    });
  };

  const handleToggleArchiveProject = async (id: string, isArchived: boolean) => {
    try {
      await updateProject(id, { isArchived: !isArchived });
      
      const relatedReleases = releases.filter(r => r.projectId === id);
      for (const r of relatedReleases) {
        if (!!r.isArchived === isArchived) {
          await updateRelease(r.id, { isArchived: !isArchived });
        }
      }
    } catch (err: any) {
      alert("Failed to archive project: " + err.message);
    }
  };
  
  const handleToggleArchiveRelease = async (id: string, isArchived: boolean) => {
    try {
      await updateRelease(id, { isArchived: !isArchived });
    } catch (err: any) {
      alert("Failed to archive release: " + err.message);
    }
  };

  const handleDeleteProject = (id: string) => {
    setConfirmModal({
      isOpen: true,
      type: 'project',
      id: id,
      title: 'Delete Project',
      message: 'Are you sure you want to completely delete this project? All associated releases, test cases, and defects will be permanently destroyed.'
    });
  };

  const handleDeleteRelease = (id: string) => {
    setConfirmModal({
      isOpen: true,
      type: 'release',
      id: id,
      title: 'Delete Release',
      message: 'Are you sure you want to completely delete this release? All associated test cases and defects will be permanently destroyed.'
    });
  };

  const confirmDelete = async () => {
    if (!confirmModal.id) return;
    try {
      if (confirmModal.type === 'project') {
        await deleteProject(confirmModal.id);
      } else if (confirmModal.type === 'release') {
        await deleteRelease(confirmModal.id);
      }
      setConfirmModal({ isOpen: false, type: null, id: null, title: '', message: '' });
    } catch (err: any) {
      alert('Failed to delete: ' + err.message);
      setConfirmModal({ isOpen: false, type: null, id: null, title: '', message: '' });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-semibold text-slate-800">Projects & Releases</h1>
          <p className="text-base text-slate-500 mt-1">Manage your workspace projects and their versions.</p>
        </div>
        <div className="flex space-x-3">
          <button 
            onClick={() => setShowArchived(!showArchived)}
            className="px-4 py-2 border border-slate-300 rounded-md font-medium text-slate-700 hover:bg-slate-50 transition-colors flex items-center text-base"
          >
            <Archive size={18} className="mr-2" />
            {showArchived ? "Hide Archived" : "Show Archived"}
          </button>
          {editableTeams.length > 0 && (
            <button
              onClick={openNewProject}
              className="bg-blue-500 hover:bg-blue-600 text-white px-4 py-2 rounded-md font-medium transition-colors flex items-center text-base"
            >
              <Plus size={18} className="mr-2" />
              New Project
            </button>
          )}
        </div>
      </div>

      
      
      <div className="flex overflow-x-auto pb-4 gap-6 h-[calc(100vh-12rem)] items-start">
        {[...teams, { id: 'unassigned', name: 'Unassigned Projects' }].map(team => {
          const isWorkspaceArchived = team.id !== 'unassigned' && team.isArchived;
          if (!showArchived && isWorkspaceArchived) return null;

          // Filter projects for this team
          let teamProjectsRaw = [];
          if (team.id === 'unassigned') {
             teamProjectsRaw = projects.filter(p => !p.teamId || !teams.find(t => t.id === p.teamId));
             if (teamProjectsRaw.length === 0) return null;
          } else {
             teamProjectsRaw = projects.filter(p => p.teamId === team.id);
          }
          const teamProjects = teamProjectsRaw.filter(p => showArchived ? true : !p.isArchived);

          const canEdit = forTeam(team.id).canEdit;

          return (
            <div key={team.id} className={`w-80 flex-shrink-0 bg-slate-50/50 rounded-lg flex flex-col border border-slate-200 max-h-full ${isWorkspaceArchived ? 'opacity-75 grayscale' : ''}`}>
              <div className="p-3 border-b border-slate-200 bg-slate-100/50 rounded-t-lg flex justify-between items-center sticky top-0">
                <div className="flex items-center">
                  <div className={`w-2 h-2 rounded-full mr-2 ${isWorkspaceArchived ? 'bg-slate-400' : 'bg-blue-500'}`}></div>
                  <h3 className={`font-semibold ${isWorkspaceArchived ? 'text-slate-400' : 'text-slate-700'}`}>{team.name}</h3>
                  {isWorkspaceArchived && <span className="ml-2 bg-slate-200 text-slate-600 px-1.5 py-0.5 rounded text-[10px] font-medium uppercase">Archived</span>}
                </div>
                <span className="bg-slate-200 text-slate-600 text-sm font-medium px-2 py-0.5 rounded-full">
                  {teamProjects.length}
                </span>
              </div>
              
              <div className="p-3 space-y-3 overflow-y-auto">
                {teamProjects.length === 0 ? (
                  <div className="text-base text-slate-400 italic text-center py-4">No projects</div>
                ) : (
                  teamProjects.map(project => {
                    const projectReleasesRaw = releases.filter(r => r.projectId === project.id);
                    const projectReleases = projectReleasesRaw.filter(r => showArchived ? true : !r.isArchived);
                    const isExpanded = expandedProjects.has(project.id);
                    const isArchived = !!project.isArchived;

                    return (
                      <div key={project.id} className={`bg-white rounded shadow-sm border overflow-hidden flex flex-col transition-colors ${isArchived ? 'opacity-70 border-slate-200 bg-slate-50' : 'border-slate-200'}`}>
                        <div className="p-3 flex justify-between items-center group">
                          <div className="flex items-center flex-1 cursor-pointer" onClick={() => toggleProjectExpansion(project.id)}>
                            <Folder size={16} className="text-blue-500 mr-2" />
                            <h4 className={`font-semibold text-base ${isArchived ? 'text-slate-500 line-through' : 'text-slate-800'}`}>{project.name}</h4>
                            {isArchived && (
                              <span className="ml-2 bg-slate-200 text-slate-600 px-1.5 py-0.5 rounded text-[10px] font-medium">Archived</span>
                            )}
                          </div>
                          {canEdit && (
                            <div className="flex space-x-1 opacity-0 group-hover:opacity-100 transition-opacity">
                              <button onClick={() => handleToggleArchiveProject(project.id, isArchived)} className="text-slate-400 hover:text-amber-500 p-1" title="Toggle Archive">
                                {isArchived ? <ArchiveRestore size={14} /> : <Archive size={14} />}
                              </button>
                              <button onClick={() => openEditProject(project)} className="text-slate-400 hover:text-blue-500 p-1">
                                <Edit2 size={14} />
                              </button>
                              <button onClick={() => handleDeleteProject(project.id)} className="text-slate-400 hover:text-red-500 p-1">
                                <Trash2 size={14} />
                              </button>
                            </div>
                          )}
                        </div>

                        {/* Expandable Releases Section */}
                        <div className="border-t border-slate-100 bg-slate-50">
                          <div 
                            onClick={() => toggleProjectExpansion(project.id)}
                            className="w-full px-3 py-1.5 flex justify-between items-center text-sm text-slate-500 hover:bg-slate-100 transition-colors cursor-pointer"
                          >
                            <div className="flex items-center font-medium">
                              {isExpanded ? <ChevronDown size={14} className="mr-1" /> : <ChevronRight size={14} className="mr-1" />}
                              Releases ({projectReleases.length})
                            </div>
                            {canEdit && (
                              <div
                                onClick={(e) => { e.stopPropagation(); openNewRelease(project.id); }}
                                className="text-blue-600 hover:text-blue-800 font-medium flex items-center bg-blue-50 hover:bg-blue-100 px-1.5 py-0.5 rounded transition-colors"
                              >
                                <Plus size={12} className="mr-1" /> Add
                              </div>
                            )}
                          </div>
                          
                          {isExpanded && (
                            <div className="p-2 pt-0">
                              {projectReleases.length === 0 ? (
                                <div className="text-sm text-slate-400 italic px-2 py-1">No releases found.</div>
                              ) : (
                                <ul className="space-y-1">
                                  {projectReleases.map(release => (
                                    <li key={release.id} className="flex justify-between items-center p-1.5 hover:bg-white rounded-md border border-transparent hover:border-slate-200 transition-colors group/release">
                                      <div 
                                        className="flex items-center min-w-0 cursor-pointer flex-1 mr-2"
                                        onClick={() => navigate(`/${release.id}/planning`)}
                                        title={`Open ${release.name} Planning Dashboard`}
                                      >
                                        <Rocket size={12} className="text-slate-400 group-hover/release:text-blue-500 flex-shrink-0 mr-1.5 transition-colors" />
                                        <span className="font-medium text-slate-700 group-hover/release:text-blue-600 text-sm truncate transition-colors">{release.name}</span>
                                        <span className={`ml-1.5 px-1 py-0.5 text-[9px] font-semibold uppercase rounded flex-shrink-0 ${
                                          release.status === 'Active' ? 'bg-green-100 text-green-700' :
                                          release.status === 'Planning' ? 'bg-blue-100 text-blue-700' :
                                          'bg-slate-200 text-slate-600'
                                        }`}>
                                          {release.status}
                                        </span>
                                      </div>
                                      <div className="flex space-x-0.5 opacity-0 group-hover/release:opacity-100 transition-opacity flex-shrink-0">
                                        {!!release.isArchived && (
                                          <span className="bg-slate-200 text-slate-600 px-1 py-0.5 rounded text-[9px] font-medium mr-1 flex items-center">Arch</span>
                                        )}
                                        {canEdit && (
                                          <>
                                        <button onClick={() => handleToggleArchiveRelease(release.id, !!release.isArchived)} className="text-slate-400 hover:text-amber-500 p-1 rounded hover:bg-amber-50" title="Toggle Archive">
                                          {!!release.isArchived ? <ArchiveRestore size={12} /> : <Archive size={12} />}
                                        </button>
                                        <button onClick={() => openEditRelease(release)} className="text-slate-400 hover:text-blue-500 p-1 rounded hover:bg-blue-50">
                                          <Edit2 size={12} />
                                        </button>
                                        <button onClick={() => handleDeleteRelease(release.id)} className="text-slate-400 hover:text-red-500 p-1 rounded hover:bg-red-50">
                                          <Trash2 size={12} />
                                        </button>
                                          </>
                                        )}
                                      </div>
                                    </li>
                                  ))}
                                </ul>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Project Modal */}
      {isProjectModalOpen && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-md overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex justify-between items-center">
              <h2 className="text-lg font-semibold text-slate-800">{editingProject ? 'Edit Project' : 'New Project'}</h2>
              <button onClick={() => setIsProjectModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <XCircle size={20} />
              </button>
            </div>
            
            <form 
              className="p-6"
              onSubmit={async (e) => {
                e.preventDefault();
                const formData = new FormData(e.currentTarget);
                const name = formData.get('name') as string;
                let teamId = formData.get('teamId') as string;
                const finalTeamId = teamId === '' ? undefined : teamId;
                if (editingProject) {
                  await updateProject(editingProject.id, { name, teamId: finalTeamId });
                } else {
                  if (!teamId) {
                    alert("Please select a Workspace.");
                    return;
                  }
                  await addProject({ name, teamId: finalTeamId });
                }
                setIsProjectModalOpen(false);
              }}
            >
              <div className="mb-4">
                <label className="block text-base font-medium text-slate-700 mb-1">Project Name</label>
                <input required name="name" defaultValue={editingProject?.name} className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-blue-500 focus:border-blue-500" />
              </div>
              <div className="mb-4">
                <label className="block text-base font-medium text-slate-700 mb-1">Workspace</label>
                <select name="teamId" defaultValue={editingProject?.teamId || activeTeam?.id || ''} className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-blue-500 focus:border-blue-500">
                  {editableTeams.map(t => (
                    <option key={t.id} value={t.id}>{t.name}</option>
                  ))}
                  <option value="">Unassigned</option>
                </select>
              </div>

              <div className="flex justify-end space-x-3 mt-6">
                <button type="button" onClick={() => setIsProjectModalOpen(false)} className="px-4 py-2 border border-slate-300 rounded-md text-slate-700 hover:bg-slate-50 font-medium text-base">Cancel</button>
                <button type="submit" className="px-4 py-2 bg-blue-500 text-white rounded-md hover:bg-blue-600 font-medium text-base">Save Project</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Release Modal */}
      {isReleaseModalOpen && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-md overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex justify-between items-center">
              <h2 className="text-lg font-semibold text-slate-800">{editingRelease ? 'Edit Release' : 'New Release'}</h2>
              <button onClick={() => setIsReleaseModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <XCircle size={20} />
              </button>
            </div>
            <form 
              className="p-6 space-y-4"
              onSubmit={async (e) => {
                e.preventDefault();
                const formData = new FormData(e.currentTarget);
                const payload = {
                  projectId: selectedProjectId,
                  name: formData.get('name') as string,
                  status: formData.get('status') as 'Planning' | 'Active' | 'Completed'
                };
                if (editingRelease) {
                  await updateRelease(editingRelease.id, payload);
                } else {
                  await addRelease(payload);
                }
                setIsReleaseModalOpen(false);
              }}
            >
              <div>
                <label className="block text-base font-medium text-slate-700 mb-1">Release Name</label>
                <input required name="name" defaultValue={editingRelease?.name} className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-blue-500 focus:border-blue-500" />
              </div>
              <div>
                <label className="block text-base font-medium text-slate-700 mb-1">Status</label>
                <select name="status" defaultValue={editingRelease?.status || 'Planning'} className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-blue-500 focus:border-blue-500">
                  <option value="Planning">Planning</option>
                  <option value="Active">Active</option>
                  <option value="Completed">Completed</option>
                </select>
              </div>
              <div className="flex justify-end space-x-3 mt-6">
                <button type="button" onClick={() => setIsReleaseModalOpen(false)} className="px-4 py-2 border border-slate-300 rounded-md text-slate-700 hover:bg-slate-50 font-medium text-base">Cancel</button>
                <button type="submit" className="px-4 py-2 bg-blue-500 text-white rounded-md hover:bg-blue-600 font-medium text-base">Save Release</button>
              </div>
            </form>
          </div>
        </div>
      )}
      <ConfirmModal 
        isOpen={confirmModal.isOpen}
        title={confirmModal.title}
        message={confirmModal.message}
        confirmText="Delete Permanently"
        onConfirm={confirmDelete}
        onCancel={() => setConfirmModal({ isOpen: false, type: null, id: null, title: '', message: '' })}
      />
    </div>
  );
}
