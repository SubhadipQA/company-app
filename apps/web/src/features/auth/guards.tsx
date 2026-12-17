import { Navigate, Outlet, useLocation } from 'react-router-dom';

import { can, type Action } from '@company/shared';

import { useAuth } from './AuthProvider';

export function FullPageLoader() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-surface text-sm text-text-muted">
      Loading...
    </div>
  );
}

export function RequireUser() {
  const { user, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) return <FullPageLoader />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return <Outlet />;
}

export function RequireAuth() {
  const { user, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) return <FullPageLoader />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (user.mustChangePassword && location.pathname !== '/change-password') {
    return <Navigate to="/change-password" replace />;
  }
  return <Outlet />;
}

export function RequireAction({ action, children }: { action: Action; children: React.ReactNode }) {
  const { user } = useAuth();
  if (!user) return null;
  if (!can(user.role, action)) return <Navigate to="/403" replace />;
  return children;
}
