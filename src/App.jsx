import { Toaster } from "@/components/ui/toaster"
import { lazy, Suspense } from "react";
import { QueryClientProvider } from '@tanstack/react-query'
import { queryClientInstance } from '@/lib/query-client'
import { BrowserRouter as Router, Route, Routes, useLocation, Navigate } from 'react-router-dom';
import PageNotFound from './lib/PageNotFound';
import { AuthProvider, useAuth } from '@/lib/AuthContext';
import UserNotRegisteredError from '@/components/UserNotRegisteredError';
import MfaGate from '@/components/auth/MfaGate';
import ScrollToTop from './components/ScrollToTop';
import { ThemeProvider } from '@/components/hudby/ThemeProvider';
import AppShell from '@/components/hudby/AppShell';
// Add page imports here
import MaintenanceScreen from '@/components/admin/MaintenanceScreen';
import { Ban, Trash2 } from 'lucide-react';
const Chat = lazy(() => import("@/pages/Chat"));
const Settings = lazy(() => import("@/pages/Settings"));
const ApiKeys = lazy(() => import("@/pages/ApiKeys"));
const Billing = lazy(() => import("@/pages/Billing"));
const Connectors = lazy(() => import("@/pages/Connectors"));
const Bots = lazy(() => import("@/pages/Bots"));
const Library = lazy(() => import("@/pages/Library"));
const BotBuilder = lazy(() => import("@/pages/BotBuilder"));
const Code = lazy(() => import("@/pages/CodeV2"));
const Video = lazy(() => import("@/pages/Video"));
const ImageStudio = lazy(() => import("@/pages/Image"));
const VoiceAudio = lazy(() => import("@/pages/VoiceAudio"));
const Admin = lazy(() => import("@/pages/Admin"));
const Login = lazy(() => import("@/pages/Login"));
const Register = lazy(() => import("@/pages/Register"));
const ConnectorCallback = lazy(() => import("@/pages/ConnectorCallback"));
const Affiliate = lazy(() => import("@/pages/Affiliate"));
const AffiliateRedirect = lazy(() => import("@/pages/AffiliateRedirect"));
const Legal = lazy(() => import("@/pages/Legal"));
const DocsLayout = lazy(() => import("@/components/docs/DocsLayout"));
const DocsLanding = lazy(() => import("@/pages/docs/DocsLanding"));
const DocsGettingStarted = lazy(() => import("@/pages/docs/GettingStarted"));
const DocsChat = lazy(() => import("@/pages/docs/Chat"));
const DocsConnectors = lazy(() => import("@/pages/docs/Connectors"));
const DocsBots = lazy(() => import("@/pages/docs/Bots"));
const DocsApi = lazy(() => import("@/pages/docs/Api"));
const DocsModels = lazy(() => import("@/pages/docs/Models"));
const DocsBilling = lazy(() => import("@/pages/docs/Billing"));
const DocsCode = lazy(() => import("@/pages/docs/Code"));
const DocsSettings = lazy(() => import("@/pages/docs/Settings"));
const DocsAffiliate = lazy(() => import("@/pages/docs/Affiliate"));
const DocsTroubleshooting = lazy(() => import("@/pages/docs/Troubleshooting"));
const DocsAiEfficiency = lazy(() => import("@/pages/docs/AiEfficiency"));
const LoginPage = lazy(() => import("@/components/auth/LoginPage"));

const AuthenticatedApp = () => {
  const { isLoadingAuth, authError, isAuthenticated, authChecked, logout, user, maintenanceMode, mfaRequired, mfaCheckError, checkUserAuth } = useAuth();
  const location = useLocation();

  // A provider sending the user back from a connector sign-in — finished before (and without) the login gate.
  const oauthParams = new URLSearchParams(location.search);
  if (location.pathname === "/connectors" && oauthParams.get("state") && (oauthParams.get("code") || oauthParams.get("error"))) {
    return <ConnectorCallback />;
  }

  // Public affiliate short-link redirect — works without login so logged-out users
  // still get redirected to the Whop destination.
  if (location.pathname.startsWith("/r/")) {
    return (
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/r/:code" element={<AffiliateRedirect />} />
      </Routes>
    );
  }

  // Public documentation — accessible without login.
  if (location.pathname === "/docs" || location.pathname.startsWith("/docs/")) {
    return (
      <Routes>
        <Route element={<DocsLayout />}>
          <Route path="/docs" element={<DocsLanding />} />
          <Route path="/docs/getting-started" element={<DocsGettingStarted />} />
          <Route path="/docs/chat" element={<DocsChat />} />
          <Route path="/docs/connectors" element={<DocsConnectors />} />
          <Route path="/docs/bots" element={<DocsBots />} />
          <Route path="/docs/api" element={<DocsApi />} />
          <Route path="/docs/models" element={<DocsModels />} />
          <Route path="/docs/billing" element={<DocsBilling />} />
          <Route path="/docs/code" element={<DocsCode />} />
          <Route path="/docs/settings" element={<DocsSettings />} />
          <Route path="/docs/affiliate" element={<DocsAffiliate />} />
          <Route path="/docs/troubleshooting" element={<DocsTroubleshooting />} />
          <Route path="/docs/ai-efficiency" element={<DocsAiEfficiency />} />
        </Route>
      </Routes>
    );
  }

  if (isLoadingAuth) {
    return (
      <div className="fixed inset-0 flex items-center justify-center bg-[rgb(var(--hudby-bg-rgb))]">
        <div className="w-7 h-7 border-2 border-[rgba(var(--hudby-accent-rgb),0.2)] border-t-[rgb(var(--hudby-accent-rgb))] rounded-full animate-spin"></div>
      </div>
    );
  }

  if (authError?.type === 'banned') {
    return (
      <div className="fixed inset-0 flex items-center justify-center bg-[rgb(var(--hudby-bg-rgb))] p-4">
        <div className="max-w-sm text-center">
          <Ban size={40} className="mx-auto mb-4" style={{ color: "rgb(var(--hudby-danger-rgb))" }} />
          <h2 className="hudby-text-bright text-[20px] font-semibold">Account Banned</h2>
          <p className="hudby-muted mt-2 text-[14px]">Your account has been banned. If you believe this is an error, please contact support.</p>
          <button onClick={() => { logout(false); window.location.href = '/'; }} className="hudby-glass-btn mt-6 px-5 py-2.5 text-[13px]">
            Log out
          </button>
        </div>
      </div>
    );
  }
  if (authError?.type === 'deleted') {
    return (
      <div className="fixed inset-0 flex items-center justify-center bg-[rgb(var(--hudby-bg-rgb))] p-4">
        <div className="max-w-sm text-center">
          <Trash2 size={40} className="mx-auto mb-4" style={{ color: "rgb(var(--hudby-danger-rgb))" }} />
          <h2 className="hudby-text-bright text-[20px] font-semibold">Account Deleted</h2>
          <p className="hudby-muted mt-2 text-[14px]">This account has been deleted and can no longer be accessed. If you believe this is an error, please contact support.</p>
          <button onClick={() => { logout(false); window.location.href = '/login'; }} className="hudby-glass-btn mt-6 px-5 py-2.5 text-[13px]">
            Back to login
          </button>
        </div>
      </div>
    );
  }
  if (authError?.type === 'user_not_registered') return <UserNotRegisteredError />;

  // An enrolled authenticator is required before rendering any protected app surface.
  if (isAuthenticated && (mfaCheckError || mfaRequired)) {
    return <MfaGate error={mfaCheckError} onRetry={checkUserAuth} />;
  }

  const authPaths = ["/login", "/register", "/legal"];
  if (authPaths.includes(location.pathname)) {
    return (
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/legal" element={<Legal />} />
      </Routes>
    );
  }

  // Maintenance mode: authenticated non-admin users see the maintenance screen.
  // Admins always bypass. Registration (login/register) stays accessible.
  if (isAuthenticated && user?.role !== 'admin' && maintenanceMode) {
    return <MaintenanceScreen />;
  }

  if (authError?.type === 'auth_required' || (!isAuthenticated && authChecked)) {
    const returnTo = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/login?returnTo=${returnTo}`} replace />;
  }

  return (
    <AppShell>
      <Routes>
        <Route path="/chat" element={<Chat />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="/api-keys" element={<ApiKeys />} />
        <Route path="/billing" element={<Billing />} />
        <Route path="/connectors" element={<Connectors />} />
        <Route path="/bots" element={<Bots />} />
        <Route path="/library" element={<Library />} />
        <Route path="/bots/new" element={<BotBuilder />} />
        <Route path="/bots/:id/edit" element={<BotBuilder />} />
        <Route path="/code" element={<Code />} />
        <Route path="/image" element={<ImageStudio />} />
        <Route path="/video" element={<Video />} />
        <Route path="/voice-audio" element={<VoiceAudio />} />
        <Route path="/affiliate" element={<Affiliate />} />
        <Route path="/admin" element={<Admin />} />
        <Route path="/" element={<Chat />} />
        <Route path="*" element={<PageNotFound />} />
      </Routes>
    </AppShell>
  );
};

function App() {
  return (
    <AuthProvider>
      <QueryClientProvider client={queryClientInstance}>
        <ThemeProvider>
          <Router>
            <ScrollToTop />
            <Suspense fallback={<div className="fixed inset-0 flex items-center justify-center bg-[rgb(var(--hudby-bg-rgb))]"><span className="text-xs hudby-muted">Loading HUDBY…</span></div>}>
              <AuthenticatedApp />
            </Suspense>
          </Router>
          <Toaster />
        </ThemeProvider>
      </QueryClientProvider>
    </AuthProvider>
  )
}

export default App