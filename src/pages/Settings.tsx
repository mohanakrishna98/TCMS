import React, { useState, useEffect } from 'react';
import { useSettings } from '../context/SettingsContext';
import { useAuth } from '../context/AuthContext';
import { Save, AlertCircle, Plus, Edit2, Trash2, X } from 'lucide-react';
import { AppRole } from '../types';
import ConfirmModal from '../components/ConfirmModal';
import { supabase } from '../lib/supabase';

export default function Settings() {
  const { profile, refreshProfile } = useAuth();
  const { settings, updateSettings, roles, createRole, updateRole, deleteRole } = useSettings();
  
  const [testCasesHiddenColumns, setTestCasesHiddenColumns] = useState<string[]>(settings.testCasesHiddenColumns || []);
  const [defectsHiddenColumns, setDefectsHiddenColumns] = useState<string[]>(settings.defectsHiddenColumns || []);
  const [profileRestriction, setProfileRestriction] = useState<'none'|'readonly'|'hidden'>(settings.profileRestriction || 'none');
  
  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState(false);

  // User Management State
  const [platformUsers, setPlatformUsers] = useState<any[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [userToDelete, setUserToDelete] = useState<{ id: string; name: string; email: string } | null>(null);
  const [isDeletingUser, setIsDeletingUser] = useState(false);

  useEffect(() => {
    if (profile?.permissions?.manageSettings) {
      fetchPlatformUsers();
    }
  }, [profile]);

  const fetchPlatformUsers = async () => {
    setLoadingUsers(true);
    const { data } = await supabase.from('users').select('*').order('displayName', { ascending: true });
    if (data) {
      setPlatformUsers(data);
    }
    setLoadingUsers(false);
  };

  const handleDeleteUser = (u: any) => {
    if (u.id === profile?.uid) {
      alert("You cannot delete your own account from this view.");
      return;
    }
    setUserToDelete({ id: u.id, name: u.displayName || 'Unnamed User', email: u.email });
  };

  const confirmDeleteUser = async () => {
    if (!userToDelete) return;
    setIsDeletingUser(true);
    try {
      try {
        const res = await fetch('/api/delete-user', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ userId: userToDelete.id }),
        });
        if (res.ok) {
          setPlatformUsers(prev => prev.filter(u => u.id !== userToDelete.id));
          setUserToDelete(null);
          return;
        }
      } catch (apiErr) {
        console.warn('API delete-user unavailable, falling back to direct supabase delete:', apiErr);
      }

      const { error: dbError } = await supabase.from('users').delete().eq('id', userToDelete.id);
      if (dbError) throw dbError;

      setPlatformUsers(prev => prev.filter(u => u.id !== userToDelete.id));
      setUserToDelete(null);
    } catch (err: any) {
      alert("Failed to delete user: " + err.message);
    } finally {
      setIsDeletingUser(false);
    }
  };

  const [updatingUserId, setUpdatingUserId] = useState<string | null>(null);

  const handleUpdateUserRole = async (userId: string, newRole: string) => {
    setUpdatingUserId(userId);
    try {
      const matchedRole = roles.find(r => r.name.toLowerCase() === newRole.toLowerCase());
      const roleId = matchedRole ? matchedRole.id : (newRole === 'admin' ? '00000000-0000-0000-0000-000000000001' : null);

      try {
        const res = await fetch('/api/update-user-role', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ userId, role: newRole, roleId }),
        });
        if (res.ok) {
          setPlatformUsers(prev => prev.map(u => u.id === userId ? { ...u, role: newRole, roleId } : u));
          return;
        }
      } catch (e) {
        console.warn('Backend update-user-role API error, fallback to direct supabase:', e);
      }

      // fallback
      const { error } = await supabase.from('users').update({ role: newRole, roleId }).eq('id', userId);
      if (error) throw error;
      setPlatformUsers(prev => prev.map(u => u.id === userId ? { ...u, role: newRole, roleId } : u));
    } catch (err: any) {
      alert("Failed to update user role: " + err.message);
    } finally {
      setUpdatingUserId(null);
    }
  };

  // Role Management State
  const [editingRole, setEditingRole] = useState<Partial<AppRole> | null>(null);

  if (!profile?.permissions?.manageSettings) {
    return <div className="p-8 text-center text-slate-500">You do not have permission to view this page.</div>;
  }

  const handleSaveGlobal = async () => {
    setSaving(true);
    setSuccess(false);
    await updateSettings({
      testCasesHiddenColumns,
      defectsHiddenColumns,
      profileRestriction
    });
    setSaving(false);
    setSuccess(true);
    setTimeout(() => setSuccess(false), 3000);
  };

  const handleSaveRole = async () => {
    if (!editingRole?.name) return;
    try {
      if (editingRole.id) {
        await updateRole(editingRole.id, editingRole);
      } else {
        await createRole(editingRole.name, editingRole.permissions || {
          manageSettings: false, manageTeam: false, viewTestCases: true, viewDefects: true, editProfile: true
        });
      }
      setEditingRole(null);
      await refreshProfile();
    } catch (err) {
      console.error(err);
      alert("Failed to save role. Make sure the database schema is updated.");
    }
  };

  const toggleColumn = (setter: React.Dispatch<React.SetStateAction<string[]>>, col: string) => {
    setter(prev => prev.includes(col) ? prev.filter(c => c !== col) : [...prev, col]);
  };

  const availableTestColumns = ['ID', 'Test Case', 'Functionality', 'Steps', 'Expected Result', 'Actual Result', 'Assigned To', 'Status', 'Comments'];
  const availableDefectColumns = ['ID', 'Title & Description', 'Severity', 'Priority', 'Assigned To', 'Status'];

  return (
    <div className="max-w-4xl mx-auto space-y-8 pb-12">
      <div>
        <h1 className="text-2xl font-semibold text-slate-800">Settings</h1>
        <p className="text-sm text-slate-500 mt-1">Manage global application settings and access control.</p>
      </div>

      <div className="bg-white rounded-lg shadow border border-slate-200 overflow-hidden">
        <div className="p-6 border-b border-slate-200">
          <h2 className="text-lg font-medium text-slate-800 mb-4">View Customization</h2>
          
          <div className="space-y-6">
            <div>
              <h3 className="text-sm font-semibold text-slate-700 mb-2">Test Cases Hidden Columns</h3>
              <div className="flex flex-wrap gap-2">
                {availableTestColumns.map(col => (
                  <label key={col} className="flex items-center space-x-2 bg-slate-50 px-3 py-1.5 rounded border border-slate-200 cursor-pointer hover:bg-slate-100">
                    <input 
                      type="checkbox" 
                      checked={testCasesHiddenColumns.includes(col)} 
                      onChange={() => toggleColumn(setTestCasesHiddenColumns, col)}
                      className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                    <span className="text-sm text-slate-700">Hide {col}</span>
                  </label>
                ))}
              </div>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-slate-700 mb-2">Defects Hidden Columns</h3>
              <div className="flex flex-wrap gap-2">
                {availableDefectColumns.map(col => (
                  <label key={col} className="flex items-center space-x-2 bg-slate-50 px-3 py-1.5 rounded border border-slate-200 cursor-pointer hover:bg-slate-100">
                    <input 
                      type="checkbox" 
                      checked={defectsHiddenColumns.includes(col)} 
                      onChange={() => toggleColumn(setDefectsHiddenColumns, col)}
                      className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                    <span className="text-sm text-slate-700">Hide {col}</span>
                  </label>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="p-6 border-b border-slate-200">
          <h2 className="text-lg font-medium text-slate-800 mb-4">Security & Access</h2>
          
          <div>
            <h3 className="text-sm font-semibold text-slate-700 mb-2">Profile Restrictions</h3>
            <select 
              value={profileRestriction}
              onChange={(e) => setProfileRestriction(e.target.value as any)}
              className="mt-1 block w-full pl-3 pr-10 py-2 text-base border-slate-300 focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm rounded-md bg-white"
            >
              <option value="none">Allow users to view and edit their profile</option>
              <option value="readonly">Users can view but not edit their profile</option>
              <option value="hidden">Hide profile page from users completely</option>
            </select>
          </div>
        </div>

        <div className="bg-slate-50 p-4 flex items-center justify-end space-x-3">
          {success && <span className="text-sm text-green-600 flex items-center"><CheckIcon className="w-4 h-4 mr-1" /> Saved successfully</span>}
          <button
            onClick={handleSaveGlobal}
            disabled={saving}
            className="flex items-center px-4 py-2 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50"
          >
            <Save size={16} className="mr-2" />
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>
      </div>

      <div className="bg-white rounded-lg shadow border border-slate-200 overflow-hidden">
        <div className="p-6 border-b border-slate-200">
          <h2 className="text-lg font-medium text-slate-800">Platform Users</h2>
          <p className="text-sm text-slate-500 mt-1">Manage global access for all users on the platform.</p>
        </div>
        
        <div className="p-0">
          {loadingUsers ? (
            <div className="p-6 text-center text-slate-500">Loading users...</div>
          ) : platformUsers.length === 0 ? (
            <div className="p-6 text-center text-slate-500">No users found.</div>
          ) : (
            <div className="divide-y divide-slate-200">
              {platformUsers.map(u => (
                <div key={u.id} className="p-4 flex items-center justify-between hover:bg-slate-50">
                  <div className="flex items-center">
                    <div className="w-10 h-10 rounded-full bg-blue-100 flex items-center justify-center text-blue-700 font-bold mr-4">
                      {u.displayName ? u.displayName.substring(0, 2).toUpperCase() : 'U'}
                    </div>
                    <div>
                      <h4 className="font-medium text-slate-800">{u.displayName || 'Unknown User'}</h4>
                      <p className="text-sm text-slate-500">{u.email}</p>
                    </div>
                  </div>
                  <div className="flex items-center space-x-3">
                    {updatingUserId === u.id ? (
                      <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs text-slate-500 bg-slate-50 border border-slate-200">
                        <span className="w-3 h-3 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin"></span>
                        <span>Saving...</span>
                      </div>
                    ) : (
                      <select
                        value={u.role || 'user'}
                        disabled={u.id === profile?.uid}
                        onChange={(e) => handleUpdateUserRole(u.id, e.target.value)}
                        className="text-xs font-medium rounded-md px-2.5 py-1 border border-slate-300 bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer hover:border-slate-400 disabled:opacity-60 disabled:cursor-not-allowed"
                        title={u.id === profile?.uid ? "You cannot modify your own global role" : "Update user platform role"}
                      >
                        <option value="user">User</option>
                        <option value="admin">Admin</option>
                        <option value="manager">Manager</option>
                        {roles.filter(r => !['user', 'admin', 'manager'].includes(r.name.toLowerCase())).map(r => (
                          <option key={r.id} value={r.name}>{r.name}</option>
                        ))}
                      </select>
                    )}
                    <button
                      onClick={() => handleDeleteUser(u)}
                      className="text-red-500 hover:text-red-700 p-2 rounded-md hover:bg-red-50 transition-colors"
                      title="Permanently Delete User"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Delete User Confirmation Modal */}
      {userToDelete && (
        <div className="fixed inset-0 bg-slate-900/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="p-6">
              <div className="w-12 h-12 rounded-full bg-red-100 text-red-600 flex items-center justify-center mx-auto mb-4">
                <Trash2 size={24} />
              </div>
              <h3 className="text-lg font-bold text-slate-900 text-center mb-1">Delete User Account</h3>
              <p className="text-sm text-slate-500 text-center mb-4">
                Are you sure you want to permanently delete <strong className="text-slate-800">{userToDelete.name}</strong> ({userToDelete.email})?
              </p>
              <div className="p-3 bg-red-50 border border-red-200 rounded-md text-xs text-red-700 space-y-1">
                <div className="font-semibold flex items-center gap-1">
                  <AlertCircle size={14} />
                  <span>This action cannot be undone</span>
                </div>
                <div>• User will be removed from all workspaces</div>
                <div>• User profile and authentication access will be permanently revoked</div>
              </div>
            </div>
            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex justify-end space-x-3">
              <button
                type="button"
                disabled={isDeletingUser}
                onClick={() => setUserToDelete(null)}
                className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-200 rounded-md transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeletingUser}
                onClick={confirmDeleteUser}
                className="px-4 py-2 text-sm font-medium text-white bg-red-600 hover:bg-red-700 disabled:opacity-50 rounded-md transition-colors flex items-center gap-2 shadow-sm"
              >
                {isDeletingUser ? (
                  <>
                    <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                    <span>Deleting...</span>
                  </>
                ) : (
                  <span>Delete User Permanently</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="bg-white rounded-lg shadow border border-slate-200 overflow-hidden">
        <div className="p-6 flex justify-between items-center border-b border-slate-200">
            <h2 className="text-lg font-medium text-slate-800">Role Management</h2>
            <button 
              onClick={() => setEditingRole({ name: '', permissions: { manageSettings: false, manageTeam: false, viewTestCases: true, viewDefects: true, editProfile: true } })}
              className="flex items-center text-sm font-medium text-blue-600 hover:text-blue-700"
            >
              <Plus size={16} className="mr-1" /> Add Role
            </button>
        </div>
        
        <div className="p-6">
          {roles.length === 0 ? (
            <div className="p-4 bg-amber-50 border border-amber-200 rounded-md flex items-start">
              <AlertCircle size={20} className="text-amber-600 mt-0.5 mr-3 flex-shrink-0" />
              <div>
                <h4 className="text-sm font-medium text-amber-800">Database Setup Required</h4>
                <p className="text-sm text-amber-700 mt-1">
                  To use custom roles and permissions, you must run the provided SQL updates in your Supabase SQL Editor. 
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {roles.map(role => (
                  <div key={role.id} className="p-4 border border-slate-200 rounded-md flex justify-between items-start hover:border-blue-300 transition-colors bg-white">
                    <div>
                      <div className="font-semibold text-slate-800">{role.name}</div>
                      <div className="flex flex-wrap gap-2 mt-2">
                        {Object.entries(role.permissions).map(([key, val]) => val && (
                          <span key={key} className="px-2 py-1 bg-slate-100 text-slate-600 text-xs rounded-md border border-slate-200">
                            {key}
                          </span>
                        ))}
                      </div>
                    </div>
                    <div className="flex space-x-2">
                      <button onClick={() => setEditingRole(role)} className="p-1.5 text-slate-400 hover:text-blue-600 transition-colors"><Edit2 size={16} /></button>
                      <button onClick={() => deleteRole(role.id)} className="p-1.5 text-slate-400 hover:text-red-600 transition-colors"><Trash2 size={16} /></button>
                    </div>
                  </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {editingRole && (
        <div className="fixed inset-0 bg-slate-900/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-md overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex justify-between items-center">
              <h3 className="text-lg font-semibold text-slate-800">{editingRole.id ? 'Edit Role' : 'Create Role'}</h3>
              <button onClick={() => setEditingRole(null)} className="text-slate-400 hover:text-slate-600">
                <X size={20} />
              </button>
            </div>
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Role Name</label>
                <input 
                  type="text" 
                  value={editingRole.name} 
                  onChange={e => setEditingRole({ ...editingRole, name: e.target.value })}
                  className="w-full border border-slate-300 rounded-md px-3 py-2 text-sm focus:ring-blue-500 focus:border-blue-500"
                  placeholder="e.g. Viewer, Editor, Manager"
                />
              </div>
              
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">Permissions</label>
                <div className="space-y-2">
                  {['manageSettings', 'manageTeam', 'viewTestCases', 'viewDefects', 'editProfile'].map(perm => (
                    <label key={perm} className="flex items-center space-x-2">
                      <input 
                        type="checkbox"
                        checked={!!editingRole.permissions?.[perm]}
                        onChange={e => setEditingRole({
                          ...editingRole, 
                          permissions: { ...editingRole.permissions, [perm]: e.target.checked }
                        })}
                        className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                      />
                      <span className="text-sm text-slate-700">{perm}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>
            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex justify-end space-x-3">
              <button onClick={() => setEditingRole(null)} className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-md">Cancel</button>
              <button onClick={handleSaveRole} disabled={!editingRole.name} className="px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-md disabled:opacity-50">Save Role</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function CheckIcon(props: any) {
  return (
    <svg {...props} fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
    </svg>
  );
}
