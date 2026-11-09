import React, { useMemo, useState } from "react";
import { LogOut, ShieldCheck, AlertTriangle, Clock } from "lucide-react";
import { Modal } from "./Modal";
import { useAuth } from "../contexts/AuthContext";
import { usePerfil } from "../hooks/usePerfil";
import { useLanguage } from "../contexts/LanguageContext";

interface LogoutConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirmLogout: () => Promise<void> | void;
  hasUnsavedChanges?: boolean;
}

interface ActivePomodoroSnapshot {
  isActive: boolean;
  isPaused: boolean;
  isBreakTime: boolean;
  timeRemaining: number;
}

export const LogoutConfirmModal: React.FC<LogoutConfirmModalProps> = ({
  isOpen,
  onClose,
  onConfirmLogout,
  hasUnsavedChanges = false,
}) => {
  const { user } = useAuth();
  const { perfil } = usePerfil();
  const { language } = useLanguage();
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const activePomodoro = useMemo<ActivePomodoroSnapshot | null>(() => {
    if (!isOpen) return null;
    try {
      const raw = sessionStorage.getItem("broto_active_pomodoro");
      if (!raw) return null;
      const parsed = JSON.parse(raw) as ActivePomodoroSnapshot;
      return parsed?.isActive ? parsed : null;
    } catch {
      return null;
    }
  }, [isOpen]);

  const displayName = useMemo(() => {
    if (perfil?.primeiro_nome) {
      return [perfil.primeiro_nome, perfil.sobrenome].filter(Boolean).join(" ");
    }
    return user?.email?.split("@")[0] || (language === "en" ? "User" : "Usuário");
  }, [perfil, user, language]);

  const handleConfirm = async () => {
    if (isLoggingOut) return;
    setIsLoggingOut(true);
    try {
      sessionStorage.removeItem("broto_active_pomodoro");
      await onConfirmLogout();
      onClose();
    } finally {
      setIsLoggingOut(false);
    }
  };

  const formatRemaining = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={isLoggingOut ? () => {} : onClose}
      title={language === "en" ? "Leave Sanctuary?" : "Sair do Santuário?"}
    >
      <div className="space-y-5 w-full max-w-md">
        {/* Eyebrow / Human Checkpoint header (VELTO & ELUNE pattern) */}
        <div className="space-y-1.5">
          <p className="text-[11px] uppercase tracking-[0.14em] text-on-surface-variant font-semibold">
            {language === "en"
              ? "SESSION CHECKPOINT · ONE LAST LOOK"
              : "CHECKPOINT DE SAÍDA · CONFIRMAÇÃO"}
          </p>
          <p className="text-body-md text-on-surface-variant leading-relaxed">
            {language === "en"
              ? "Your blocks, tasks and captured thoughts are safely synced. Confirm below if you want to disconnect your account on this device."
              : "Seus blocos, tarefas e pensamentos capturados estão salvos e sincronizados. Confirme abaixo caso realmente deseje desconectar sua conta deste dispositivo."}
          </p>
        </div>

        {/* Account Identity Summary Card */}
        <div className="rounded-xl bg-surface-container-low border border-outline-variant/60 p-3.5 flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-full bg-primary/15 text-primary flex items-center justify-center font-semibold text-body-md flex-shrink-0 overflow-hidden border border-outline-variant/50">
            {perfil?.avatar_url ? (
              <img
                src={perfil.avatar_url}
                alt={displayName}
                className="w-full h-full object-cover"
              />
            ) : (
              displayName[0]?.toUpperCase() || "B"
            )}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-body-md font-semibold text-on-surface truncate">
              {displayName}
            </p>
            {user?.email && (
              <p className="text-label-sm text-on-surface-variant truncate">
                {user.email}
              </p>
            )}
          </div>
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-primary/10 text-primary text-label-xs font-medium flex-shrink-0">
            <ShieldCheck size={13} aria-hidden="true" />
            {language === "en" ? "Synced" : "Sincronizado"}
          </span>
        </div>

        {/* Contextual Warnings (Active Pomodoro or Unsaved Edits) */}
        {activePomodoro && (
          <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-3.5 flex items-start gap-3">
            <Clock
              size={18}
              className="text-amber-700 dark:text-amber-300 flex-shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <div className="text-label-sm text-on-surface leading-relaxed">
              <p className="font-semibold">
                {language === "en"
                  ? "Active Pomodoro timer detected"
                  : "Há um ciclo de Pomodoro em andamento"}
              </p>
              <p className="text-on-surface-variant mt-0.5">
                {language === "en"
                  ? `Signing out now will end your current ${
                      activePomodoro.isBreakTime ? "break" : "focus"
                    } timer (${formatRemaining(activePomodoro.timeRemaining)} remaining).`
                  : `Sair da conta agora encerrará seu cronômetro de ${
                      activePomodoro.isBreakTime ? "pausa" : "foco"
                    } atual (${formatRemaining(activePomodoro.timeRemaining)} restantes).`}
              </p>
            </div>
          </div>
        )}

        {hasUnsavedChanges && (
          <div className="rounded-xl bg-error/10 border border-error/30 p-3.5 flex items-start gap-3">
            <AlertTriangle
              size={18}
              className="text-error flex-shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <div className="text-label-sm text-on-surface leading-relaxed">
              <p className="font-semibold text-error">
                {language === "en"
                  ? "Unsaved profile changes"
                  : "Alterações não salvas nesta página"}
              </p>
              <p className="text-on-surface-variant mt-0.5">
                {language === "en"
                  ? "You have edited fields that haven't been saved yet. Signing out will discard those edits."
                  : "Você editou campos que ainda não foram salvos. Sair agora descartará essas alterações."}
              </p>
            </div>
          </div>
        )}

        {/* Action Buttons — Safe Primary Action First (VELTO / Two-Do pattern) */}
        <div className="flex flex-col gap-2.5 pt-1">
          <button
            type="button"
            onClick={onClose}
            disabled={isLoggingOut}
            className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-primary text-on-primary font-semibold text-body-md hover:bg-primary-container hover:text-on-primary-container transition-colors flex items-center justify-center gap-2 shadow-sm cursor-pointer"
          >
            {language === "en" ? "Stay in Broto" : "Continuar no Broto"}
          </button>

          <button
            type="button"
            onClick={handleConfirm}
            disabled={isLoggingOut}
            className="w-full min-h-[46px] px-5 py-2.5 rounded-xl border border-error/35 text-error hover:bg-error/10 font-medium text-body-sm transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
          >
            <LogOut size={17} aria-hidden="true" />
            {isLoggingOut
              ? language === "en"
                ? "Signing out..."
                : "Saindo da conta..."
              : language === "en"
              ? "Sign out of account"
              : "Confirmar e sair da conta"}
          </button>
        </div>
      </div>
    </Modal>
  );
};
