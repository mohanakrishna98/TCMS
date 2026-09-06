import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useSettings } from '../context/SettingsContext';
import { supabase } from '../lib/supabase';
import { Save, User } from 'lucide-react';

export default function Profile() {
  const { profile, user } = useAuth();
  const { settings } = useSettings();
  
  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState(false);

  const restriction = settings.profileRestriction || 'none';
  const isAdmin = profile?.permissions?.manageSettings;

  // Admins bypass profile restrictions
  const isHidden = !isAdmin && restriction === 'hidden';
  const isReadonly = !isAdmin && restriction === 'readonly';

  if (isHidden) {
    return <div className="p-8 text-center text-slate-500">You do not have access to view this page.</div>;
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadonly) return;
    
    setSaving(true);
    setSuccess(false);
    try {
      const { error } = await supabase.from('users').update({ displayName }).eq('id', profile?.uid);
      if (error) throw error;
      
      // Update auth meta data as well
      await supabase.auth.updateUser({ data: { displayName } });
      
      setSuccess(true);
      setTimeout(() => setSuccess(false), 3000);
    } catch (err) {
      console.error("Error updating profile:", err);
      alert("Failed to update profile");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-800">My Profile</h1>
      </div>

      <div className="bg-white rounded-lg shadow border border-slate-200 overflow-hidden">
        <div className="p-6 flex items-center space-x-4 border-b border-slate-200">
          <div className="w-16 h-16 bg-blue-100 text-blue-600 rounded-full flex items-center justify-center">
            <User size={32} />
          </div>
          <div>
            <h2 className="text-xl font-medium text-slate-800">{profile?.displayName || 'User'}</h2>
            <div className="text-sm text-slate-500">{user?.email}</div>
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-400 mt-1">{profile?.role}</div>
          </div>
        </div>
        
        <form onSubmit={handleSave} className="p-6 space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700">Email Address</label>
            <input 
              type="text" 
              disabled 
              value={user?.email || ''} 
              className="mt-1 block w-full rounded-md border-slate-300 bg-slate-50 shadow-sm focus:border-blue-500 focus:ring-blue-500 sm:text-sm text-slate-500"
            />
            <p className="mt-1 text-xs text-slate-500">Email cannot be changed.</p>
          </div>
          
          <div>
            <label className="block text-sm font-medium text-slate-700">Display Name</label>
            <input 
              type="text" 
              disabled={isReadonly}
              value={displayName} 
              onChange={e => setDisplayName(e.target.value)}
              className="mt-1 block w-full rounded-md border-slate-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 sm:text-sm disabled:bg-slate-50 disabled:text-slate-500"
              required
            />
          </div>

          {!isReadonly && (
            <div className="pt-4 flex justify-end">
              <button
                type="submit"
                disabled={saving || !displayName.trim()}
                className="flex items-center px-4 py-2 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50"
              >
                <Save size={16} className="mr-2" />
                {saving ? 'Saving...' : 'Save Profile'}
              </button>
            </div>
          )}
          {success && <div className="text-sm text-green-600 text-right">Profile updated successfully!</div>}
        </form>
      </div>
    </div>
  );
}
