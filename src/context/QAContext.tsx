import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { TestCase, Defect, Project, Release } from '../types';
import { supabase } from '../lib/supabase';
import { useAuth } from './AuthContext';
import { logSecurityEvent } from '../lib/auditLogger';
import { stripDangerousTags, truncateSafe } from '../lib/securitySanitizer';

const highestDisplayNumber = (items: { displayId?: string }[], prefix: string) =>
  items.reduce((max, item) => {
    if (!item.displayId?.startsWith(prefix)) return max;
    const num = parseInt(item.displayId.slice(prefix.length), 10);
    return !isNaN(num) && num > max ? num : max;
  }, 0);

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
  const [projects, setProjects] = useState<Project[]>(() => {
    try {
      const c = localStorage.getItem('qa_nexus_cached_projects');
      return c ? JSON.parse(c) : [];
    } catch { return []; }
  });
  const [releases, setReleases] = useState<Release[]>(() => {
    try {
      const c = localStorage.getItem('qa_nexus_cached_releases');
      return c ? JSON.parse(c) : [];
    } catch { return []; }
  });
  const [testCases, setTestCases] = useState<TestCase[]>(() => {
    try {
      const c = localStorage.getItem('qa_nexus_cached_cases');
      return c ? JSON.parse(c) : [];
    } catch { return []; }
  });
  const [defects, setDefects] = useState<Defect[]>(() => {
    try {
      const c = localStorage.getItem('qa_nexus_cached_defects');
      return c ? JSON.parse(c) : [];
    } catch { return []; }
  });
  const [loading, setLoading] = useState(true);

  // Last numbers handed out. An import adds many rows before React re-renders,
  // so the lists in state are too old to work out the next number on their own.
  const lastTestCaseNumber = useRef(0);
  const lastDefectNumber = useRef(0);

  const fetchData = async () => {
    try {
      const [pRes, rRes, tRes, dRes] = await Promise.all([
        supabase.from('projects').select('*'),
        supabase.from('releases').select('*'),
        supabase.from('testCases').select('*'),
        supabase.from('defects').select('*'),
      ]);

      if (pRes.data) {
        setProjects(pRes.data);
        localStorage.setItem('qa_nexus_cached_projects', JSON.stringify(pRes.data));
      }
      if (rRes.data) {
        setReleases(rRes.data);
        localStorage.setItem('qa_nexus_cached_releases', JSON.stringify(rRes.data));
      }
      if (tRes.data) {
        setTestCases(tRes.data);
        localStorage.setItem('qa_nexus_cached_cases', JSON.stringify(tRes.data));
      }
      if (dRes.data) {
        setDefects(dRes.data);
        localStorage.setItem('qa_nexus_cached_defects', JSON.stringify(dRes.data));
      }
    } catch (err: any) {
      if (err?.message?.includes('Failed to fetch') || String(err).includes('Failed to fetch')) {
        console.warn("Network issue fetching QA data, using local cache:", err?.message);
      } else {
        console.warn("Issue fetching data:", err);
      }
    }
  };

  useEffect(() => {
    if (!user) {
      lastTestCaseNumber.current = 0;
      lastDefectNumber.current = 0;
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
    const cleanProject = {
      ...project,
      name: truncateSafe(stripDangerousTags(project.name), 100),
    };
    const { data, error } = await supabase.from('projects').insert(cleanProject).select().single();
    if (error) {
      console.error('Error adding project:', error);
      throw error;
    }
    if (data) {
      setProjects(prev => [...prev, data]);
      if (user) {
        logSecurityEvent({
          actorId: user.id,
          actorEmail: user.email || 'user',
          action: 'PROJECT_CREATED',
          category: 'data_mutation',
          severity: 'info',
          resourceType: 'project',
          resourceId: data.id,
          details: { projectName: data.name, teamId: data.teamId }
        });
      }
    }
  };

  const updateProject = async (id: string, updates: Partial<Project>) => {
    const cleanUpdates = {
      ...updates,
      ...(updates.name ? { name: truncateSafe(stripDangerousTags(updates.name), 100) } : {})
    };
    const { data } = await supabase.from('projects').update(cleanUpdates).eq('id', id).select().single();
    if (data) {
      setProjects(prev => prev.map(p => p.id === id ? data : p));
      if (user) {
        logSecurityEvent({
          actorId: user.id,
          actorEmail: user.email || 'user',
          action: 'PROJECT_UPDATED',
          category: 'data_mutation',
          severity: 'info',
          resourceType: 'project',
          resourceId: id,
          details: { updatedFields: Object.keys(updates) }
        });
      }
    }
  };

  const deleteProject = async (id: string) => {
    try {
      const { error: rpcError } = await supabase.rpc('delete_project_force', { project_id_to_delete: id });
      
      if (rpcError) {
        console.error("Project deletion failed at database level:", rpcError);
        if (rpcError.message.includes('Could not find') || rpcError.code === 'PGRST202') {
          throw new Error("System Error: The backend database function 'delete_project_force' is missing. Please contact your administrator to run the required SQL setup scripts.");
        }
        throw new Error(rpcError.message || "Failed to delete project due to database permissions.");
      }
      
      setProjects(prev => prev.filter(p => p.id !== id));
      setReleases(prev => prev.filter(r => r.projectId !== id));

      if (user) {
        logSecurityEvent({
          actorId: user.id,
          actorEmail: user.email || 'user',
          action: 'PROJECT_DELETED',
          category: 'data_mutation',
          severity: 'warn',
          resourceType: 'project',
          resourceId: id,
          details: { cascadedReleasesDeleted: true }
        });
      }
    } catch (err: any) {
      console.error("Delete project exception:", err);
      throw err;
    }
  };

  const addRelease = async (release: Omit<Release, 'id'>) => {
    const cleanRelease = {
      ...release,
      name: truncateSafe(stripDangerousTags(release.name), 100),
      ...(release.testPlan ? { testPlan: stripDangerousTags(release.testPlan) } : {})
    };
    const { data } = await supabase.from('releases').insert(cleanRelease).select().single();
    if (data) {
      setReleases(prev => [...prev, data]);
      if (user) {
        logSecurityEvent({
          actorId: user.id,
          actorEmail: user.email || 'user',
          action: 'RELEASE_CREATED',
          category: 'data_mutation',
          severity: 'info',
          resourceType: 'release',
          resourceId: data.id,
          details: { releaseName: data.name, projectId: data.projectId, status: data.status }
        });
      }
    }
  };

  const updateRelease = async (id: string, updates: Partial<Release>) => {
    const cleanUpdates = {
      ...updates,
      ...(updates.name ? { name: truncateSafe(stripDangerousTags(updates.name), 100) } : {}),
      ...(updates.testPlan ? { testPlan: stripDangerousTags(updates.testPlan) } : {})
    };
    const { data } = await supabase.from('releases').update(cleanUpdates).eq('id', id).select().single();
    if (data) {
      setReleases(prev => prev.map(r => r.id === id ? data : r));
      if (user) {
        logSecurityEvent({
          actorId: user.id,
          actorEmail: user.email || 'user',
          action: 'RELEASE_UPDATED',
          category: 'data_mutation',
          severity: 'info',
          resourceType: 'release',
          resourceId: id,
          details: { updatedFields: Object.keys(updates) }
        });
      }
    }
  };

  const deleteRelease = async (id: string) => {
    try {
      const { error: rpcError } = await supabase.rpc('delete_release_force', { release_id_to_delete: id });
      
      if (rpcError) {
        console.error("Release deletion failed at database level:", rpcError);
        if (rpcError.message.includes('Could not find') || rpcError.code === 'PGRST202') {
          throw new Error("System Error: The backend database function 'delete_release_force' is missing. Please contact your administrator to run the required SQL setup scripts.");
        }
        throw new Error(rpcError.message || "Failed to delete release due to database permissions.");
      }
      
      setReleases(prev => prev.filter(r => r.id !== id));

      if (user) {
        logSecurityEvent({
          actorId: user.id,
          actorEmail: user.email || 'user',
          action: 'RELEASE_DELETED',
          category: 'data_mutation',
          severity: 'warn',
          resourceType: 'release',
          resourceId: id,
          details: { releaseId: id }
        });
      }
    } catch (err: any) {
      console.error("Delete release exception:", err);
      throw err;
    }
  };

  const addTestCase = async (tc: Omit<TestCase, 'id' | 'updatedAt'>) => {
    let displayId = tc.displayId;
    if (!displayId) {
      lastTestCaseNumber.current = Math.max(lastTestCaseNumber.current, highestDisplayNumber(testCases, 'TC-')) + 1;
      displayId = `TC-${String(lastTestCaseNumber.current).padStart(3, '0')}`;
    }

    // Input sanitization (OWASP A03 Injection Prevention)
    const sanitizedTC = {
      ...tc,
      displayId,
      title: truncateSafe(stripDangerousTags(tc.title), 255),
      description: stripDangerousTags(tc.description),
      expectedResult: stripDangerousTags(tc.expectedResult),
      actualResult: tc.actualResult ? stripDangerousTags(tc.actualResult) : undefined,
      comments: tc.comments ? stripDangerousTags(tc.comments) : undefined,
      suite: truncateSafe(stripDangerousTags(tc.suite), 100),
      functionality: tc.functionality ? truncateSafe(stripDangerousTags(tc.functionality), 100) : undefined,
    };

    const { data } = await supabase.from('testCases').insert(sanitizedTC).select().single();
    if (data) {
      setTestCases(prev => [...prev, data]);
      if (user) {
        logSecurityEvent({
          actorId: user.id,
          actorEmail: user.email || 'user',
          action: 'TESTCASE_CREATED',
          category: 'data_mutation',
          severity: 'info',
          resourceType: 'test_case',
          resourceId: data.id,
          details: { displayId: data.displayId, title: data.title, releaseId: data.releaseId }
        });
      }
    }
  };

  const updateTestCase = async (id: string, updates: Partial<TestCase>) => {
    const sanitizedUpdates: Partial<TestCase> = {
      ...updates,
      ...(updates.title ? { title: truncateSafe(stripDangerousTags(updates.title), 255) } : {}),
      ...(updates.description ? { description: stripDangerousTags(updates.description) } : {}),
      ...(updates.expectedResult ? { expectedResult: stripDangerousTags(updates.expectedResult) } : {}),
      ...(updates.actualResult ? { actualResult: stripDangerousTags(updates.actualResult) } : {}),
      ...(updates.comments ? { comments: stripDangerousTags(updates.comments) } : {}),
      updatedAt: new Date().toISOString()
    };

    const { data } = await supabase.from('testCases').update(sanitizedUpdates).eq('id', id).select().single();
    if (data) {
      setTestCases(prev => prev.map(t => t.id === id ? data : t));
      if (user) {
        logSecurityEvent({
          actorId: user.id,
          actorEmail: user.email || 'user',
          action: 'TESTCASE_UPDATED',
          category: 'data_mutation',
          severity: 'info',
          resourceType: 'test_case',
          resourceId: id,
          details: { updatedFields: Object.keys(updates), status: data.status }
        });
      }
    }
  };

  const deleteTestCase = async (id: string) => {
    const targetCase = testCases.find(t => t.id === id);
    const { error } = await supabase.from('testCases').delete().eq('id', id);
    if (error) {
      console.error("Delete error:", error);
      alert("Failed to delete test case: " + error.message);
    } else {
      setTestCases(prev => prev.filter(t => t.id !== id));
      if (user) {
        logSecurityEvent({
          actorId: user.id,
          actorEmail: user.email || 'user',
          action: 'TESTCASE_DELETED',
          category: 'data_mutation',
          severity: 'warn',
          resourceType: 'test_case',
          resourceId: id,
          details: { displayId: targetCase?.displayId, title: targetCase?.title }
        });
      }
    }
  };

  const deleteTestCases = async (ids: string[]): Promise<string[]> => {
    const validIds = ids.filter(id => testCases.some(tc => tc.id === id));
    
    if (validIds.length === 0) {
      console.warn("No valid IDs provided for bulk deletion.", ids);
      return [];
    }

    let hasError = false;
    let errorMessage = '';
    const successfulIds: string[] = [];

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
          successfulIds.push(...data.map(d => d.id));
        } else {
          successfulIds.push(...chunk);
        }
      } catch (err) {
        hasError = true;
        errorMessage = String(err);
        console.error("Exception in bulk delete:", err);
      }
    }

    if (successfulIds.length > 0) {
      setTestCases(prev => prev.filter(t => !successfulIds.includes(t.id)));
      if (user) {
        logSecurityEvent({
          actorId: user.id,
          actorEmail: user.email || 'user',
          action: 'TESTCASE_BULK_DELETED',
          category: 'data_mutation',
          severity: 'warn',
          resourceType: 'test_case',
          resourceId: 'bulk',
          details: { count: successfulIds.length, ids: successfulIds }
        });
      }
    }

    if (hasError) {
      alert("Some test cases could not be deleted. Error: " + errorMessage);
    }
    
    return successfulIds;
  };

  const addDefect = async (defect: Omit<Defect, 'id' | 'createdAt' | 'updatedAt'>) => {
    let displayId = defect.displayId;
    if (!displayId) {
      lastDefectNumber.current = Math.max(lastDefectNumber.current, highestDisplayNumber(defects, 'DEF-')) + 1;
      displayId = `DEF-${String(lastDefectNumber.current).padStart(3, '0')}`;
    }

    const sanitizedDefect = {
      ...defect,
      displayId,
      title: truncateSafe(stripDangerousTags(defect.title), 255),
      description: stripDangerousTags(defect.description),
      functionality: defect.functionality ? truncateSafe(stripDangerousTags(defect.functionality), 100) : undefined,
    };

    const now = new Date().toISOString();
    const { data, error } = await supabase.from('defects').insert({ ...sanitizedDefect, createdAt: now, updatedAt: now }).select().single();
    if (error) {
      console.error('Error adding defect:', error);
      alert('Failed to save defect: ' + error.message);
    }
    if (data) {
      setDefects(prev => [...prev, data]);
      if (user) {
        logSecurityEvent({
          actorId: user.id,
          actorEmail: user.email || 'user',
          action: 'DEFECT_CREATED',
          category: 'data_mutation',
          severity: 'info',
          resourceType: 'defect',
          resourceId: data.id,
          details: { displayId: data.displayId, title: data.title, severity: data.severity }
        });
      }
    }
  };

  const updateDefect = async (id: string, updates: Partial<Defect>) => {
    const sanitizedUpdates: Partial<Defect> = {
      ...updates,
      ...(updates.title ? { title: truncateSafe(stripDangerousTags(updates.title), 255) } : {}),
      ...(updates.description ? { description: stripDangerousTags(updates.description) } : {}),
      updatedAt: new Date().toISOString()
    };

    const { data, error } = await supabase.from('defects').update(sanitizedUpdates).eq('id', id).select().single();
    if (error) {
      console.error('Error updating defect:', error);
      alert('Failed to update defect: ' + error.message);
    }
    if (data) {
      setDefects(prev => prev.map(d => d.id === id ? data : d));
      if (user) {
        logSecurityEvent({
          actorId: user.id,
          actorEmail: user.email || 'user',
          action: 'DEFECT_UPDATED',
          category: 'data_mutation',
          severity: 'info',
          resourceType: 'defect',
          resourceId: id,
          details: { updatedFields: Object.keys(updates), status: data.status, severity: data.severity }
        });
      }
    }
  };

  const deleteDefect = async (id: string) => {
    const targetDefect = defects.find(d => d.id === id);
    await supabase.from('defects').delete().eq('id', id);
    setDefects(prev => prev.filter(d => d.id !== id));
    if (user) {
      logSecurityEvent({
        actorId: user.id,
        actorEmail: user.email || 'user',
        action: 'DEFECT_DELETED',
        category: 'data_mutation',
        severity: 'warn',
        resourceType: 'defect',
        resourceId: id,
        details: { displayId: targetDefect?.displayId, title: targetDefect?.title }
      });
    }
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
