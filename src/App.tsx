import { useCallback, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { SplashScreen } from './components/SplashScreen';
import { PushNotificationBanner } from './components/PushNotificationBanner';
import { useAuth } from './hooks/useAuth';
import { usePushNotifications } from './hooks/usePushNotifications';
import { ProtectedRoute } from './routes/ProtectedRoute';
import { LoginPage } from './pages/LoginPage';
import { UsernamePage } from './pages/UsernamePage';
import { ChatsPage } from './pages/ChatsPage';
import { SearchPage } from './pages/SearchPage';
import { ChatPage } from './pages/ChatPage';
import { SettingsPage } from './pages/SettingsPage';

function AnimatedRoutes() {
  const location = useLocation();
  // Group /chat/:id routes under a single key so the sidebar stays steady on tablet/desktop
  const routeKey = location.pathname.startsWith('/chat/') ? '/chat' : location.pathname;

  return (
    <div key={routeKey} className="ping-route-fade min-h-dvh">
      <Routes location={location}>
        <Route path="/" element={<LoginPage />} />

        <Route element={<ProtectedRoute requireProfile={false} />}>
          <Route path="/username" element={<UsernamePage />} />
        </Route>

        <Route element={<ProtectedRoute requireProfile />}>
          <Route path="/chats" element={<ChatsPage />} />
          <Route path="/search" element={<SearchPage />} />
          <Route path="/chat/:conversationId" element={<ChatPage />} />
          <Route path="/settings" element={<SettingsPage />} />
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </div>
  );
}

function PushNotificationHost() {
  const { user, profile } = useAuth();
  const navigate = useNavigate();
  const { banner, dismissBanner } = usePushNotifications(
    user && profile ? user.uid : undefined,
  );

  if (!banner) return null;

  return (
    <PushNotificationBanner
      payload={banner}
      onOpen={(url) => {
        dismissBanner();
        navigate(url);
      }}
      onDismiss={dismissBanner}
    />
  );
}

function AppShell() {
  const { authReady, profileLoading } = useAuth();
  const [splashDone, setSplashDone] = useState(false);

  const handleSplashFinish = useCallback(() => {
    setSplashDone(true);
  }, []);

  if (!splashDone) {
    return <SplashScreen ready={authReady && !profileLoading} onFinish={handleSplashFinish} />;
  }

  return (
    <BrowserRouter>
      <PushNotificationHost />
      <AnimatedRoutes />
    </BrowserRouter>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <AuthProvider>
          <AppShell />
        </AuthProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
