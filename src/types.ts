export type Priority = 'Low' | 'Medium' | 'High' | 'Critical';
export type TestStatus = 'Untested' | 'Passed' | 'Failed' | 'Blocked';
export type DefectStatus = 'Open' | 'In Progress' | 'Resolved' | 'Closed';
export type DefectSeverity = 'Minor' | 'Major' | 'Critical';

export interface Team {
  id: string;
  name: string;
  createdAt?: string;
}

export interface TeamMember {
  id: string;
  teamId: string;
  userId: string;
  role: string;
  createdAt?: string;
  users?: {
    email: string;
    displayName: string;
  };
}

export interface Project {
  id: string;
  name: string;
  teamId?: string; // Optional for backward compatibility before migration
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
  functionality?: string;
  title: string;
  description: string;
  expectedResult: string;
  actualResult?: string;
  assignedTo?: string;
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

export interface AppRole {
  id: string;
  name: string;
  permissions: {
    manageSettings: boolean;
    manageTeam: boolean;
    viewTestCases: boolean;
    viewDefects: boolean;
    editProfile: boolean;
    [key: string]: any;
  };
}

export interface AppSettings {
  id?: string;
  type: string;
  data: {
    testCasesHiddenColumns: string[];
    defectsHiddenColumns: string[];
    profileRestriction: 'none' | 'readonly' | 'hidden';
  };
}
