import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { QAProvider } from './context/QAContext';
import { AuthProvider } from './context/AuthContext';
import { SettingsProvider } from './context/SettingsContext';
import { WorkspaceProvider } from './context/WorkspaceContext';
import { SessionSecurityProvider } from './context/SessionSecurityContext';
import InactivityLockModal from './components/InactivityLockModal';
import Layout from './components/Layout';
import Landing from './pages/Landing';
import Dashboard from './pages/Dashboard';
import Projects from './pages/Projects';
import TestCases from './pages/TestCases';
import Defects from './pages/Defects';
import Organization from './pages/Organization';
import Team from './pages/Team';
import Settings from './pages/Settings';
import Profile from './pages/Profile';
import ComplianceCenter from './pages/ComplianceCenter';
import Login from './pages/Login';
import UpdatePassword from './pages/UpdatePassword';
import ProtectedRoute from './components/ProtectedRoute';

export default function App() {
  return (
    <AuthProvider>
      <SessionSecurityProvider>
        <WorkspaceProvider>
          <SettingsProvider>
            <QAProvider>
              <InactivityLockModal />
              <BrowserRouter>
                <Routes>
                  {/* Public Landing Page */}
                  <Route path="/" element={<Landing />} />
                  <Route path="/login" element={<Login />} />
                  <Route path="/update-password" element={<UpdatePassword />} />
                  
                  {/* Authenticated Workspace Routes */}
                  <Route element={<ProtectedRoute />}>
                    <Route element={<Layout />}>
                      <Route path="/dashboard" element={<Dashboard key="main-dashboard" />} />
                      <Route path="/organization" element={<Organization />} />
                      <Route path="/workspace" element={<Team />} />
                      <Route path="/projects" element={<Projects />} />
                      <Route path="/team" element={<Team />} />
                      <Route path="/settings" element={<Settings />} />
                      <Route path="/profile" element={<Profile />} />
                      <Route path="/compliance" element={<ComplianceCenter />} />
                      <Route path="/:releaseId/planning" element={<Dashboard key="release-planning" />} />
                      <Route path="/:releaseId/cases" element={<TestCases />} />
                      <Route path="/:releaseId/defects" element={<Defects />} />
                    </Route>
                  </Route>
                </Routes>
              </BrowserRouter>
            </QAProvider>
          </SettingsProvider>
        </WorkspaceProvider>
      </SessionSecurityProvider>
    </AuthProvider>
  );
}

