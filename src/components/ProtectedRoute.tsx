import React from 'react';
import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import RequireOrganization from './RequireOrganization';
import { RequireTwoStepForOwners, TwoStepCode } from './TwoStep';

export default function ProtectedRoute() {
  const { user, loading, twoStepCodeNeeded } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="text-slate-500">Loading...</div>
      </div>
    );
  }

  if (twoStepCodeNeeded) {
    return <TwoStepCode />;
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return (
    <RequireOrganization>
      <RequireTwoStepForOwners>
        <Outlet />
      </RequireTwoStepForOwners>
    </RequireOrganization>
  );
}
