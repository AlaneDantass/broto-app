import React, { useMemo } from "react";
import { Plus, Edit2, Trash2 } from "lucide-react";
import { Card } from "./Card";
import { useLanguage } from "../contexts/LanguageContext";
import { useSensorial } from "../contexts/SensorialContext";
import { PASTEL_PALETTE, PASTEL_GREEN_UNIFIED } from "../utils/pastelColors";
import type { Bloco, Task } from "../types/database";
import { isQuickDone } from "../utils/doneToday";

interface DoneTodaySectionProps {
  /** Tarefas já concluídas hoje (a ordenação é feita aqui). */
  tasks: Task[];
  blocos: Bloco[];
  onAdd: () => void;
  onEdit: (task: Task) => void;
  onDelete: (id: string) => void;
  onClear?: () => void;
}

/**
 * Lista em pontos das tarefas já executadas hoje.
 * Cada pontinho recebe uma cor pastel da paleta (em ciclo, pela ordem de
 * registro). Com "Poucas cores" ativo, todos usam o verde padrão.
 */
export const DoneTodaySection: React.FC<DoneTodaySectionProps> = ({
  tasks,
  onAdd,
  onEdit,
  onDelete,
  onClear,
}) => {
  const { t, language } = useLanguage();
  const { poucasCoresAtivo } = useSensorial();

  // Mais antigas primeiro: as novas entram no fim da lista e as cores já
  // atribuídas aos pontos anteriores não mudam.
  const sorted = useMemo(
    () =>
      [...tasks].sort((a, b) =>
        (a.concluido_em || a.criado_em).localeCompare(b.concluido_em || b.criado_em)
      ),
    [tasks]
  );

  return (
    <Card>
      <div className="space-y-4">
        <div className="flex items-center justify-between border-b border-outline-variant pb-2">
          <h2 className="text-headline-sm text-on-surface font-sans font-bold">
            {t("dashboard.doneToday")}
            {sorted.length > 0 && (
              <span className="text-on-surface-variant font-normal"> ({sorted.length})</span>
            )}
          </h2>
          <div className="flex items-center gap-1">
            {sorted.some(isQuickDone) && onClear && (
              <button
                type="button"
                onClick={onClear}
                className="text-xs text-on-surface-variant hover:text-error px-2 py-1 rounded hover:bg-surface-container-high transition-colors font-medium flex items-center gap-1"
                title={t("dashboard.clearDone")}
              >
                <Trash2 size={13} />
                <span>{t("common.clear")}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onAdd}
              className="p-1 hover:bg-surface-container-high rounded transition-colors text-primary"
              title={t("dashboard.addDone")}
            >
              <Plus size={20} />
            </button>
          </div>
        </div>

        {sorted.length === 0 ? (
          <div className="text-center py-6">
            <p className="text-body-sm text-on-surface mb-1">{t("dashboard.noDone")}</p>
            <p className="text-body-sm text-on-surface-variant">{t("dashboard.noDoneHint")}</p>
          </div>
        ) : (
          <ul className="space-y-1 max-h-72 overflow-y-auto pr-1">
            {sorted.map((task, index) => {
              const dot = poucasCoresAtivo
                ? PASTEL_GREEN_UNIFIED
                : PASTEL_PALETTE[index % PASTEL_PALETTE.length];
              const hora = task.concluido_em
                ? new Date(task.concluido_em).toLocaleTimeString(
                    language === "en" ? "en-US" : "pt-BR",
                    { hour: "2-digit", minute: "2-digit" }
                  )
                : null;

              return (
                <li
                  key={task.id}
                  className="group flex items-start gap-3 px-2 py-1.5 rounded-md hover:bg-surface-container-high transition-colors"
                >
                  <span
                    aria-hidden="true"
                    className="flex-shrink-0 w-3 h-3 rounded-full mt-1.5"
                    style={{
                      backgroundColor: dot.swatch,
                      border: `1.5px solid ${dot.border}`,
                    }}
                  />
                  <div className="flex-1 min-w-0">
                    <p className="text-body-md text-on-surface break-words">{task.titulo}</p>
                    {!poucasCoresAtivo && hora && (
                      <p className="text-label-sm text-on-surface-variant">
                        {hora}
                      </p>
                    )}
                  </div>
                  <div className="flex gap-1 flex-shrink-0 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                    <button
                      type="button"
                      onClick={() => onEdit(task)}
                      title={t("common.edit")}
                      className="p-1.5 text-[#A5A58D] hover:text-[#6B705C] hover:bg-[#A5A58D] hover:bg-opacity-20 rounded transition-colors"
                    >
                      <Edit2 size={16} />
                    </button>
                    {isQuickDone(task) && (
                      <button
                        type="button"
                        onClick={() => onDelete(task.id)}
                        title={t("common.delete")}
                        className="p-1.5 text-[#A5A58D] hover:text-[#6B705C] hover:bg-[#A5A58D] hover:bg-opacity-20 rounded transition-colors"
                      >
                        <Trash2 size={16} />
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Card>
  );
};
