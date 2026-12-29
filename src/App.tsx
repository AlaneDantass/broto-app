import React, { Suspense, lazy, useEffect } from "react";
import { BrowserRouter as Router, Routes, Route, Navigate } from "react-router-dom";
import { getCurrent, onOpenUrl } from "@tauri-apps/plugin-deep-link";
import { AuthProvider, useAuth } from "./contexts/AuthContext";
import { LanguageProvider } from "./contexts/LanguageContext";
import { SensorialProvider } from "./contexts/SensorialContext";
import { PomodoroProvider } from "./contexts/PomodoroProvider";
import { usePomodoro } from "./hooks/usePomodoro";
import { AuthPage } from "./routes/AuthPage";
import { DashboardPage } from "./routes/DashboardPage";
import {
  SidebarNew,
  BottomTabBar,
  FloatingCaptureButton,
  NotificationBell,
  TopProgressBar,
  ErrorBoundary,
  OfflineBanner,
  SkeletonLoader,
} from "./components";
import { TransitionToast } from "./components/TransitionToast";
import { supabase } from "./lib/supabase";
import "./index.css";

const HojePage = lazy(() => import("./routes/HojePage").then((m) => ({ default: m.HojePage })));
const GaleriaPage = lazy(() => import("./routes/GaleriaPage").then((m) => ({ default: m.GaleriaPage })));
const ArquivosBlocoPage = lazy(() =>
  import("./routes/ArquivosBlocoPage").then((m) => ({ default: m.ArquivosBlocoPage }))
);
const BlocoDetailPage = lazy(() =>
  import("./routes/BlocoDetailPage").then((m) => ({ default: m.BlocoDetailPage }))
);
const DesviosPage = lazy(() =>
  import("./routes/DesviosPage").then((m) => ({ default: m.DesviosPage }))
);
const CalendarioPage = lazy(() =>
  import("./routes/CalendarioPage").then((m) => ({ default: m.CalendarioPage }))
);
const IdeiasPage = lazy(() => import("./routes/IdeiasPage").then((m) => ({ default: m.IdeiasPage })));
const ProjetosPage = lazy(() =>
  import("./routes/ProjetosPage").then((m) => ({ default: m.ProjetosPage }))
);
const ConectarIAPage = lazy(() =>
  import("./routes/ConectarIAPage").then((m) => ({ default: m.ConectarIAPage }))
);
const TriagemPage = lazy(() =>
  import("./routes/TriagemPage").then((m) => ({ default: m.TriagemPage }))
);
const ConfiguracoesPage = lazy(() =>
  import("./routes/ConfiguracoesPage").then((m) => ({ default: m.ConfiguracoesPage }))
);
const PerfilPage = lazy(() => import("./routes/PerfilPage").then((m) => ({ default: m.PerfilPage })));
const PrivacidadePage = lazy(() =>
  import("./routes/PrivacidadePage").then((m) => ({ default: m.PrivacidadePage }))
);
const TermosPage = lazy(() => import("./routes/TermosPage").then((m) => ({ default: m.TermosPage })));
const ConsentPage = lazy(() =>
  import("./routes/ConsentPage").then((m) => ({ default: m.ConsentPage }))
);
const NotFoundPage = lazy(() =>
  import("./routes/NotFoundPage").then((m) => ({ default: m.NotFoundPage }))
);

const PageFallback: React.FC<{ fullScreen?: boolean }> = ({ fullScreen = false }) => (
  <div
    className={
      fullScreen
        ? "min-h-screen bg-surface-container-low p-6 md:p-10 space-y-6"
        : "space-y-6"
    }
  >
    <SkeletonLoader variant="card" lines={2} />
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <SkeletonLoader variant="task" />
      <SkeletonLoader variant="task" />
    </div>
  </div>
);

const DashboardLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isWidgetVisible } = usePomodoro();

  return (
    <div className="flex flex-col md:flex-row h-screen bg-surface md:gap-4 md:p-4">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[120] focus:px-4 focus:py-2 focus:rounded-lg focus:bg-primary focus:text-on-primary focus:font-semibold focus:shadow-lg"
      >
        Ir para o conteúdo principal
      </a>
      <SidebarNew />
      <main id="main-content" tabIndex={-1} className="flex-1 overflow-auto md:rounded-2xl bg-surface focus:outline-none">
        {/* Espaço extra: o cronômetro minimizado não pode cobrir o fim da página. */}
        <div
          className={`px-5 pt-6 md:p-8 w-full min-h-full ${
            isWidgetVisible ? "pb-[calc(17rem+env(safe-area-inset-bottom))] md:pb-52" : "pb-28"
          }`}
        >
          <Suspense fallback={<PageFallback />}>{children}</Suspense>
        </div>
      </main>
      <BottomTabBar />
      <FloatingCaptureButton />
      <NotificationBell />
    </div>
  );
};

const ProtectedRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, loading, termsAccepted } = useAuth();

  if (loading) {
    return <PageFallback fullScreen />;
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (!termsAccepted) {
    return (
      <Suspense fallback={<PageFallback fullScreen />}>
        <ConsentPage />
      </Suspense>
    );
  }

  return <>{children}</>;
};

const withDashboardProtection = (node: React.ReactNode) => (
  <ProtectedRoute>
    <DashboardLayout>{node}</DashboardLayout>
  </ProtectedRoute>
);

function AppRoutes() {
  const { loading } = useAuth();

  if (loading) {
    return <PageFallback fullScreen />;
  }

  return (
    <Suspense fallback={<PageFallback fullScreen />}>
      <Routes>
        <Route path="/login" element={<AuthPage />} />
        <Route path="/privacidade" element={<PrivacidadePage />} />
        <Route path="/termos" element={<TermosPage />} />

        <Route path="/" element={withDashboardProtection(<DashboardPage />)} />
        <Route path="/dashboard" element={<Navigate to="/" replace />} />
        <Route path="/hoje" element={withDashboardProtection(<HojePage />)} />
        <Route path="/galeria" element={withDashboardProtection(<GaleriaPage />)} />
        <Route path="/arquivo-blocos" element={withDashboardProtection(<ArquivosBlocoPage />)} />
        <Route path="/bloco/:blocoId" element={withDashboardProtection(<BlocoDetailPage />)} />
        <Route path="/desvios" element={withDashboardProtection(<DesviosPage />)} />
        <Route path="/calendario" element={withDashboardProtection(<CalendarioPage />)} />
        <Route path="/ideias" element={withDashboardProtection(<IdeiasPage />)} />
        <Route path="/projetos" element={withDashboardProtection(<ProjetosPage />)} />
        <Route path="/projetos/conectar" element={withDashboardProtection(<ConectarIAPage />)} />
        <Route path="/triagem" element={withDashboardProtection(<TriagemPage />)} />
        <Route path="/configuracoes" element={withDashboardProtection(<ConfiguracoesPage />)} />
        <Route path="/perfil" element={withDashboardProtection(<PerfilPage />)} />

        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </Suspense>
  );
}

const isTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

function App() {
  useEffect(() => {
    if (!isTauri) return;

    const handleUrl = async (url: string) => {
      if (url.includes("access_token")) {
        try {
          const parsedUrl = new URL(url.replace("broto://", "http://localhost/"));
          const hashParams = new URLSearchParams(parsedUrl.hash.substring(1));
          const accessToken = hashParams.get("access_token");
          const refreshToken = hashParams.get("refresh_token");

          if (accessToken && refreshToken) {
            await supabase.auth.setSession({
              access_token: accessToken,
              refresh_token: refreshToken,
            });
          }
        } catch (err) {
          console.error("Erro ao processar URL de autenticação:", err);
        }
      }
    };

    let unsubscribeFn: (() => void) | undefined;

    const initDeepLink = async () => {
      try {
        const urls = await getCurrent();
        if (urls && urls.length > 0) {
          await handleUrl(urls[0]);
        }

        unsubscribeFn = await onOpenUrl((urls) => {
          if (urls && urls.length > 0) {
            handleUrl(urls[0]);
          }
        });
      } catch (err) {
        console.error("Falha ao inicializar o plugin de Deep Link:", err);
      }
    };

    initDeepLink();

    return () => {
      if (unsubscribeFn) {
        unsubscribeFn();
      }
    };
  }, []);

  return (
    <ErrorBoundary>
      <Router>
        <LanguageProvider>
          <AuthProvider>
            <SensorialProvider>
              <PomodoroProvider>
                <TopProgressBar />
                <AppRoutes />
              </PomodoroProvider>
              <TransitionToast />
              <OfflineBanner />
            </SensorialProvider>
          </AuthProvider>
        </LanguageProvider>
      </Router>
    </ErrorBoundary>
  );
}

export default App;
