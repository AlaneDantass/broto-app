import React from "react";
import { AlertTriangle, RefreshCw, Home } from "lucide-react";

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error("ErrorBoundary capturou erro:", error, errorInfo);
  }

  handleReload = () => {
    this.setState({ hasError: false, error: null });
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      const isEn =
        typeof localStorage !== "undefined" &&
        localStorage.getItem("broto_language") === "en";

      return (
        <div
          className="min-h-screen bg-surface-container-low text-on-surface font-sans flex items-center justify-center p-6"
          role="alert"
        >
          <div className="w-full max-w-md bg-surface rounded-2xl border border-outline-variant p-8 shadow-sm text-center space-y-5">
            <div className="mx-auto w-14 h-14 rounded-2xl bg-error/10 text-error flex items-center justify-center">
              <AlertTriangle size={28} aria-hidden="true" />
            </div>

            <div className="space-y-2">
              <h1 className="text-xl font-bold text-on-surface">
                {isEn
                  ? "Something unexpected happened"
                  : "Algo inesperado aconteceu"}
              </h1>
              <p className="text-sm text-on-surface-variant leading-relaxed">
                {isEn
                  ? "We hit an unexpected issue while rendering this screen. Reloading usually resolves it right away."
                  : "Encontramos uma falha ao exibir esta tela. Recarregar a página costuma resolver imediatamente sem afetar seus dados."}
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={this.handleReload}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-primary text-on-primary font-semibold text-sm hover:opacity-90 transition cursor-pointer"
              >
                <RefreshCw size={16} aria-hidden="true" />
                {isEn ? "Reload screen" : "Recarregar tela"}
              </button>
              <a
                href="/"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg border border-outline-variant bg-surface text-on-surface font-semibold text-sm hover:bg-surface-container-low transition"
              >
                <Home size={16} aria-hidden="true" />
                {isEn ? "Back to Home" : "Voltar para o início"}
              </a>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
