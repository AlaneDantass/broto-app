import React from "react";
import {
  Zap,
  Edit2,
  Trash2,
  ChevronDown,
  ChevronUp,
  Target,
  Clock,
  Check,
  Plus,
  Minus,
  Play,
  MoreVertical,
  X,
} from "lucide-react";
import { ChecklistItems } from "./ChecklistItems";
import { DescricaoTexto } from "./DescricaoTexto";
import type { Bloco, Task } from "../types/database";
import { useLanguage } from "../contexts/LanguageContext";
import { useBlocos } from "../hooks/useBlocos";
import { supabase } from "../lib/supabase";
import { invalidateCachePrefix } from "../utils/hookCache";

interface TaskCardProps {
  task: Task;
  blocos?: Bloco[];
  onToggle?: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
  onFocus?: () => void;
  onStartPomodoro?: () => void;
  onMoved?: () => void;
  expandable?: boolean;
}

interface TaskCardPropsWithPomodoroUpdate extends TaskCardProps {
  onPomodoroUpdate?: (pomodoros_estimados: number | null) => void | Promise<void>;
}

// Altura mínima para o menu mostrar 2 opções; abaixo disso ele abre ao lado do botão.
const MIN_MENU_HEIGHT = 112;

// Largura mínima do cartão para os ícones de Foco, Editar e Deletar não espremerem o título.
// É pela largura do cartão: no Início ele é estreito mesmo em tela larga.
const WIDE_CARD_WIDTH = 460;

export const TaskCard: React.FC<TaskCardPropsWithPomodoroUpdate> = ({
  task,
  blocos: blocosProp,
  onToggle,
  onEdit,
  onDelete,
  onFocus,
  onStartPomodoro,
  onMoved,
  onPomodoroUpdate,
  expandable = true,
}) => {
  const { t, language } = useLanguage();
  const [isExpanded, setIsExpanded] = React.useState(false);
  const [showPomodoroEditor, setShowPomodoroEditor] = React.useState(false);
  const [showMoveMenu, setShowMoveMenu] = React.useState(false);
  const [estimateFailed, setEstimateFailed] = React.useState(false);
  const menuTriggerRef = React.useRef<HTMLButtonElement>(null);
  const cardRef = React.useRef<HTMLDivElement>(null);
  const menuRef = React.useRef<HTMLDivElement>(null);
  const increaseRef = React.useRef<HTMLButtonElement>(null);
  const [isWide, setIsWide] = React.useState(false);

  React.useLayoutEffect(() => {
    const card = cardRef.current;
    if (!card) return;
    const measure = () => setIsWide(card.offsetWidth >= WIDE_CARD_WIDTH);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(card);
    return () => observer.disconnect();
  }, []);

  // A exclusão termina depois que o diálogo fecha: se o card sai com o foco, ele vai para o conteúdo.
  React.useLayoutEffect(() => {
    const card = cardRef.current;
    return () => {
      if (card?.contains(document.activeElement)) {
        document.getElementById("main-content")?.focus({ preventScroll: true });
      }
    };
  }, []);

  // Devolve o foco ao gatilho antes da ação, para o modal saber para onde voltar.
  const runMenuAction = (action: () => void) => {
    setShowMoveMenu(false);
    menuTriggerRef.current?.focus();
    action();
  };

  const { blocos: hookBlocos } = useBlocos();
  const blocos = blocosProp ?? hookBlocos;

  // O menu é fixo para não ser cortado por áreas com rolagem, e acompanha o gatilho a cada quadro.
  React.useLayoutEffect(() => {
    if (!showMoveMenu) return;
    let frame = 0;
    let last = "";
    const place = () => {
      frame = requestAnimationFrame(place);
      const menu = menuRef.current;
      const trigger = menuTriggerRef.current;
      if (!menu || !trigger) return;
      const anchor = trigger.getBoundingClientRect();
      const key = `${anchor.top},${anchor.left},${window.innerWidth},${window.innerHeight}`;
      if (key === last) return;
      const main = document.getElementById("main-content")?.getBoundingClientRect();
      const nav = document.querySelector("[data-bottom-nav]")?.getBoundingClientRect();
      const top = Math.max(main?.top ?? 0, 0);
      const bottom = Math.min(
        main?.bottom ?? window.innerHeight,
        nav?.height ? nav.top : window.innerHeight,
        window.innerHeight
      );
      // Gatilho saiu da tela depois de aberto: fecha em vez de deixar o menu solto.
      if (last && (anchor.bottom <= top || anchor.top >= bottom)) {
        if (menu.contains(document.activeElement)) trigger.focus({ preventScroll: true });
        setShowMoveMenu(false);
        return;
      }
      last = key;
      const scrolled = menu.scrollTop;
      menu.style.maxHeight = "";
      const height = menu.offsetHeight;
      // O menu nunca cobre o gatilho: um segundo toque no mesmo ponto só fecha.
      let y = Math.max(anchor.bottom + 4, top + 8);
      const below = bottom - y;
      const aboveEnd = Math.min(anchor.top - 4, bottom - 8);
      const above = aboveEnd - (top + 8);
      let space = below - 8;
      let beside = false;
      if (height <= below) {
        space = below;
      } else if (height <= above) {
        y = aboveEnd - height;
        space = above;
      } else if (Math.max(below - 8, above) >= MIN_MENU_HEIGHT) {
        if (above > below - 8) {
          space = above;
          y = aboveEnd - Math.min(height, above);
        }
      } else {
        beside = true;
        space = bottom - top - 16;
        y = Math.max(top + 8, Math.min(anchor.top, bottom - 8 - Math.min(height, space)));
      }
      menu.style.maxHeight = `${space}px`;
      menu.style.top = `${y}px`;
      const width = menu.offsetWidth;
      let x = Math.max(8, anchor.right - width);
      if (beside) x = anchor.left - 4 - width >= 8 ? anchor.left - 4 - width : anchor.right + 4;
      menu.style.left = `${x}px`;
      menu.scrollTop = scrolled;
    };
    place();
    return () => cancelAnimationFrame(frame);
  }, [showMoveMenu, blocos.length, isWide]);

  // O número exibido vem da tarefa: se a gravação falhar, continua o valor salvo.
  const saveEstimate = async (value: number | null) => {
    setEstimateFailed(false);
    try {
      await onPomodoroUpdate?.(value);
      if (value === null) setShowPomodoroEditor(false);
    } catch (err) {
      console.error("Erro ao atualizar pomodoros:", err);
      setEstimateFailed(true);
    }
  };

  const isCompleted = task.status === "concluida";
  const isLooseTask = !task.bloco_id || task.contexto === "sem_bloco";

  const handleMoveTask = async (blocoId: string | null) => {
    setShowMoveMenu(false);
    try {
      const updates: Record<string, unknown> = blocoId
        ? { bloco_id: blocoId, contexto: null }
        : { bloco_id: null, contexto: "sem_bloco" };

      const { error: err } = await supabase
        .from("tasks")
        .update(updates)
        .eq("id", task.id)
        .eq("usuario_id", task.usuario_id);

      if (err) throw err;
      invalidateCachePrefix(`tasks:${task.usuario_id}:`);
      onMoved?.();
    } catch (err) {
      console.error("Erro ao mover task:", err);
    }
  };

  return (
    <div
      ref={cardRef}
      className={`p-3.5 md:p-4 bg-surface-container border border-outline-variant/70 rounded-xl md:rounded-lg transition-all hover:bg-surface-container-high ${
        isCompleted ? (showMoveMenu ? "!transition-none" : "opacity-60") : ""
      }`}
    >
      {/* Header */}
      <div className="flex flex-wrap items-start gap-3 md:gap-4">
        {/* Status toggle - Checkbox with >=44x44px touch target */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggle?.();
          }}
          aria-pressed={isCompleted}
          aria-label={
            isCompleted
              ? `${t("common.unmark")}: ${task.titulo}`
              : `${t("common.markComplete")}: ${task.titulo}`
          }
          className="flex-shrink-0 -m-2.5 p-2.5 flex items-center justify-center cursor-pointer"
          title={isCompleted ? t("common.unmark") : t("common.markComplete")}
        >
          <span
            className={`flex items-center justify-center w-5 h-5 md:w-6 md:h-6 border-2 rounded-md md:rounded transition-all ${
              isCompleted
                ? "border-primary bg-primary"
                : "border-outline bg-transparent hover:border-primary"
            }`}
          >
            {isCompleted && (
              <Check size={14} className="text-white stroke-[3]" aria-hidden="true" />
            )}
          </span>
        </button>

        {/* Content */}
        <div className="flex-1 min-w-[8rem]">
          <h3
            className={`text-body-md font-medium mb-1.5 md:mb-2 ${
              isCompleted
                ? "line-through text-on-surface-variant"
                : "text-on-surface"
            }`}
          >
            {task.titulo}
          </h3>

          {task.descricao && (
            <DescricaoTexto
              texto={task.descricao}
              className="text-body-sm text-on-surface-variant mb-3 line-clamp-2"
            />
          )}

          {/* Meta info */}
          <div className="flex flex-wrap gap-2 mb-3">
            {task.foco_atual && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-primary-container text-on-primary-container rounded-full text-label-sm">
                <Target size={14} className="flex-shrink-0" aria-hidden="true" />
                {t("task.currentFocus")}
              </span>
            )}

            {task.tempo_estimado_minutos && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-surface-container-high text-on-surface-variant rounded-full text-label-sm tabular-nums">
                <Clock size={14} className="flex-shrink-0" aria-hidden="true" />
                {task.tempo_estimado_minutos}min
              </span>
            )}

            {task.pomodoros_estimados && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowPomodoroEditor(!showPomodoroEditor);
                }}
                aria-expanded={showPomodoroEditor}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-tertiary-container text-on-tertiary-container rounded-full text-label-sm hover:opacity-90 transition-opacity cursor-pointer tabular-nums"
              >
                🍅 {task.pomodoros_concluidos}/{task.pomodoros_estimados}
              </button>
            )}
          </div>

          {/* Progress */}
          {task.status === "em_andamento" && task.tempo_estimado_minutos && (
            <div className="mb-3">
              <div className="h-1 bg-surface-container-high rounded-full overflow-hidden">
                <div
                  className="h-full bg-primary transition-all"
                  style={{
                    width: `${Math.min(
                      (task.tempo_gasto_minutos / task.tempo_estimado_minutos) * 100,
                      100
                    )}%`,
                  }}
                />
              </div>
              <div className="text-label-sm text-on-surface-variant mt-1 tabular-nums">
                {task.tempo_gasto_minutos} / {task.tempo_estimado_minutos} min
              </div>
            </div>
          )}

          {/* Expand button for checklist */}
          {expandable && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setIsExpanded(!isExpanded);
              }}
              aria-expanded={isExpanded}
              className="flex items-center gap-1.5 text-label-sm text-on-surface-variant hover:text-primary transition-colors mt-2 cursor-pointer"
            >
              {isExpanded ? (
                <>
                  <ChevronUp size={16} aria-hidden="true" />
                  {t("task.ocultarChecklist")}
                </>
              ) : (
                <>
                  <ChevronDown size={16} aria-hidden="true" />
                  {t("task.verChecklist")}
                </>
              )}
            </button>
          )}
        </div>

        {/* Actions - uniform grid alignment */}
        <div className="flex items-center gap-1 flex-shrink-0 ml-auto">
          {task.status !== "concluida" && onStartPomodoro && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onStartPomodoro();
              }}
              title="Iniciar Pomodoro"
              aria-label={`Iniciar Pomodoro: ${task.titulo}`}
              className="w-9 h-9 inline-flex items-center justify-center text-primary hover:bg-primary-container rounded-lg transition-colors cursor-pointer"
            >
              <Play size={17} aria-hidden="true" />
            </button>
          )}

          {isWide && task.status !== "concluida" && onFocus && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onFocus();
              }}
              title={t("common.focusMode")}
              aria-label={`${t("common.focusMode")}: ${task.titulo}`}
              className="inline-flex w-9 h-9 items-center justify-center text-on-surface-variant hover:text-primary hover:bg-surface-container-high rounded-lg transition-colors cursor-pointer"
            >
              <Zap size={17} aria-hidden="true" />
            </button>
          )}

          {isWide && onEdit && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onEdit();
              }}
              title={t("common.edit")}
              aria-label={`${t("common.edit")}: ${task.titulo}`}
              className="inline-flex w-9 h-9 items-center justify-center text-on-surface-variant hover:text-primary hover:bg-surface-container-high rounded-lg transition-colors cursor-pointer"
            >
              <Edit2 size={17} aria-hidden="true" />
            </button>
          )}

          {isWide && onDelete && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onDelete();
              }}
              title={t("common.delete")}
              aria-label={`${t("common.delete")}: ${task.titulo}`}
              className="inline-flex w-9 h-9 items-center justify-center text-on-surface-variant hover:text-error hover:bg-surface-container-high rounded-lg transition-colors cursor-pointer"
            >
              <Trash2 size={17} aria-hidden="true" />
            </button>
          )}

          {/* Menu contextual */}
          <div className="relative">
            <button
              ref={menuTriggerRef}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setShowMoveMenu(!showMoveMenu);
              }}
              title={language === "en" ? "More actions" : "Mais ações"}
              aria-label={`${language === "en" ? "More actions" : "Mais ações"}: ${task.titulo}`}
              aria-expanded={showMoveMenu}
              className="w-9 h-9 inline-flex items-center justify-center text-on-surface-variant hover:text-primary hover:bg-surface-container-high rounded-lg transition-colors cursor-pointer"
            >
              <MoreVertical size={17} aria-hidden="true" />
            </button>
            {showMoveMenu && (
              <>
                <div
                  className="fixed inset-0 z-50"
                  onClick={(e) => {
                    e.stopPropagation();
                    setShowMoveMenu(false);
                  }}
                />
                <div
                  ref={menuRef}
                  className="fixed w-56 overflow-y-auto bg-surface rounded-xl shadow-lg border border-outline-variant z-50 py-1"
                  onClick={(e) => e.stopPropagation()}
                >
                  {/* Ações rápidas quando o cartão não tem os ícones */}
                  {!isWide && (
                    <div className="border-b border-outline-variant/60 pb-1 mb-1">
                      {task.status !== "concluida" && onFocus && (
                        <button
                          type="button"
                          onClick={() => runMenuAction(onFocus)}
                          className="w-full text-left px-4 py-2.5 text-body-sm text-on-surface hover:bg-surface-container-high flex items-center gap-2.5"
                        >
                          <Zap size={15} aria-hidden="true" />
                          {t("common.focusMode")}
                        </button>
                      )}
                      {onEdit && (
                        <button
                          type="button"
                          onClick={() => runMenuAction(onEdit)}
                          className="w-full text-left px-4 py-2.5 text-body-sm text-on-surface hover:bg-surface-container-high flex items-center gap-2.5"
                        >
                          <Edit2 size={15} aria-hidden="true" />
                          {t("common.edit")}
                        </button>
                      )}
                      {onDelete && (
                        <button
                          type="button"
                          onClick={() => runMenuAction(onDelete)}
                          className="w-full text-left px-4 py-2.5 text-body-sm text-error hover:bg-error-container/40 flex items-center gap-2.5"
                        >
                          <Trash2 size={15} aria-hidden="true" />
                          {t("common.delete")}
                        </button>
                      )}
                    </div>
                  )}

                  <div className="px-3 py-1.5 text-[11px] font-semibold text-on-surface-variant uppercase tracking-wider border-b border-outline-variant/60">
                    {language === "en" ? "Move to..." : "Mover para..."}
                  </div>
                  <div className="max-h-48 overflow-y-auto">
                    {!isLooseTask && (
                      <button
                        type="button"
                        onClick={() => handleMoveTask(null)}
                        className="w-full text-left px-4 py-2 text-body-sm text-on-surface hover:bg-surface-container-high transition-colors truncate"
                      >
                        {t("task.noBlock")}
                      </button>
                    )}
                    {blocos
                      .filter((b) => b.id !== task.bloco_id)
                      .map((b) => (
                        <button
                          key={b.id}
                          type="button"
                          onClick={() => handleMoveTask(b.id)}
                          className="w-full text-left px-4 py-2 text-body-sm text-on-surface hover:bg-surface-container-high transition-colors truncate"
                          title={b.nome}
                        >
                          {b.nome}
                        </button>
                      ))}
                    {blocos.filter((b) => b.id !== task.bloco_id).length === 0 && isLooseTask && (
                      <div className="px-4 py-3 text-body-sm text-on-surface-variant italic text-center">
                        {language === "en" ? "No other blocks" : "Nenhum outro bloco"}
                      </div>
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Pomodoro Editor (expandable) */}
      {showPomodoroEditor && (
        <div
          className="mt-4 pt-4 border-t border-outline-variant flex items-center gap-4 bg-surface p-3 rounded-lg"
          onClick={(e) => e.stopPropagation()}
        >
          <span className="text-label-sm text-on-surface-variant">
            {t("task.pomodoroEstimated") || "Pomodoros estimados:"}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label={language === "en" ? "Decrease pomodoros" : "Diminuir pomodoros"}
              onClick={() => {
                void saveEstimate(Math.max(0, (task.pomodoros_estimados || 0) - 1) || null);
              }}
              className="w-8 h-8 inline-flex items-center justify-center hover:bg-surface-container-high rounded border border-outline-variant transition-colors"
            >
              <Minus size={16} className="text-on-surface" aria-hidden="true" />
            </button>
            <span className="px-3 py-1 bg-surface-container-low rounded border border-outline-variant text-body-sm font-medium min-w-12 text-center tabular-nums">
              {task.pomodoros_estimados || 0}
            </span>
            <button
              ref={increaseRef}
              type="button"
              aria-label={language === "en" ? "Increase pomodoros" : "Aumentar pomodoros"}
              onClick={() => {
                void saveEstimate((task.pomodoros_estimados || 0) + 1);
              }}
              className="w-8 h-8 inline-flex items-center justify-center hover:bg-surface-container-high rounded border border-outline-variant transition-colors"
            >
              <Plus size={16} className="text-on-surface" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {estimateFailed && (
        <div
          role="alert"
          className="mt-3 flex items-center gap-2 rounded-lg border border-error bg-error-container pl-3 pr-1 py-1 text-body-sm text-on-error-container"
          onClick={(e) => e.stopPropagation()}
        >
          <span className="flex-1">
            {language === "en"
              ? "Couldn't save the estimate. Try again."
              : "Não foi possível salvar a estimativa. Tente de novo."}
          </span>
          <button
            type="button"
            onClick={() => {
              setEstimateFailed(false);
              // O botão some junto com o aviso: o foco fica no mesmo cartão.
              (increaseRef.current ?? menuTriggerRef.current)?.focus();
            }}
            aria-label={language === "en" ? "Dismiss warning" : "Fechar aviso"}
            className="w-9 h-9 flex-shrink-0 inline-flex items-center justify-center rounded-lg hover:bg-black/10"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Checklist (expandable) */}
      {expandable && isExpanded && (
        <div className="mt-4 pt-4 border-t border-outline-variant">
          <ChecklistItems taskId={task.id} showAddForm={!isCompleted} />
        </div>
      )}
    </div>
  );
};
