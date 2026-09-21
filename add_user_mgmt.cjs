const fs = require('fs');

let content = fs.readFileSync('src/pages/Settings.tsx', 'utf8');

// Add supabase import
content = content.replace(
  "import { AppRole } from '../types';",
  "import { AppRole } from '../types';\nimport { supabase } from '../lib/supabase';"
);
content = content.replace(
  "import React, { useState } from 'react';",
  "import React, { useState, useEffect } from 'react';"
);

// Add state and fetch logic
const stateAndFetch = `  // User Management State
  const [platformUsers, setPlatformUsers] = useState<any[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);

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

  const handleDeleteUser = async (userId: string) => {
    if (userId === profile?.uid) {
      alert("You cannot delete your own account from this view.");
      return;
    }
    if (window.confirm('Are you sure you want to permanently remove this user from the platform? This will revoke all their access globally.')) {
      try {
        const { error } = await supabase.rpc('delete_user_completely', { user_id_to_delete: userId });
        if (error) {
           console.warn("RPC failed, falling back to public.users delete", error);
           const { error: fallbackError } = await supabase.from('users').delete().eq('id', userId);
           if (fallbackError) throw fallbackError;
        }
        setPlatformUsers(prev => prev.filter(u => u.id !== userId));
      } catch (err: any) {
        alert("Failed to delete user: " + err.message);
      }
    }
  };

  // Role Management State`;

content = content.replace(/  \/\/ Role Management State/, stateAndFetch);

// Add UI section
const uiSection = `      </div>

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
                  <div className="flex items-center">
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-700 mr-4 border border-slate-200">
                      {u.role || 'user'}
                    </span>
                    <button
                      onClick={() => handleDeleteUser(u.id)}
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

      <div className="bg-white rounded-lg shadow border border-slate-200 overflow-hidden">`;

content = content.replace(
  /      <\/div>\n\n      <div className="bg-white rounded-lg shadow border border-slate-200 overflow-hidden">\n        <div className="p-6 flex justify-between items-center border-b border-slate-200">\n            <h2 className="text-lg font-medium text-slate-800">Role Management<\/h2>/,
  uiSection + '\n        <div className="p-6 flex justify-between items-center border-b border-slate-200">\n            <h2 className="text-lg font-medium text-slate-800">Role Management</h2>'
);

fs.writeFileSync('src/pages/Settings.tsx', content);
console.log("Settings.tsx updated");
