export type Priority = 'Low' | 'Medium' | 'High' | 'Critical';
export type TestStatus = 'Untested' | 'Passed' | 'Failed' | 'Blocked';
export type DefectStatus = 'Open' | 'In Progress' | 'Resolved' | 'Closed';
export type DefectSeverity = 'Minor' | 'Major' | 'Critical';

export interface Project {
  id: string;
  name: string;
}

export interface Release {
  id: string;
  projectId: string;
  name: string;
  status: 'Planning' | 'Active' | 'Completed';
  testPlan?: string;
}

export interface TestCase {
  id: string;
  displayId?: string;
  releaseId: string;
  suite: string;
  title: string;
  description: string;
  expectedResult: string;
  actualResult?: string;
  comments?: string;
  priority: Priority;
  status: TestStatus;
  updatedAt: string;
  imageUrls?: string[];
}

export interface Defect {
  id: string;
  displayId?: string;
  releaseId: string;
  title: string;
  description: string;
  status: DefectStatus;
  severity: DefectSeverity;
  testCaseId?: string; // Optional link to a specific test case
  createdAt: string;
  updatedAt: string;
  imageUrls?: string[];
}
