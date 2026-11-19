import React, { useState } from "react";
import { Edit2, Trash2, Archive, MoreVertical, ChevronRight } from "lucide-react";
import type { Bloco } from "../types/database";
import { ColorBar } from "./ColorBar";
import { useLanguage } from "../contexts/LanguageContext";

interface BlocoCardProps {
  bloco: Bloco;
  onClick?: () => void;
  onEdit?: (bloco: Bloco) => void;
  onArchive?: (bloco: Bloco) => void;
  onDelete?: (bloco: Bloco) => void;
}

export const BlocoCard: React.FC<BlocoCardProps> = ({
  bloco,
  onClick,
  onEdit,
  onArchive,
  onDelete,
}) => {
  const { t } = useLanguage();
  const [menuOpen, setMenuOpen] = useState(false);
  const progressPercent = bloco.meta_total
    ? Math.round((bloco.meta_atual / bloco.meta_total) * 100)
    : 0;

  const statusColor = {
    Learning: "bg-tertiary-container text-on-tertiary-container",
    Career: "bg-primary text-on-primary",
    Personal: "bg-primary-container text-on-primary-container",
    Leisure: "bg-secondary-container text-on-secondary-container",
  } as Record<string, string>;

  const catKey = bloco.categoria ? `block.cat${bloco.categoria}` : "";
  const categoryLabel = catKey && t(catKey) !== catKey ? t(catKey) : bloco.categoria;

  return (
    <div
      onClick={onClick}
      className={`relative overflow-visible md:overflow-hidden rounded-xl md:rounded-lg border border-outline-variant/70 bg-surface-container transition-all md:hover:shadow-lg flex flex-col h-full ${
        onClick ? "cursor-pointer" : ""
      }`}
    >
      {/* Color bar at the top */}
      <ColorBar color={(bloco.icone as string) || "#669646"} className="rounded-t-xl md:rounded-t-lg" />

      {/* Main content - grows to fill available space */}
      <div className="p-4 flex flex-col flex-1">
        {/* Header with badges + mobile action menu */}
        <div className="min-h-6 mb-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 flex-wrap">
            {bloco.ativo && (
              <span className="inline-block px-2 py-0.5 rounded-full bg-primary/15 text-primary md:bg-primary md:text-on-primary text-[11px] font-medium">
                {t("common.active")}
              </span>
            )}
            {categoryLabel && (
              <span
                className={`inline-block px-2 py-0.5 rounded-full text-[11px] font-medium ${
                  statusColor[bloco.categoria] || "bg-surface-variant text-on-surface"
                }`}
              >
                {categoryLabel}
              </span>
            )}
          </div>

          {/* Mobile contextual menu (replaces footer icon row on < md) */}
          <div className="relative md:hidden flex items-center gap-1">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setMenuOpen(!menuOpen);
              }}
              aria-label={`Mais ações: ${bloco.nome}`}
              aria-expanded={menuOpen}
              className="min-w-[36px] min-h-[36px] -mr-1.5 flex items-center justify-center rounded-full text-on-surface-variant hover:bg-surface-container-high transition-colors"
            >
              <MoreVertical size={18} aria-hidden="true" />
            </button>
            {menuOpen && (
              <>
                <div
                  className="fixed inset-0 z-10"
                  onClick={(e) => {
                    e.stopPropagation();
                    setMenuOpen(false);
                  }}
                />
                <div
                  className="absolute right-0 top-full mt-1 w-44 bg-surface rounded-xl shadow-lg border border-outline-variant z-20 py-1"
                  onClick={(e) => e.stopPropagation()}
                >
                  {onEdit && (
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onEdit(bloco);
                      }}
                      className="w-full text-left px-4 py-2.5 text-body-sm text-on-surface hover:bg-surface-container-high flex items-center gap-2.5"
                    >
                      <Edit2 size={15} aria-hidden="true" />
                      {t("common.edit")}
                    </button>
                  )}
                  {onArchive && (
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onArchive(bloco);
                      }}
                      className="w-full text-left px-4 py-2.5 text-body-sm text-on-surface hover:bg-surface-container-high flex items-center gap-2.5"
                    >
                      <Archive size={15} aria-hidden="true" />
                      {t("common.archive")}
                    </button>
                  )}
                  {onDelete && (
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onDelete(bloco);
                      }}
                      className="w-full text-left px-4 py-2.5 text-body-sm text-error hover:bg-error-container/40 flex items-center gap-2.5"
                    >
                      <Trash2 size={15} aria-hidden="true" />
                      {t("common.delete")}
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        </div>

        {/* Title */}
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-title-sm md:text-base font-sans font-bold text-on-surface mb-1 line-clamp-2 md:min-h-7">
            {bloco.nome}
          </h3>
          <ChevronRight
            size={18}
            className="md:hidden text-on-surface-variant flex-shrink-0"
            aria-hidden="true"
          />
        </div>

        {/* Description */}
        {(bloco.descricao || true) && (
          <p className="text-xs text-on-surface-variant line-clamp-2 mb-1 md:mb-3 md:min-h-7">
            {bloco.descricao || ""}
          </p>
        )}

        {/* Progress bar - only shown if meta exists */}
        {bloco.meta_total > 0 && (
          <div className="mt-auto pt-2">
            <div className="flex justify-between mb-1">
              <span className="text-xs text-on-surface-variant">
                {bloco.meta_label || "Progress"}
              </span>
              <span className="text-xs font-medium text-on-surface">
                {bloco.meta_atual} / {bloco.meta_total} ({progressPercent}%)
              </span>
            </div>
            <div className="h-1 bg-surface-container-high rounded-full overflow-hidden">
              <div
                className="h-full bg-primary transition-all"
                style={{ width: `${Math.min(progressPercent, 100)}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Footer actions - shown on desktop (md:flex), hidden on mobile */}
      <div className="hidden md:flex px-4 py-3 border-t border-outline-variant gap-3 flex-shrink-0 justify-start">
        <button
          onClick={(e) => {
            e.stopPropagation();
            onEdit?.(bloco);
          }}
          className="p-2 text-[#6B705C] hover:bg-[#A5A58D] hover:bg-opacity-20 rounded transition-colors"
          title={t("common.edit")}
        >
          <Edit2 size={18} />
        </button>
        {onArchive && (
          <button
            onClick={(e) => {
              e.stopPropagation();
              onArchive(bloco);
            }}
            className="p-2 text-[#6B705C] hover:bg-[#A5A58D] hover:bg-opacity-20 rounded transition-colors"
            title={t("common.archive")}
          >
            <Archive size={18} />
          </button>
        )}
        {onDelete && (
          <button
            onClick={(e) => {
              e.stopPropagation();
              onDelete(bloco);
            }}
            className="p-2 text-[#A5A58D] hover:text-[#6B705C] hover:bg-[#A5A58D] hover:bg-opacity-20 rounded transition-colors"
            title={t("common.delete")}
          >
            <Trash2 size={18} />
          </button>
        )}
      </div>
    </div>
  );
};
