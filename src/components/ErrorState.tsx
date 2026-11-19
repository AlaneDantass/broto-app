import React, { useEffect, useState } from "react";
import { AlertCircle, RefreshCw, WifiOff } from "lucide-react";
import { useLanguage } from "../contexts/LanguageContext";
import { formatFriendlyError } from "../utils/errors";

interface ErrorStateProps {
  error: unknown;
  onRetry?: () => void;
  className?: string;
}

export const ErrorState: React.FC<ErrorStateProps> = ({
  error,
  onRetry,
  className = "",
}) => {
  const { language, t } = useLanguage();
  const info = formatFriendlyError(error, language);

  return (
    <div
      role="alert"
      className={`rounded-xl border border-error/30 bg-surface p-6 text-center space-y-3 shadow-sm ${className}`}
    >
      <div className="mx-auto w-11 h-11 rounded-full bg-error/10 text-error flex items-center justify-center">
        {info.isOffline ? (
          <WifiOff size={22} aria-hidden="true" />
        ) : (
          <AlertCircle size={22} aria-hidden="true" />
        )}
      </div>
      <div className="space-y-1 max-w-md mx-auto">
        <h2 className="text-base font-bold text-on-surface">{info.title}</h2>
        <p className="text-sm text-on-surface-variant">{info.message}</p>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-primary text-on-primary text-sm font-semibold hover:opacity-90 transition cursor-pointer"
        >
          <RefreshCw size={15} aria-hidden="true" />
          {t("errors.tryAgain")}
        </button>
      )}
    </div>
  );
};

export const OfflineBanner: React.FC = () => {
  const { t } = useLanguage();
  const [offline, setOffline] = useState<boolean>(() =>
    typeof navigator !== "undefined" ? !navigator.onLine : false
  );

  useEffect(() => {
    const handleOffline = () => setOffline(true);
    const handleOnline = () => setOffline(false);

    window.addEventListener("offline", handleOffline);
    window.addEventListener("online", handleOnline);
    return () => {
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("online", handleOnline);
    };
  }, []);

  if (!offline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 md:bottom-4 left-4 right-4 md:left-auto md:right-6 md:max-w-md z-50 rounded-xl border border-amber-500/40 bg-amber-50 text-amber-950 px-4 py-3 shadow-lg flex items-start gap-3"
    >
      <WifiOff size={18} className="mt-0.5 flex-shrink-0 text-amber-700" aria-hidden="true" />
      <div className="text-xs leading-relaxed">
        <p className="font-bold">{t("errors.offlineTitle")}</p>
        <p className="text-amber-900">{t("errors.offlineSubtitle")}</p>
      </div>
    </div>
  );
};
