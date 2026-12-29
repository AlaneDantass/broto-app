import React, { useEffect, useState } from "react";
import { X } from "lucide-react";
import type { IdeiaFutura } from "../types/database";
import { DescricaoTexto } from "./DescricaoTexto";
import { useLanguage } from "../contexts/LanguageContext";

interface IdeiaCardProps {
  ideia: IdeiaFutura;
  onEdit?: () => void;
  onDelete?: () => void;
  /** Ausente quando a ideia já está em Projetos. */
  onQueue?: () => void;
}

export const IdeiaCard: React.FC<IdeiaCardProps> = ({ ideia, onEdit, onDelete, onQueue }) => {
  const { t } = useLanguage();
  const [zoomed, setZoomed] = useState(false);

  useEffect(() => {
    if (!zoomed) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setZoomed(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [zoomed]);

  return (
    <>
      <div className="bg-surface-container rounded-lg overflow-hidden shadow-sm hover:shadow-md transition-shadow border border-outline-variant">
        {/* Imagem */}
        {ideia.imagem_url && (
          <button
            type="button"
            onClick={() => setZoomed(true)}
            aria-label={`${t("common.zoomImage")}: ${ideia.titulo}`}
            className="w-full h-40 bg-surface-variant overflow-hidden block cursor-zoom-in focus:outline-none focus:ring-2 focus:ring-primary"
          >
            <img
              src={ideia.imagem_url}
              alt={ideia.titulo}
              className="w-full h-full object-cover hover:scale-[1.02] transition-transform"
            />
          </button>
        )}

        {/* Conteúdo */}
        <div className="p-4 space-y-3">
          <h3 className="text-label-lg font-medium text-on-surface">
            {ideia.titulo}
          </h3>

          {ideia.descricao && (
            <DescricaoTexto
              texto={ideia.descricao}
              className="text-body-sm text-on-surface-variant line-clamp-3"
            />
          )}

          {/* Tags */}
          {ideia.tag && (
            <div className="flex flex-wrap gap-2">
              <span className="px-2 py-1 bg-secondary-container text-on-secondary-container rounded text-label-xs font-medium">
                {ideia.tag}
              </span>
            </div>
          )}

          {/* Ações */}
          <div className="flex gap-2 pt-2">
            {onEdit && (
              <button
                type="button"
                onClick={onEdit}
                className="flex-1 min-h-[38px] px-3 py-2 bg-primary-container text-on-primary-container rounded-lg text-label-sm font-medium hover:opacity-90 transition-opacity cursor-pointer"
              >
                {t("common.edit")}
              </button>
            )}
            {onDelete && (
              <button
                type="button"
                onClick={onDelete}
                className="flex-1 min-h-[38px] px-3 py-2 bg-surface hover:bg-error-container text-on-surface hover:text-error rounded-lg text-label-sm font-medium transition-colors cursor-pointer"
              >
                {t("common.delete")}
              </button>
            )}
          </div>
          {onQueue && (
            <button
              type="button"
              onClick={onQueue}
              className="hidden md:block w-full min-h-[38px] px-3 py-2 border border-outline text-on-surface rounded-lg text-label-sm font-medium hover:bg-surface-container-high transition-colors cursor-pointer"
            >
              Adicionar à fila de projetos
            </button>
          )}
        </div>
      </div>

      {zoomed && ideia.imagem_url && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={ideia.titulo}
          className="fixed inset-0 z-[110] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setZoomed(false)}
        >
          <button
            type="button"
            onClick={() => setZoomed(false)}
            aria-label={t("common.closeImage")}
            className="fixed top-4 right-4 w-11 h-11 rounded-full bg-surface text-on-surface flex items-center justify-center shadow-lg hover:bg-surface-container-high transition-colors cursor-pointer"
          >
            <X size={20} aria-hidden="true" />
          </button>
          <img
            src={ideia.imagem_url}
            alt={ideia.titulo}
            className="max-w-full max-h-[85vh] rounded-xl shadow-2xl object-contain"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </>
  );
};
