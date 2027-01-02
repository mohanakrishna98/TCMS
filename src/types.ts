export type Priority = 'Low' | 'Medium' | 'High';
export type TestStatus = 'Untested' | 'In Progress' | 'Passed' | 'Failed' | 'Blocked';
export type DefectStatus = 'Open' | 'In Progress' | 'Ready for Test' | 'Resolved' | 'Closed' | 'Deferred/Backlogged';
export type DefectSeverity = 'Low' | 'Medium' | 'High' | 'Critical';

export interface Organization {
  id: string;
  name: string;
  myRole: 'admin' | 'member';
}

export interface Team {
  organizationId?: string | null;
  isArchived?: boolean;
  id: string;
  name: string;
  createdAt?: string;
}

export interface WorkspaceInvite {
  id: string;
  teamId: string;
  email: string;
  role: string;
  createdAt: string;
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
  teamId?: string;
  isArchived?: boolean;
}

export interface Release {
  id: string;
  projectId: string;
  name: string;
  status: 'Planning' | 'Active' | 'Completed';
  testPlan?: string;
  isArchived?: boolean;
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
  priority?: Priority;
  testCaseId?: string;
  assignedTo?: string;
  functionality?: string; // Optional link to a specific test case
  createdAt: string;
  updatedAt: string;
  imageUrls?: string[];
}

export interface AppRole {
  id: string;
  teamId?: string | null;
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
  teamId?: string | null;
  data: {
    testCasesHiddenColumns: string[];
    defectsHiddenColumns: string[];
    profileRestriction: 'none' | 'readonly' | 'hidden';
  };
}
