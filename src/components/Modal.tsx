import React, { useId, useRef } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { useDialog } from "../hooks/useDialog";

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  children: React.ReactNode;
  title?: string;
}

export const Modal: React.FC<ModalProps> = ({ isOpen, onClose, children, title }) => {
  const titleId = useId();

  const dialogRef = useRef<HTMLDivElement>(null);
  useDialog(dialogRef, isOpen, onClose);

  if (!isOpen) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/40"
      style={{ backdropFilter: "blur(2px)" }}
      onClick={onClose}
    >
      {/* Modal / Mobile Bottom Sheet */}
      <div
        ref={dialogRef}
        role="dialog"
        tabIndex={-1}
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        className="relative bg-surface sm:bg-surface-container rounded-t-2xl sm:rounded-lg shadow-xl sm:shadow-lg px-5 pt-3 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:p-8 max-h-[88vh] sm:max-h-[90vh] w-full max-w-lg overflow-y-auto focus:outline-none border-t sm:border border-outline-variant/60 animate-in slide-in-from-bottom-4 sm:fade-in duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drag handle indicator on mobile */}
        <div
          aria-hidden="true"
          className="w-10 h-1 rounded-full bg-outline-variant/80 mx-auto mb-3 sm:hidden"
        />
        {title && (
          <div className="mb-4 pr-10">
            <h2 id={titleId} className="text-headline-sm sm:text-headline-md font-sans font-bold text-on-surface">
              {title}
            </h2>
          </div>
        )}
        {children}

        {/* Close button */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar modal"
          className="absolute top-3 right-3 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high transition-colors"
        >
          <X size={20} aria-hidden="true" />
        </button>
      </div>
    </div>,
    document.body
  );
};
