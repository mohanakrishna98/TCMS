import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { QAProvider } from './context/QAContext';
import { AuthProvider } from './context/AuthContext';
import Layout from './components/Layout';
import Dashboard from './pages/Dashboard';
import Projects from './pages/Projects';
import TestCases from './pages/TestCases';
import Defects from './pages/Defects';
import Team from './pages/Team';
import Login from './pages/Login';
import ProtectedRoute from './components/ProtectedRoute';

export default function App() {
  return (
    <AuthProvider>
      <QAProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<Login />} />
            
            <Route element={<ProtectedRoute />}>
              <Route path="/" element={<Layout />}>
                <Route index element={<Dashboard />} />
                <Route path="projects" element={<Projects />} />
                <Route path="team" element={<Team />} />
                <Route path=":releaseId/planning" element={<Dashboard />} />
                <Route path=":releaseId/cases" element={<TestCases />} />
                <Route path=":releaseId/defects" element={<Defects />} />
              </Route>
            </Route>
          </Routes>
        </BrowserRouter>
      </QAProvider>
    </AuthProvider>
  );
}
