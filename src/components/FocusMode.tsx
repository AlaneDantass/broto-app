import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, BrainCircuit } from "lucide-react";
import type { Task } from "../types/database";
import { useLanguage } from "../contexts/LanguageContext";
import { ConfirmModal } from "./ConfirmModal";
import { useDialog } from "../hooks/useDialog";

interface FocusModeProps {
  task: Task;
  onClose: () => void;
  /** Salva o tempo e conclui a tarefa. Deve lançar erro se não salvar. */
  onSave: (timeSpent: number) => Promise<void>;
  onCaptureDesvio?: () => void;
  /** % do tempo estimado a partir do qual avisa hiperfoco. Padrão: 150. */
  hyperfocusPercent?: number;
}

export const FocusMode: React.FC<FocusModeProps> = ({
  task,
  onClose,
  onSave,
  onCaptureDesvio,
  hyperfocusPercent,
}) => {
  const { t, language } = useLanguage();
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [isConfirmExitOpen, setIsConfirmExitOpen] = useState(false);
  const [isRunning, setIsRunning] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isDone, setIsDone] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  useDialog(dialogRef, true, () => (isDone ? onClose() : setIsConfirmExitOpen(true)));

  useEffect(() => {
    if (isDone) closeRef.current?.focus();
  }, [isDone]);

  useEffect(() => {
    if (!isRunning) return;

    const interval = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);

    return () => clearInterval(interval);
  }, [isRunning]);

  const hyperFocusThreshold =
    task.tempo_estimado_minutos &&
    elapsedSeconds * 100 > task.tempo_estimado_minutos * 60 * (hyperfocusPercent || 150);

  const handleSave = async () => {
    setIsSaving(true);
    setSaveFailed(false);
    try {
      const timeSpentMinutes = Math.round(elapsedSeconds / 60);
      await onSave(timeSpentMinutes);
      setIsRunning(false);
      setIsDone(true);
    } catch (err) {
      console.error("Erro ao concluir tarefa no Modo Foco:", err);
      setSaveFailed(true);
    } finally {
      setIsSaving(false);
    }
  };

  const handleClose = () => {
    setIsConfirmExitOpen(true);
  };

  const formatTime = (seconds: number) => {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;

    if (hours > 0) {
      return `${hours}h ${minutes}m ${secs}s`;
    }
    return `${minutes}m ${secs}s`;
  };

  const estimatedMinutes = task.tempo_estimado_minutos || 0;
  const elapsedMinutes = Math.round(elapsedSeconds / 60);

  return createPortal(
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="focus-mode-title"
      tabIndex={-1}
      className="fixed inset-0 bg-black/80 z-50 flex overflow-y-auto p-4 focus:outline-none"
    >
      <div className="bg-surface rounded-xl shadow-2xl p-6 sm:p-12 max-w-md w-full text-center m-auto">
        {/* Header */}
        <h2 id="focus-mode-title" className="text-headline-md font-sans font-bold text-on-surface mb-2">
          {t("focus.active")}
        </h2>
        <p className="text-body-md text-on-surface-variant mb-8">
          {task.titulo}
        </p>

        {isDone ? (
          <div className="space-y-6">
            <p role="status" className="flex items-center justify-center gap-2 text-body-lg font-semibold text-primary">
              <Check size={22} aria-hidden="true" />
              {language === "en" ? "Task completed" : "Tarefa concluída"}
            </p>
            <button
              ref={closeRef}
              type="button"
              onClick={onClose}
              className="w-full min-h-[44px] px-4 py-3 bg-primary text-on-primary rounded-lg font-medium hover:bg-primary-container hover:text-on-primary-container transition-colors"
            >
              {t("common.close")}
            </button>
          </div>
        ) : (
          <>
          {/* Timer */}
          <div className="mb-8">
            <div className="text-6xl font-sans text-primary font-bold tabular-nums">
              {formatTime(elapsedSeconds)}
            </div>

            {estimatedMinutes > 0 && (
              <p className="text-body-sm text-on-surface-variant mt-4">
                {t("focus.estimated")}: {estimatedMinutes}min | {t("focus.elapsed")}: {elapsedMinutes}min
              </p>
            )}
          </div>

          {/* Hyperfocus warning */}
          {hyperFocusThreshold && (
            <div className="mb-6 p-4 bg-tertiary-container border border-tertiary rounded-lg">
              <p className="text-body-sm text-on-tertiary-container">
                {t("focus.hyperfocusWarning")}
              </p>
            </div>
          )}

          {/* Progress bar */}
          {estimatedMinutes > 0 && (
            <div className="mb-8">
              <div className="h-2 bg-surface-container rounded-full overflow-hidden">
                <div
                  className="h-full bg-primary transition-all"
                  style={{
                    width: `${Math.min((elapsedMinutes / estimatedMinutes) * 100, 100)}%`,
                  }}
                />
              </div>
            </div>
          )}

          {/* Control buttons */}
          <div className="space-y-3 mb-6">
            <div className="flex gap-3">
              <button
                onClick={() => setIsRunning(!isRunning)}
                className="flex-1 px-4 py-3 bg-secondary text-on-secondary rounded-lg font-medium hover:bg-secondary-container hover:text-on-secondary-container transition-colors"
              >
                {isRunning ? t("focus.pause") : t("focus.resume")}
              </button>
              <button
                onClick={handleSave}
                disabled={isSaving}
                className="flex-1 px-4 py-3 bg-primary text-on-primary rounded-lg font-medium enabled:hover:bg-primary-container enabled:hover:text-on-primary-container transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {isSaving ? (
                  t("task.saving")
                ) : (
                  <>
                    <Check size={18} />
                    {t("focus.completed")}
                  </>
                )}
              </button>
            </div>

            {saveFailed && (
              <p role="alert" className="p-3 rounded-lg border border-error bg-error-container text-body-sm text-on-error-container">
                {language === "en"
                  ? "Couldn't save. The task is still open, try again."
                  : "Não foi possível salvar. A tarefa continua aberta, tente de novo."}
              </p>
            )}

            {/* Capture desvio button */}
            {onCaptureDesvio && (
              <button
                onClick={() => {
                  setIsRunning(false);
                  onCaptureDesvio();
                }}
                className="w-full px-4 py-2 bg-tertiary-container text-on-tertiary-container rounded-lg hover:opacity-80 transition-opacity font-medium flex items-center justify-center gap-2"
              >
                <BrainCircuit size={18} />
                {t("focus.capture")}
              </button>
            )}
          </div>

          {/* Close button */}
          <button
            onClick={handleClose}
            className="w-full px-4 py-2 text-on-surface-variant hover:text-on-surface transition-colors"
          >
            {t("focus.exitWithoutSaving")}
          </button>
          </>
        )}
      </div>

      <ConfirmModal
        isOpen={isConfirmExitOpen}
        onClose={() => setIsConfirmExitOpen(false)}
        onConfirm={onClose}
        title={t("focus.confirmExit")}
        message={t("focus.confirmExit")}
        confirmLabel={t("common.confirm")}
        cancelLabel={t("common.cancel")}
        isDanger={false}
      />
    </div>,
    document.body
  );
};
