import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { QAProvider } from './context/QAContext';
import { AuthProvider } from './context/AuthContext';
import { SettingsProvider } from './context/SettingsContext';
import { WorkspaceProvider } from './context/WorkspaceContext';
import Layout from './components/Layout';
import Dashboard from './pages/Dashboard';
import Projects from './pages/Projects';
import TestCases from './pages/TestCases';
import Defects from './pages/Defects';
import Team from './pages/Team';
import Settings from './pages/Settings';
import Profile from './pages/Profile';
import Login from './pages/Login';
import UpdatePassword from './pages/UpdatePassword';
import ProtectedRoute from './components/ProtectedRoute';

export default function App() {
  return (
    <AuthProvider>
      <SettingsProvider>
        <WorkspaceProvider>
          <QAProvider>
            <BrowserRouter>
              <Routes>
                <Route path="/login" element={<Login />} />
                <Route path="/update-password" element={<UpdatePassword />} />
                
                <Route element={<ProtectedRoute />}>
                  <Route path="/" element={<Layout />}>
                    <Route index element={<Dashboard />} />
                    <Route path="projects" element={<Projects />} />
                    <Route path="team" element={<Team />} />
                    <Route path="settings" element={<Settings />} />
                    <Route path="profile" element={<Profile />} />
                    <Route path=":releaseId/planning" element={<Dashboard />} />
                    <Route path=":releaseId/cases" element={<TestCases />} />
                    <Route path=":releaseId/defects" element={<Defects />} />
                  </Route>
                </Route>
              </Routes>
            </BrowserRouter>
          </QAProvider>
        </WorkspaceProvider>
      </SettingsProvider>
    </AuthProvider>
  );
}
