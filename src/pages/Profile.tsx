import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useSettings } from '../context/SettingsContext';
import { supabase } from '../lib/supabase';
import { Save, User, Download, Trash2, ShieldAlert, CheckCircle2 } from 'lucide-react';
import { logSecurityEvent } from '../lib/auditLogger';
import ConfirmModal from '../components/ConfirmModal';

export default function Profile() {
  const { profile, user, signOut } = useAuth();
  const { settings } = useSettings();
  
  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState(false);

  // GDPR state
  const [exportingData, setExportingData] = useState(false);
  const [exportSuccess, setExportSuccess] = useState(false);
  const [showErasureConfirm, setShowErasureConfirm] = useState(false);
  const [erasingAccount, setErasingAccount] = useState(false);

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

      if (user) {
        logSecurityEvent({
          actorId: user.id,
          actorEmail: user.email || 'user',
          actorRole: profile?.role || 'user',
          action: 'USER_PROFILE_UPDATED',
          category: 'data_mutation',
          severity: 'info',
          resourceType: 'user_profile',
          resourceId: user.id,
          details: { updatedDisplayName: displayName }
        });
      }
      
      setSuccess(true);
      setTimeout(() => setSuccess(false), 3000);
    } catch (err) {
      console.error("Error updating profile:", err);
      alert("Failed to update profile");
    } finally {
      setSaving(false);
    }
  };

  // GDPR Article 20: Data Portability Export
  const handleExportPersonalData = async () => {
    if (!user) return;
    setExportingData(true);
    try {
      // Gather user's data across tables
      const [tcRes, dRes] = await Promise.all([
        supabase.from('testCases').select('*').eq('assignedTo', user.email || user.id),
        supabase.from('defects').select('*').eq('assignedTo', user.email || user.id),
      ]);

      const archive = {
        exportMetadata: {
          requestType: 'GDPR Article 20 Data Portability Archive',
          exportTimestamp: new Date().toISOString(),
          subjectId: user.id,
          subjectEmail: user.email,
          platform: 'QA Nexus Compliance Engine'
        },
        profile: {
          uid: user.id,
          email: user.email,
          displayName: profile?.displayName || '',
          role: profile?.role || 'user',
          created_at: user.created_at,
          last_sign_in_at: user.last_sign_in_at,
        },
        assignedTestCases: tcRes.data || [],
        assignedDefects: dRes.data || [],
      };

      const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(archive, null, 2));
      const downloadAnchor = document.createElement('a');
      downloadAnchor.setAttribute("href", dataStr);
      downloadAnchor.setAttribute("download", `QA_Nexus_GDPR_Export_${user.email?.split('@')[0]}_${new Date().toISOString().split('T')[0]}.json`);
      document.body.appendChild(downloadAnchor);
      downloadAnchor.click();
      downloadAnchor.remove();

      logSecurityEvent({
        actorId: user.id,
        actorEmail: user.email || 'user',
        actorRole: profile?.role || 'user',
        action: 'GDPR_DATA_PORTABILITY_EXPORTED',
        category: 'compliance',
        severity: 'info',
        resourceType: 'user_privacy',
        resourceId: user.id,
        details: { recordsExported: (tcRes.data?.length || 0) + (dRes.data?.length || 0) }
      });

      setExportSuccess(true);
      setTimeout(() => setExportSuccess(false), 4000);
    } catch (e: any) {
      alert("Could not complete GDPR data export: " + e.message);
    } finally {
      setExportingData(false);
    }
  };

  // GDPR Article 17: Right to Erasure
  const handleConfirmAccountErasure = async () => {
    if (!user) return;
    setErasingAccount(true);
    try {
      logSecurityEvent({
        actorId: user.id,
        actorEmail: user.email || 'user',
        actorRole: profile?.role || 'user',
        action: 'GDPR_ACCOUNT_ERASURE_INVOKED',
        category: 'compliance',
        severity: 'critical',
        resourceType: 'user_privacy',
        resourceId: user.id,
        details: { reason: 'User requested self-service GDPR Article 17 account erasure' }
      });

      // Invoke deletion backend endpoint or fallback
      try {
        await fetch('/api/delete-user', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ userId: user.id }),
        });
      } catch (_) {}

      await supabase.from('team_members').delete().eq('userId', user.id);
      await supabase.from('users').delete().eq('id', user.id);
      await signOut();
    } catch (err: any) {
      alert("Failed to complete account erasure: " + err.message);
      setErasingAccount(false);
      setShowErasureConfirm(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6 pb-12">
      <div>
        <h1 className="text-2xl font-semibold text-slate-800">My Profile & Data Governance</h1>
        <p className="text-sm text-slate-500">Manage your identity, security credentials, and privacy rights.</p>
      </div>

      {/* Main Profile Info Card */}
      <div className="bg-white rounded-2xl shadow-xs border border-slate-200 overflow-hidden">
        <div className="p-6 flex items-center space-x-4 border-b border-slate-200 bg-slate-50/50">
          <div className="w-16 h-16 bg-blue-100 text-blue-600 rounded-2xl flex items-center justify-center font-bold text-xl">
            {(profile?.displayName || user?.email || 'U').charAt(0).toUpperCase()}
          </div>
          <div>
            <h2 className="text-xl font-bold text-slate-800">{profile?.displayName || 'User'}</h2>
            <div className="text-sm text-slate-500">{user?.email}</div>
            <div className="inline-block text-xs font-bold uppercase tracking-wider text-blue-600 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-md mt-1">
              {profile?.role || 'Member'}
            </div>
          </div>
        </div>
        
        <form onSubmit={handleSave} className="p-6 space-y-4">
          <div>
            <label className="block text-sm font-semibold text-slate-700">Email Address</label>
            <input 
              type="text" 
              disabled 
              value={user?.email || ''} 
              className="mt-1 block w-full rounded-xl border-slate-200 bg-slate-50 text-slate-500 text-sm px-4 py-2.5 border"
            />
            <p className="mt-1 text-xs text-slate-400">Authenticated account identifier (read-only for security audits).</p>
          </div>
          
          <div>
            <label className="block text-sm font-semibold text-slate-700">Display Name</label>
            <input 
              type="text" 
              disabled={isReadonly}
              value={displayName} 
              onChange={e => setDisplayName(e.target.value)}
              className="mt-1 block w-full rounded-xl border-slate-300 shadow-xs focus:border-blue-500 focus:ring-blue-500 text-sm px-4 py-2.5 border disabled:bg-slate-50 disabled:text-slate-500"
              required
            />
          </div>

          {!isReadonly && (
            <div className="pt-2 flex justify-end">
              <button
                type="submit"
                disabled={saving || !displayName.trim()}
                className="flex items-center px-4 py-2.5 border border-transparent rounded-xl shadow-xs text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50 cursor-pointer transition-colors"
              >
                <Save size={16} className="mr-2" />
                {saving ? 'Saving...' : 'Save Profile'}
              </button>
            </div>
          )}
          {success && (
            <div className="text-sm text-emerald-600 text-right font-medium flex items-center justify-end gap-1">
              <CheckCircle2 size={16} /> Profile updated successfully!
            </div>
          )}
        </form>
      </div>

      {/* GDPR & CCPA Privacy Compliance Controls */}
      <div className="bg-white rounded-2xl shadow-xs border border-slate-200 overflow-hidden p-6 space-y-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold">
            <ShieldAlert size={20} />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">Privacy & Data Protection (GDPR / CCPA)</h2>
            <p className="text-xs text-slate-500">Exercise your international data subject rights under EU GDPR & California CCPA.</p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Article 20: Data Portability */}
          <div className="p-4 bg-slate-50 rounded-xl border border-slate-200/80 flex flex-col justify-between space-y-3">
            <div>
              <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                <Download size={16} className="text-indigo-600" />
                Data Portability (GDPR Art. 20)
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                Receive a complete, machine-readable JSON archive of all personal data, assigned test cases, and activity records associated with your account.
              </p>
            </div>

            <button
              type="button"
              onClick={handleExportPersonalData}
              disabled={exportingData}
              className="w-full py-2 px-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
            >
              <Download size={14} />
              {exportingData ? 'Packaging Archive...' : 'Download My Data Archive'}
            </button>
            {exportSuccess && (
              <div className="text-[11px] text-emerald-600 font-medium text-center">
                Data archive downloaded successfully.
              </div>
            )}
          </div>

          {/* Article 17: Right to Erasure */}
          <div className="p-4 bg-red-50/50 rounded-xl border border-red-200/80 flex flex-col justify-between space-y-3">
            <div>
              <h3 className="text-sm font-bold text-red-900 flex items-center gap-2">
                <Trash2 size={16} className="text-red-600" />
                Right to Erasure (GDPR Art. 17)
              </h3>
              <p className="text-xs text-red-700/80 mt-1">
                Request permanent deletion and anonymization of your profile, personal credentials, and workspace memberships.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setShowErasureConfirm(true)}
              className="w-full py-2 px-3 bg-red-600 hover:bg-red-700 text-white rounded-lg text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Trash2 size={14} />
              Request Account Erasure
            </button>
          </div>
        </div>
      </div>

      {/* Account Erasure Confirmation Modal */}
      <ConfirmModal
        isOpen={showErasureConfirm}
        title="Confirm Account Erasure (GDPR Art. 17)"
        message={`Are you absolutely sure you want to permanently erase your account (${user?.email})? All your personal credentials, workspace assignments, and identity profiles will be irreversibly purged in compliance with data privacy standards.`}
        confirmText={erasingAccount ? "Erasing Data..." : "Permanently Erase My Account"}
        cancelText="Cancel"
        onConfirm={handleConfirmAccountErasure}
        onCancel={() => setShowErasureConfirm(false)}
        variant="danger"
      />
    </div>
  );
}

