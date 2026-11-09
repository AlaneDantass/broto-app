import React from "react";
import { Modal } from "./Modal";
import { useLanguage } from "../contexts/LanguageContext";
import { Trash2, X, AlertTriangle } from "lucide-react";

interface ConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  isDanger?: boolean;
  confirmIcon?: React.ReactNode;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  isOpen,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel,
  cancelLabel,
  isDanger = true,
  confirmIcon,
}) => {
  const { language } = useLanguage();

  const defaultConfirmLabel = isDanger
    ? language === "en"
      ? "Delete"
      : "Remover"
    : language === "en"
    ? "Confirm"
    : "Confirmar";
  const defaultCancelLabel = language === "en" ? "Cancel" : "Cancelar";

  const resolvedIcon =
    confirmIcon !== undefined ? (
      confirmIcon
    ) : isDanger ? (
      <Trash2 size={18} aria-hidden="true" />
    ) : (
      <AlertTriangle size={18} aria-hidden="true" />
    );

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={title}>
      <div className="space-y-6 w-full max-w-md">
        <p className="text-body-md text-on-surface-variant leading-relaxed">
          {message}
        </p>
        <div className="flex flex-col-reverse sm:flex-row gap-2.5 sm:justify-end pt-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 py-2.5 bg-surface-container hover:bg-surface-container-high text-on-surface rounded-xl text-label-md font-medium transition-colors flex items-center justify-center gap-2"
          >
            <X size={18} aria-hidden="true" />
            {cancelLabel || defaultCancelLabel}
          </button>
          <button
            type="button"
            onClick={() => {
              onConfirm();
              onClose();
            }}
            className={`min-h-[44px] px-4 py-2.5 rounded-xl text-label-md font-medium transition-colors flex items-center justify-center gap-2 ${
              isDanger
                ? "bg-error text-white hover:bg-opacity-90"
                : "bg-primary text-on-primary hover:bg-primary-container hover:text-on-primary-container"
            }`}
          >
            {resolvedIcon}
            {confirmLabel || defaultConfirmLabel}
          </button>
        </div>
      </div>
    </Modal>
  );
};
