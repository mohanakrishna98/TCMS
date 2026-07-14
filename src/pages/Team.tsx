import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { db } from '../lib/firebase';
import { collection, getDocs, doc, updateDoc } from 'firebase/firestore';
import { Users, Shield, User, Copy, Check } from 'lucide-react';

export default function Team() {
  const { profile } = useAuth();
  const [users, setUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    fetchUsers();
  }, []);

  const fetchUsers = async () => {
    try {
      const querySnapshot = await getDocs(collection(db, 'users'));
      const usersData = querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setUsers(usersData);
    } catch (err) {
      console.error('Error fetching users:', err);
    } finally {
      setLoading(false);
    }
  };

  const promoteToAdmin = async (userId: string) => {
    if (profile?.role !== 'admin') return;
    try {
      await updateDoc(doc(db, 'users', userId), { role: 'admin' });
      fetchUsers(); // refresh
    } catch (err) {
      console.error('Error updating role:', err);
    }
  };
  
  const demoteToUser = async (userId: string) => {
    if (profile?.role !== 'admin') return;
    try {
      await updateDoc(doc(db, 'users', userId), { role: 'user' });
      fetchUsers(); // refresh
    } catch (err) {
      console.error('Error updating role:', err);
    }
  };

  const handleCopyLink = () => {
    const link = window.location.origin;
    navigator.clipboard.writeText(link);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="flex flex-col h-full space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-slate-800">Team Management</h1>
          <p className="text-sm text-slate-500 mt-1">Manage team members and roles.</p>
        </div>
        
        {profile?.role === 'admin' && (
          <button 
            onClick={handleCopyLink}
            className="bg-blue-500 hover:bg-blue-600 text-white px-4 py-2 rounded-md font-medium transition-colors flex items-center text-sm"
          >
            {copied ? <Check size={18} className="mr-2" /> : <Copy size={18} className="mr-2" />}
            {copied ? 'Link Copied!' : 'Copy Invite Link'}
          </button>
        )}
      </div>

      <div className="bg-white rounded-lg border border-slate-200 overflow-hidden flex-1 flex flex-col">
        {loading ? (
          <div className="p-8 text-center text-slate-500">Loading team members...</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200">
              <thead className="bg-slate-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">User</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Role</th>
                  {profile?.role === 'admin' && (
                    <th className="px-6 py-3 text-right text-xs font-medium text-slate-500 uppercase tracking-wider">Actions</th>
                  )}
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-slate-200">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex items-center">
                        <div className="h-10 w-10 rounded-full bg-slate-100 flex items-center justify-center text-slate-500 font-medium mr-3">
                          {u.displayName ? u.displayName.substring(0, 2).toUpperCase() : 'U'}
                        </div>
                        <div>
                          <div className="text-sm font-medium text-slate-900">{u.displayName || 'Unknown User'}</div>
                          <div className="text-sm text-slate-500">{u.email}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${
                        u.role === 'admin' ? 'bg-purple-100 text-purple-800' : 'bg-green-100 text-green-800'
                      }`}>
                        {u.role === 'admin' ? (
                          <><Shield size={12} className="mr-1 mt-0.5" /> Admin</>
                        ) : (
                          <><User size={12} className="mr-1 mt-0.5" /> User</>
                        )}
                      </span>
                    </td>
                    {profile?.role === 'admin' && (
                      <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                        {u.role === 'user' ? (
                          <button onClick={() => promoteToAdmin(u.id)} className="text-blue-600 hover:text-blue-900">
                            Make Admin
                          </button>
                        ) : (
                          <button 
                            onClick={() => demoteToUser(u.id)} 
                            className={`text-slate-600 hover:text-slate-900 ${u.id === profile.uid ? 'opacity-50 cursor-not-allowed' : ''}`}
                            disabled={u.id === profile.uid} // prevent demoting self
                          >
                            Remove Admin
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
