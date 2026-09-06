import React, { useState } from 'react';
import { useQA } from '../context/QAContext';
import { useWorkspace } from '../context/WorkspaceContext';
import { Plus, Edit2, Trash2, Folder, Rocket, XCircle } from 'lucide-react';
import { Project, Release } from '../types';

export default function Projects() {
  const { projects, releases, addProject, updateProject, deleteProject, addRelease, updateRelease, deleteRelease } = useQA();
  const { activeTeam } = useWorkspace();
  
  const [isProjectModalOpen, setIsProjectModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);

  const [isReleaseModalOpen, setIsReleaseModalOpen] = useState(false);
  const [editingRelease, setEditingRelease] = useState<Release | null>(null);
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');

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

  const handleDeleteProject = async (id: string) => {
    if (confirm('Are you sure you want to delete this project? All associated releases will remain but become orphaned.')) {
      await deleteProject(id);
    }
  };

  const handleDeleteRelease = async (id: string) => {
    if (confirm('Are you sure you want to delete this release?')) {
      await deleteRelease(id);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-semibold text-slate-800">Projects & Releases</h1>
          <p className="text-sm text-slate-500 mt-1">Manage your workspace projects and their versions.</p>
        </div>
        <button 
          onClick={openNewProject}
          className="bg-blue-500 hover:bg-blue-600 text-white px-4 py-2 rounded-md font-medium transition-colors flex items-center text-sm"
        >
          <Plus size={18} className="mr-2" />
          New Project
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {projects.map(project => {
          const projectReleases = releases.filter(r => r.projectId === project.id);
          return (
            <div key={project.id} className="bg-white rounded-lg shadow-sm border border-slate-200 overflow-hidden flex flex-col">
              <div className="p-4 border-b border-slate-100 bg-slate-50 flex justify-between items-center">
                <div className="flex items-center">
                  <Folder size={18} className="text-slate-500 mr-2" />
                  <h3 className="font-semibold text-slate-800">{project.name}</h3>
                </div>
                <div className="flex space-x-1">
                  <button onClick={() => openEditProject(project)} className="text-slate-400 hover:text-blue-500 p-1">
                    <Edit2 size={16} />
                  </button>
                  <button onClick={() => handleDeleteProject(project.id)} className="text-slate-400 hover:text-red-500 p-1">
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
              <div className="p-4 flex-1">
                <div className="flex justify-between items-center mb-3">
                  <h4 className="text-xs font-semibold text-slate-500 uppercase">Releases</h4>
                  <button 
                    onClick={() => openNewRelease(project.id)}
                    className="text-xs text-blue-600 hover:text-blue-800 font-medium flex items-center"
                  >
                    <Plus size={14} className="mr-1" /> Add Release
                  </button>
                </div>
                {projectReleases.length === 0 ? (
                  <div className="text-sm text-slate-400 italic py-2">No releases found.</div>
                ) : (
                  <ul className="space-y-2 text-sm">
                    {projectReleases.map(release => (
                      <li key={release.id} className="flex justify-between items-center p-2 hover:bg-slate-50 rounded-md border border-transparent hover:border-slate-100 transition-colors">
                        <div className="flex items-center">
                          <Rocket size={14} className="text-slate-400 mr-2" />
                          <span className="font-medium text-slate-700">{release.name}</span>
                          <span className={`ml-2 px-1.5 py-0.5 text-[10px] font-semibold uppercase rounded-full ${
                            release.status === 'Active' ? 'bg-green-100 text-green-700' :
                            release.status === 'Planning' ? 'bg-blue-100 text-blue-700' :
                            'bg-slate-100 text-slate-600'
                          }`}>
                            {release.status}
                          </span>
                        </div>
                        <div className="flex space-x-1 opacity-0 group-hover:opacity-100 transition-opacity hover:opacity-100">
                           <button onClick={() => openEditRelease(release)} className="text-slate-400 hover:text-blue-500 p-1">
                            <Edit2 size={14} />
                          </button>
                          <button onClick={() => handleDeleteRelease(release.id)} className="text-slate-400 hover:text-red-500 p-1">
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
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
                const name = new FormData(e.currentTarget).get('name') as string;
                if (editingProject) {
                  await updateProject(editingProject.id, { name });
                } else {
                  if (!activeTeam) {
                    alert("Please create or select a Team Workspace first.");
                    return;
                  }
                  await addProject({ name, teamId: activeTeam.id });
                }
                setIsProjectModalOpen(false);
              }}
            >
              <div className="mb-4">
                <label className="block text-sm font-medium text-slate-700 mb-1">Project Name</label>
                <input required name="name" defaultValue={editingProject?.name} className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-blue-500 focus:border-blue-500" />
              </div>
              <div className="flex justify-end space-x-3 mt-6">
                <button type="button" onClick={() => setIsProjectModalOpen(false)} className="px-4 py-2 border border-slate-300 rounded-md text-slate-700 hover:bg-slate-50 font-medium text-sm">Cancel</button>
                <button type="submit" className="px-4 py-2 bg-blue-500 text-white rounded-md hover:bg-blue-600 font-medium text-sm">Save Project</button>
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
                <label className="block text-sm font-medium text-slate-700 mb-1">Release Name</label>
                <input required name="name" defaultValue={editingRelease?.name} className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-blue-500 focus:border-blue-500" />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Status</label>
                <select name="status" defaultValue={editingRelease?.status || 'Planning'} className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-blue-500 focus:border-blue-500">
                  <option value="Planning">Planning</option>
                  <option value="Active">Active</option>
                  <option value="Completed">Completed</option>
                </select>
              </div>
              <div className="flex justify-end space-x-3 mt-6">
                <button type="button" onClick={() => setIsReleaseModalOpen(false)} className="px-4 py-2 border border-slate-300 rounded-md text-slate-700 hover:bg-slate-50 font-medium text-sm">Cancel</button>
                <button type="submit" className="px-4 py-2 bg-blue-500 text-white rounded-md hover:bg-blue-600 font-medium text-sm">Save Release</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
