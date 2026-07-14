import React, { createContext, useContext, useState, useEffect } from 'react';
import { TestCase, Defect, Project, Release } from '../types';
import { db } from '../lib/firebase';
import { collection, doc, onSnapshot, setDoc, updateDoc, deleteDoc, getDocs, writeBatch } from 'firebase/firestore';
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

    const unsubProjects = onSnapshot(collection(db, 'projects'), (snapshot) => {
      setProjects(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Project)));
    }, (error) => console.error("Error fetching projects:", error));
    const unsubReleases = onSnapshot(collection(db, 'releases'), (snapshot) => {
      setReleases(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Release)));
    }, (error) => console.error("Error fetching releases:", error));
    const unsubTestCases = onSnapshot(collection(db, 'test_cases'), (snapshot) => {
      setTestCases(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as TestCase)));
    }, (error) => console.error("Error fetching test cases:", error));
    const unsubDefects = onSnapshot(collection(db, 'defects'), (snapshot) => {
      setDefects(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Defect)));
    }, (error) => console.error("Error fetching defects:", error));

    // Seed initial data if projects is empty to match previous local mock state (optional)
    const seedData = async () => {
      try {
        const pSnap = await getDocs(collection(db, 'projects'));
        if (pSnap.empty) {
          const batch = writeBatch(db);
          
          const p1 = doc(collection(db, 'projects'));
          batch.set(p1, { name: 'E-Commerce Platform' });
          const p2 = doc(collection(db, 'projects'));
          batch.set(p2, { name: 'Mobile App' });

          const r1 = doc(collection(db, 'releases'));
          batch.set(r1, { projectId: p1.id, name: 'v2.8.5 Sprint 4', status: 'Active' });
          
          await batch.commit();
        }
      } catch (err) {
        console.error("Error seeding data:", err);
      } finally {
        setLoading(false);
      }
    };
    
    seedData();

    return () => {
      unsubProjects();
      unsubReleases();
      unsubTestCases();
      unsubDefects();
    };
  }, [user]);

  const addProject = async (project: Omit<Project, 'id'>) => {
    const newDoc = doc(collection(db, 'projects'));
    await setDoc(newDoc, project);
  };

  const updateProject = async (id: string, updates: Partial<Project>) => {
    await updateDoc(doc(db, 'projects', id), updates);
  };

  const deleteProject = async (id: string) => {
    await deleteDoc(doc(db, 'projects', id));
  };

  const addRelease = async (release: Omit<Release, 'id'>) => {
    const newDoc = doc(collection(db, 'releases'));
    await setDoc(newDoc, release);
  };

  const updateRelease = async (id: string, updates: Partial<Release>) => {
    await updateDoc(doc(db, 'releases', id), updates);
  };

  const deleteRelease = async (id: string) => {
    await deleteDoc(doc(db, 'releases', id));
  };

  const addTestCase = async (tc: Omit<TestCase, 'id' | 'updatedAt'>) => {
    const newDoc = doc(collection(db, 'test_cases'));
    await setDoc(newDoc, { ...tc, updatedAt: new Date().toISOString() });
  };

  const updateTestCase = async (id: string, updates: Partial<TestCase>) => {
    await updateDoc(doc(db, 'test_cases', id), { ...updates, updatedAt: new Date().toISOString() });
  };

  const deleteTestCase = async (id: string) => {
    await deleteDoc(doc(db, 'test_cases', id));
  };

  const addDefect = async (defect: Omit<Defect, 'id' | 'createdAt' | 'updatedAt'>) => {
    const now = new Date().toISOString();
    const newDoc = doc(collection(db, 'defects'));
    await setDoc(newDoc, { ...defect, createdAt: now, updatedAt: now });
  };

  const updateDefect = async (id: string, updates: Partial<Defect>) => {
    await updateDoc(doc(db, 'defects', id), { ...updates, updatedAt: new Date().toISOString() });
  };

  const deleteDefect = async (id: string) => {
    await deleteDoc(doc(db, 'defects', id));
  };

  return (
    <QAContext.Provider value={{ 
      projects, releases, testCases, defects, loading,
      addProject, updateProject, deleteProject,
      addRelease, updateRelease, deleteRelease,
      addTestCase, updateTestCase, deleteTestCase, 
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
