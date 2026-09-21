import React, { createContext, useContext, useState, useEffect } from 'react';
import { TestCase, Defect, Project, Release } from '../types';
import { supabase } from '../lib/supabase';
import { useAuth } from './AuthContext';

interface QAContextType {
  projects: Project[];
  releases: Release[];
  testCases: TestCase[];
  defects: Defect[];
  addProject: (project: Omit<Project, 'id'>) => Promise<void>;
  updateProject: (id: string, updates: Partial<Project>) => Promise<void>;
  deleteProject: (id: string) => Promise<void>;
  addRelease: (release: Omit<Release, 'id'>) => Promise<void>;
  updateRelease: (id: string, release: Partial<Release>) => Promise<void>;
  deleteRelease: (id: string) => Promise<void>;
  addTestCase: (tc: Omit<TestCase, 'id' | 'updatedAt'>) => Promise<void>;
  updateTestCase: (id: string, tc: Partial<TestCase>) => Promise<void>;
  deleteTestCase: (id: string) => Promise<void>;
  deleteTestCases: (ids: string[]) => Promise<string[]>;
  addDefect: (defect: Omit<Defect, 'id' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  updateDefect: (id: string, defect: Partial<Defect>) => Promise<void>;
  deleteDefect: (id: string) => Promise<void>;
  loading: boolean;
}

const QAContext = createContext<QAContextType | undefined>(undefined);

export function QAProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [projects, setProjects] = useState<Project[]>([]);
  const [releases, setReleases] = useState<Release[]>([]);
  const [testCases, setTestCases] = useState<TestCase[]>([]);
  const [defects, setDefects] = useState<Defect[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchData = async () => {
    try {
      const [pRes, rRes, tRes, dRes] = await Promise.all([
        supabase.from('projects').select('*'),
        supabase.from('releases').select('*'),
        supabase.from('testCases').select('*'),
        supabase.from('defects').select('*'),
      ]);

      if (pRes.data) setProjects(pRes.data);
      if (rRes.data) setReleases(rRes.data);
      if (tRes.data) setTestCases(tRes.data);
      if (dRes.data) setDefects(dRes.data);
    } catch (err) {
      console.error("Error fetching data:", err);
    }
  };

  useEffect(() => {
    if (!user) {
      setProjects([]);
      setReleases([]);
      setTestCases([]);
      setDefects([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    fetchData().finally(() => setLoading(false));

    const pSub = supabase.channel('projects').on('postgres_changes', { event: '*', schema: 'public', table: 'projects' }, (payload) => {
      if (payload.eventType === 'INSERT') setProjects(prev => prev.some(p => p.id === payload.new.id) ? prev : [...prev, payload.new as Project]);
      else if (payload.eventType === 'UPDATE') setProjects(prev => prev.map(p => p.id === payload.new.id ? (payload.new as Project) : p));
      else if (payload.eventType === 'DELETE') setProjects(prev => prev.filter(p => p.id !== payload.old.id));
    }).subscribe();

    const rSub = supabase.channel('releases').on('postgres_changes', { event: '*', schema: 'public', table: 'releases' }, (payload) => {
      if (payload.eventType === 'INSERT') setReleases(prev => prev.some(r => r.id === payload.new.id) ? prev : [...prev, payload.new as Release]);
      else if (payload.eventType === 'UPDATE') setReleases(prev => prev.map(r => r.id === payload.new.id ? (payload.new as Release) : r));
      else if (payload.eventType === 'DELETE') setReleases(prev => prev.filter(r => r.id !== payload.old.id));
    }).subscribe();

    const tSub = supabase.channel('testCases').on('postgres_changes', { event: '*', schema: 'public', table: 'testCases' }, (payload) => {
      if (payload.eventType === 'INSERT') setTestCases(prev => prev.some(t => t.id === payload.new.id) ? prev : [...prev, payload.new as TestCase]);
      else if (payload.eventType === 'UPDATE') setTestCases(prev => prev.map(t => t.id === payload.new.id ? (payload.new as TestCase) : t));
      else if (payload.eventType === 'DELETE') setTestCases(prev => prev.filter(t => t.id !== payload.old.id));
    }).subscribe();

    const dSub = supabase.channel('defects').on('postgres_changes', { event: '*', schema: 'public', table: 'defects' }, (payload) => {
      if (payload.eventType === 'INSERT') setDefects(prev => prev.some(d => d.id === payload.new.id) ? prev : [...prev, payload.new as Defect]);
      else if (payload.eventType === 'UPDATE') setDefects(prev => prev.map(d => d.id === payload.new.id ? (payload.new as Defect) : d));
      else if (payload.eventType === 'DELETE') setDefects(prev => prev.filter(d => d.id !== payload.old.id));
    }).subscribe();

    return () => {
      supabase.removeChannel(pSub);
      supabase.removeChannel(rSub);
      supabase.removeChannel(tSub);
      supabase.removeChannel(dSub);
    };
  }, [user]);

  const addProject = async (project: Omit<Project, 'id'>) => {
    // teamId should be injected by the WorkspaceContext if not present
    const { data, error } = await supabase.from('projects').insert(project).select().single();
    if (error) {
      console.error('Error adding project:', error);
      throw error;
    }
    if (data) setProjects(prev => [...prev, data]);
  };

  const updateProject = async (id: string, updates: Partial<Project>) => {
    const { data } = await supabase.from('projects').update(updates).eq('id', id).select().single();
    if (data) setProjects(prev => prev.map(p => p.id === id ? data : p));
  };

  const deleteProject = async (id: string) => {
    try {
      // Call the backend RPC to handle the secure cascading deletion
      const { error: rpcError } = await supabase.rpc('delete_project_force', { project_id_to_delete: id });
      
      if (rpcError) {
        console.error("Project deletion failed at database level:", rpcError);
        if (rpcError.message.includes('Could not find') || rpcError.code === 'PGRST202') {
          throw new Error("System Error: The backend database function 'delete_project_force' is missing. Please contact your administrator to run the required SQL setup scripts.");
        }
        throw new Error(rpcError.message || "Failed to delete project due to database permissions.");
      }
      
      // Update local state ONLY if the database deletion succeeded
      setProjects(prev => prev.filter(p => p.id !== id));
      setReleases(prev => prev.filter(r => r.projectId !== id));
    } catch (err: any) {
      console.error("Delete project exception:", err);
      throw err;
    }
  };

  const addRelease = async (release: Omit<Release, 'id'>) => {
    const { data } = await supabase.from('releases').insert(release).select().single();
    if (data) setReleases(prev => [...prev, data]);
  };

  const updateRelease = async (id: string, updates: Partial<Release>) => {
    const { data } = await supabase.from('releases').update(updates).eq('id', id).select().single();
    if (data) setReleases(prev => prev.map(r => r.id === id ? data : r));
  };

  const deleteRelease = async (id: string) => {
    try {
      // Call the backend RPC to handle the secure cascading deletion
      const { error: rpcError } = await supabase.rpc('delete_release_force', { release_id_to_delete: id });
      
      if (rpcError) {
        console.error("Release deletion failed at database level:", rpcError);
        if (rpcError.message.includes('Could not find') || rpcError.code === 'PGRST202') {
          throw new Error("System Error: The backend database function 'delete_release_force' is missing. Please contact your administrator to run the required SQL setup scripts.");
        }
        throw new Error(rpcError.message || "Failed to delete release due to database permissions.");
      }
      
      // Update local state ONLY if the database deletion succeeded
      setReleases(prev => prev.filter(r => r.id !== id));
    } catch (err: any) {
      console.error("Delete release exception:", err);
      throw err;
    }
  };

  const addTestCase = async (tc: Omit<TestCase, 'id' | 'updatedAt'>) => {
    let displayId = tc.displayId;
    if (!displayId) {
      const maxId = testCases.reduce((max, t) => {
        if (t.displayId && t.displayId.startsWith('TC-')) {
          const num = parseInt(t.displayId.replace('TC-', ''), 10);
          return !isNaN(num) && num > max ? num : max;
        }
        return max;
      }, 0);
      displayId = `TC-${String(maxId + 1).padStart(3, '0')}`;
    }
    const { data } = await supabase.from('testCases').insert({ ...tc, displayId }).select().single();
    if (data) setTestCases(prev => [...prev, data]);
  };

  const updateTestCase = async (id: string, updates: Partial<TestCase>) => {
    const { data } = await supabase.from('testCases').update({ ...updates, updatedAt: new Date().toISOString() }).eq('id', id).select().single();
    if (data) setTestCases(prev => prev.map(t => t.id === id ? data : t));
  };

  const deleteTestCase = async (id: string) => {
    const { error } = await supabase.from('testCases').delete().eq('id', id);
    if (error) {
      console.error("Delete error:", error);
      alert("Failed to delete test case: " + error.message);
    } else {
      setTestCases(prev => prev.filter(t => t.id !== id));
    }
  };

  const deleteTestCases = async (ids: string[]): Promise<string[]> => {
    // 1. Verify and clean the IDs by strictly comparing against currently known test cases
    const validIds = ids.filter(id => testCases.some(tc => tc.id === id));
    
    if (validIds.length === 0) {
      console.warn("No valid IDs provided for bulk deletion.", ids);
      return [];
    }

    let hasError = false;
    let errorMessage = '';
    const successfulIds: string[] = [];

    // 2. Perform bulk deletion using the highly atomic .in() operator
    // We do it in chunks of 20 to safely handle potentially large lists
    const chunkSize = 20;
    for (let i = 0; i < validIds.length; i += chunkSize) {
      const chunk = validIds.slice(i, i + chunkSize);
      
      try {
        const { error, data } = await supabase
          .from('testCases')
          .delete()
          .in('id', chunk)
          .select('id');

        if (error) {
          hasError = true;
          errorMessage = error.message;
          console.error(`Error in bulk delete chunk:`, error);
        } else if (data) {
          // data will contain the rows actually deleted
          successfulIds.push(...data.map(d => d.id));
        } else {
          // If no data returned but no error (rare), fallback to assuming chunk succeeded
          successfulIds.push(...chunk);
        }
      } catch (err) {
        hasError = true;
        errorMessage = String(err);
        console.error("Exception in bulk delete:", err);
      }
    }

    // 3. Immediately update UI state to remove successfully deleted records
    if (successfulIds.length > 0) {
      setTestCases(prev => prev.filter(t => !successfulIds.includes(t.id)));
    }

    if (hasError) {
      alert("Some test cases could not be deleted. Error: " + errorMessage);
    }
    
    return successfulIds;
  };

  const addDefect = async (defect: Omit<Defect, 'id' | 'createdAt' | 'updatedAt'>) => {
    let displayId = defect.displayId;
    if (!displayId) {
      const maxId = defects.reduce((max, d) => {
        if (d.displayId && d.displayId.startsWith('DEF-')) {
          const num = parseInt(d.displayId.replace('DEF-', ''), 10);
          return !isNaN(num) && num > max ? num : max;
        }
        return max;
      }, 0);
      displayId = `DEF-${String(maxId + 1).padStart(3, '0')}`;
    }
    const now = new Date().toISOString();
    const { data, error } = await supabase.from('defects').insert({ ...defect, displayId, createdAt: now, updatedAt: now }).select().single();
    if (error) {
      console.error('Error adding defect:', error);
      alert('Failed to save defect: ' + error.message);
    }
    if (data) setDefects(prev => [...prev, data]);
  };

  const updateDefect = async (id: string, updates: Partial<Defect>) => {
    const { data, error } = await supabase.from('defects').update({ ...updates, updatedAt: new Date().toISOString() }).eq('id', id).select().single();
    if (error) {
      console.error('Error updating defect:', error);
      alert('Failed to update defect: ' + error.message);
    }
    if (data) setDefects(prev => prev.map(d => d.id === id ? data : d));
  };

  const deleteDefect = async (id: string) => {
    await supabase.from('defects').delete().eq('id', id);
    setDefects(prev => prev.filter(d => d.id !== id));
  };

  return (
    <QAContext.Provider value={{ 
      projects, releases, testCases, defects, loading,
      addProject, updateProject, deleteProject,
      addRelease, updateRelease, deleteRelease,
      addTestCase, updateTestCase, deleteTestCase, deleteTestCases, 
      addDefect, updateDefect, deleteDefect 
    }}>
      {children}
    </QAContext.Provider>
  );
}

export function useQA() {
  const context = useContext(QAContext);
  if (context === undefined) {
    throw new Error('useQA must be used within a QAProvider');
  }
  return context;
}
