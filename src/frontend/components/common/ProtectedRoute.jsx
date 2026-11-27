import { Navigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';

export function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="loading" role="status">Checking your session…</div>;
  if (!user) return <Navigate to="/login" replace />;
  return children;
}

export function RoleBasedRoute({ children, roles }) {
  const { user } = useAuth();
  if (!roles.includes(user?.role)) return <Navigate to="/unauthorized" replace />;
  return children;
}
