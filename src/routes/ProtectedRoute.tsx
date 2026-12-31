import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { LoadingState } from '../components/LoadingState';

export function ProtectedRoute({ requireProfile = true }: { requireProfile?: boolean }) {
  const { user, profile, authReady, profileLoading } = useAuth();

  if (!authReady || profileLoading) {
    return <LoadingState fullScreen label="Loading PING..." />;
  }

  if (!user) {
    return <Navigate to="/" replace />;
  }

  if (requireProfile && !profile) {
    return <Navigate to="/username" replace />;
  }

  if (!requireProfile && profile) {
    return <Navigate to="/chats" replace />;
  }

  return <Outlet />;
}
