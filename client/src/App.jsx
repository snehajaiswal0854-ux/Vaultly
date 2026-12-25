import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ConfigProvider } from './context/ConfigContext';
import { UploadProvider } from './context/UploadContext';
import { AppLayout } from './components/AppLayout';
import { FullPageLoader } from './components/ui';
import LandingPage from './pages/LandingPage';

// Every page except the landing page is split into its own chunk, so the first
// visit loads less JavaScript and heavy chart code only loads with the dashboard.
const LoginPage = lazy(() => import('./pages/AuthPages').then((module) => ({ default: module.LoginPage })));
const RegisterPage = lazy(() => import('./pages/AuthPages').then((module) => ({ default: module.RegisterPage })));
const ForgotPasswordPage = lazy(() => import('./pages/AuthPages').then((module) => ({ default: module.ForgotPasswordPage })));
const ResetPasswordPage = lazy(() => import('./pages/AuthPages').then((module) => ({ default: module.ResetPasswordPage })));
const SharePage = lazy(() => import('./pages/SharePage'));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'));
const DashboardPage = lazy(() => import('./pages/DashboardPage'));
const FilesPage = lazy(() => import('./pages/FilesPage'));
const SharedPage = lazy(() => import('./pages/SharedPage'));
const TrashPage = lazy(() => import('./pages/TrashPage'));
const ActivityPage = lazy(() => import('./pages/ActivityPage'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));

function ScrollToTop() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (hash) {
      // Pages load lazily, so the section can appear a moment after the URL changes. Try again until it exists.
      const id = decodeURIComponent(hash.slice(1));
      let timer;
      let tries = 0;
      const goToSection = () => {
        const section = document.getElementById(id);
        if (section) {
          section.scrollIntoView({ behavior: 'instant', block: 'start' });
          return;
        }
        tries += 1;
        if (tries < 30) timer = window.setTimeout(goToSection, 100);
      };
      goToSection();
      return () => window.clearTimeout(timer);
    }
    window.scrollTo(0, 0);
  }, [pathname, hash]);
  return null;
}

function ProtectedRoute() {
  const { user, initializing } = useAuth();
  const location = useLocation();

  if (initializing) return <FullPageLoader />;
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />;
  return <Outlet />;
}

function GuestRoute() {
  const { user, initializing } = useAuth();

  if (initializing) return <FullPageLoader />;
  if (user) return <Navigate to="/dashboard" replace />;
  return <Outlet />;
}

function AppRoutes() {
  return (
    <Suspense fallback={<FullPageLoader />}>
      <Routes>
      <Route path="/" element={<LandingPage />} />

      <Route element={<GuestRoute />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password/:token" element={<ResetPasswordPage />} />
      </Route>

      <Route path="/share/:token" element={<SharePage />} />

      <Route element={<ProtectedRoute />}>
        <Route
          element={
            <UploadProvider>
              <AppLayout />
            </UploadProvider>
          }
        >
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/files" element={<FilesPage />} />
          <Route path="/shared" element={<SharedPage />} />
          <Route path="/trash" element={<TrashPage />} />
          <Route path="/activity" element={<ActivityPage />} />
          <Route path="/settings" element={<SettingsPage />} />
        </Route>
      </Route>

      <Route path="/404" element={<NotFoundPage />} />
      <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </Suspense>
  );
}

export default function App() {
  return (
    <ConfigProvider>
      <AuthProvider>
        <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
          <ScrollToTop />
          <AppRoutes />
          <Toaster
            position="top-center"
            containerStyle={{ top: 18 }}
            toastOptions={{
              duration: 3600,
              style: {
                borderRadius: '14px',
                background: '#13231e',
                color: '#ffffff',
                fontSize: '13px',
                fontWeight: 600,
                lineHeight: 1.45,
                padding: '10px 14px',
                maxWidth: '420px',
                boxShadow: '0 18px 40px -18px rgba(19, 35, 30, 0.65)',
              },
              success: {
                iconTheme: { primary: '#d9f27a', secondary: '#13231e' },
              },
              error: {
                duration: 4600,
                iconTheme: { primary: '#ff8a7d', secondary: '#13231e' },
              },
            }}
          />
        </BrowserRouter>
      </AuthProvider>
    </ConfigProvider>
  );
}
