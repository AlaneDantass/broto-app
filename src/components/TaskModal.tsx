import React, { useEffect, useState } from "react";
import { Plus, Minus } from "lucide-react";
import type { Task } from "../types/database";
import { Modal } from "./Modal";
import { CustomSelect } from "./CustomSelect";
import { useLanguage } from "../contexts/LanguageContext";
import { TextareaComImagens } from "./TextareaComImagens";
import { extractImagesFromText, buildTextWithImages } from "../utils/imagePaste";
import { useBlocos } from "../hooks/useBlocos";
import { ChecklistItems } from "./ChecklistItems";

interface TaskModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (task: Omit<Task, "id" | "usuario_id" | "criado_em" | "atualizado_em">) => Promise<void>;
  initialTask?: Partial<Task>;
  blocoId?: string | null;
  loading?: boolean;
  /** Modo "tarefa já feita": salva como concluída e oculta campos de planejamento. */
  completedMode?: boolean;
}

export const TaskModal: React.FC<TaskModalProps> = ({
  isOpen,
  onClose,
  onSubmit,
  initialTask,
  blocoId,
  loading = false,
  completedMode = false,
}) => {
  const { t, language } = useLanguage();
  const { blocos } = useBlocos();
  const [titulo, setTitulo] = useState("");
  const [descricao, setDescricao] = useState("");
  const [descricaoImagens, setDescricaoImagens] = useState<string[]>([]);
  const [selectedBlocoId, setSelectedBlocoId] = useState<string>("");
  const [tempoEstimado, setTempoEstimado] = useState("");
  const [prioridade, setPrioridade] = useState<"urgente" | "bloqueadora" | "importante" | null>(null);
  const [pomodorosEstimados, setPomodorosEstimados] = useState<number | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!isOpen) return;

    if (initialTask) {
      setTitulo(initialTask.titulo || "");
      const { cleanText, images } = extractImagesFromText(initialTask.descricao);
      setDescricao(cleanText);
      setDescricaoImagens(images);
      const isLoose =
        initialTask.contexto === "sem_bloco" ||
        !initialTask.bloco_id ||
        initialTask.bloco_id === "temp-id" ||
        initialTask.bloco_id === "__sem_bloco__";
      setSelectedBlocoId(isLoose ? "" : initialTask.bloco_id || "");
      setTempoEstimado(initialTask.tempo_estimado_minutos?.toString() || "");
      setPrioridade(initialTask.prioridade || null);
      setPomodorosEstimados(initialTask.pomodoros_estimados || null);
      setError("");
    } else {
      resetForm();
      const defaultBloco =
        blocoId && blocoId !== "temp-id" && blocoId !== "__sem_bloco__"
          ? blocoId
          : "";
      setSelectedBlocoId(defaultBloco);
    }
  }, [initialTask, blocoId, isOpen]);

  const resetForm = () => {
    setTitulo("");
    setDescricao("");
    setDescricaoImagens([]);
    setSelectedBlocoId("");
    setTempoEstimado("");
    setPrioridade(null);
    setPomodorosEstimados(null);
    setError("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (!titulo.trim()) {
      setError(t("task.titleRequired"));
      return;
    }

    try {
      const resolvedBlocoId = selectedBlocoId || null;
      await onSubmit({
        bloco_id: resolvedBlocoId,
        contexto: resolvedBlocoId ? undefined : "sem_bloco",
        titulo: titulo.trim(),
        descricao: buildTextWithImages(descricao, descricaoImagens),
        is_programming: false,
        tempo_estimado_minutos: tempoEstimado ? parseInt(tempoEstimado) : undefined,
        prioridade: prioridade,
        pomodoros_estimados: pomodorosEstimados,
        status: completedMode ? "concluida" : initialTask?.status || "pendente",
        tempo_gasto_minutos: initialTask?.tempo_gasto_minutos || 0,
        foco_atual: initialTask?.foco_atual || false,
        ordem: initialTask?.ordem || 0,
        pomodoros_concluidos: initialTask?.pomodoros_concluidos || 0,
      } as Omit<Task, "id" | "usuario_id" | "criado_em" | "atualizado_em">);
      resetForm();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("error.savingTask"));
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose}>
      <div className="w-full max-w-md">
        <h2 className="text-headline-md font-sans font-bold text-on-surface mb-6">
          {initialTask?.id ? t("task.edit") : completedMode ? t("task.registerDone") : t("task.create")}
        </h2>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Titulo */}
          <div>
            <label htmlFor="task-titulo" className="block text-label-md text-on-surface-variant mb-2">
              {t("task.title")}
            </label>
            <input
              id="task-titulo"
              type="text"
              value={titulo}
              onChange={(e) => setTitulo(e.target.value)}
              required
              className="w-full min-h-[42px] px-4 py-2 bg-surface-container-low border border-outline-variant rounded-lg text-on-surface placeholder-on-surface-variant focus:border-primary transition-colors"
              placeholder={language === "en" ? "E.g. Write chapter 3" : "Ex: Escrever capítulo 3"}
            />
          </div>

          {/* Bloco (Opcional — Feature 12) */}
          <div>
            <label htmlFor="task-bloco" className="block text-label-md text-on-surface-variant mb-2">
              {t("task.block")}
            </label>
            <CustomSelect
              id="task-bloco"
              value={selectedBlocoId}
              onChange={(val) => setSelectedBlocoId(val)}
              placeholder={t("task.noBlock")}
              options={[
                { value: "", label: t("task.noBlock") },
                ...blocos.map((b) => ({
                  value: b.id,
                  label: b.nome,
                })),
              ]}
            />
          </div>

          {/* Descrição */}
          <div>
            <label htmlFor="task-descricao" className="block text-label-md text-on-surface-variant mb-2">
              {t("task.description")}
            </label>
            <TextareaComImagens
              id="task-descricao"
              value={descricao}
              onChange={setDescricao}
              images={descricaoImagens}
              onImagesChange={setDescricaoImagens}
              className="w-full px-4 py-2 bg-surface-container-low border border-outline-variant rounded-lg text-on-surface placeholder-on-surface-variant focus:border-primary transition-colors resize-y min-h-[80px]"
              placeholder={language === "en" ? "Optional details..." : "Detalhes opcionais..."}
            />
          </div>

          {/* Tempo estimado */}
          {!completedMode && (
            <div>
              <label htmlFor="task-tempo-estimado" className="block text-label-md text-on-surface-variant mb-2">
                {t("task.estimatedTime")}
              </label>
              <input
                id="task-tempo-estimado"
                type="number"
                value={tempoEstimado}
                onChange={(e) => setTempoEstimado(e.target.value)}
                className="w-full min-h-[42px] px-4 py-2 bg-surface-container-low border border-outline-variant rounded-lg text-on-surface placeholder-on-surface-variant focus:border-primary transition-colors"
                placeholder="30"
                min="1"
              />
            </div>
          )}

          {/* Prioridade */}
          {!completedMode && (
            <div>
              <label htmlFor="task-prioridade" className="block text-label-md text-on-surface-variant mb-2">
                {language === "en" ? "Priority" : "Prioridade"}
              </label>
              <CustomSelect
                id="task-prioridade"
                value={prioridade || ""}
                onChange={(val) =>
                  setPrioridade(val ? (val as "urgente" | "bloqueadora" | "importante") : null)
                }
                placeholder={language === "en" ? "No priority" : "Sem prioridade"}
                options={[
                  { value: "", label: language === "en" ? "No priority" : "Sem prioridade" },
                  { value: "urgente", label: language === "en" ? "Urgent" : "Urgente" },
                  { value: "bloqueadora", label: language === "en" ? "Blocking" : "Bloqueadora" },
                  { value: "importante", label: language === "en" ? "Important" : "Importante" },
                ]}
              />
            </div>
          )}

          {/* Pomodoros estimados */}
          {!completedMode && (
            <div>
              <label className="block text-label-md text-on-surface-variant mb-2">
                🍅 {language === "en" ? "Estimated Pomodoros" : "Pomodoros Estimados"}
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-label={language === "en" ? "Decrease pomodoros" : "Diminuir pomodoros"}
                  onClick={() =>
                    setPomodorosEstimados(
                      pomodorosEstimados ? Math.max(0, pomodorosEstimados - 1) : null
                    )
                  }
                  className="min-w-[40px] min-h-[40px] flex items-center justify-center hover:bg-surface-container-high rounded-lg border border-outline-variant transition-colors"
                >
                  <Minus size={18} aria-hidden="true" className="text-on-surface-variant" />
                </button>
                <span className="px-3 py-2 min-h-[40px] flex items-center justify-center bg-surface-container-low rounded-lg border border-outline-variant text-on-surface text-center min-w-12 tabular-nums">
                  {pomodorosEstimados || "—"}
                </span>
                <button
                  type="button"
                  aria-label={language === "en" ? "Increase pomodoros" : "Aumentar pomodoros"}
                  onClick={() => setPomodorosEstimados((pomodorosEstimados || 0) + 1)}
                  className="min-w-[40px] min-h-[40px] flex items-center justify-center hover:bg-surface-container-high rounded-lg border border-outline-variant transition-colors"
                >
                  <Plus size={18} aria-hidden="true" className="text-on-surface-variant" />
                </button>
                <span className="text-label-sm text-on-surface-variant ml-2">
                  {language === "en" ? "sessions" : "sessões"}
                </span>
              </div>
            </div>
          )}

          {/* Error */}
          {error && (
            <div role="alert" className="p-3 bg-error-container border border-error rounded-lg">
              <p className="text-body-sm text-on-error-container">{error}</p>
            </div>
          )}

          {/* Buttons */}
          <div className="flex gap-3 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 min-h-[42px] px-4 py-2 bg-surface-container text-on-surface rounded-lg hover:bg-surface-container-high transition-colors font-medium"
            >
              {t("inbox.cancel")}
            </button>
            <button
              type="submit"
              disabled={loading}
              className="flex-1 min-h-[42px] px-4 py-2 bg-primary text-on-primary rounded-lg hover:bg-primary-container hover:text-on-primary-container transition-colors font-medium disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? t("task.saving") : t("task.save")}
            </button>
          </div>
        </form>

        {/* Subtarefas (Feature 11) editáveis dentro do modal ao editar */}
        {initialTask?.id && !completedMode && (
          <div className="mt-6 pt-5 border-t border-outline-variant">
            <ChecklistItems taskId={initialTask.id} showAddForm={true} />
          </div>
        )}
      </div>
    </Modal>
  );
};
