import React, { useState } from "react";
import { usePensamentos } from "../hooks/usePensamentos";
import { useBlocos } from "../hooks/useBlocos";
import { useTasks } from "../hooks/useTasks";
import { Trash2, Plus, Archive } from "lucide-react";
import { Modal, ConfirmModal, SkeletonLoader, DescricaoTexto, ErrorState } from "../components";
import { useLanguage } from "../contexts/LanguageContext";

export const TriagemPage: React.FC = () => {
  const { t, language } = useLanguage();
  const { pensamentos, loading, error, triagePensamento, deletePensamento, refetch } =
    usePensamentos();
  const { blocos } = useBlocos();
  const { createTask } = useTasks();
  const [selectedBlocoId, setSelectedBlocoId] = useState<string>("");
  const [pensamentoToDelete, setPensamentoToDelete] = useState<string | null>(null);
  const [isCreatingTask, setIsCreatingTask] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const handleCreateTaskFromPensamento = async (pensamentoId: string) => {
    setIsSubmitting(true);
    setActionError(null);
    try {
      const pensamento = pensamentos.find((p) => p.id === pensamentoId);
      if (!pensamento) return;

      await createTask({
        bloco_id: selectedBlocoId || null,
        contexto: selectedBlocoId ? undefined : "sem_bloco",
        titulo: pensamento.titulo,
        descricao: pensamento.detalhes || "",
        status: "pendente",
        is_programming: false,
        tempo_gasto_minutos: 0,
        foco_atual: false,
      } as Parameters<typeof createTask>[0]);

      await triagePensamento(pensamentoId, { triado: true });
      setIsCreatingTask(null);
      setSelectedBlocoId("");
    } catch (err) {
      console.error("Erro ao criar task:", err);
      setActionError(
        language === "en"
          ? "Could not convert this thought right now. Try again."
          : "Não foi possível criar a tarefa agora. Tente novamente."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleArchive = async (id: string) => {
    try {
      await triagePensamento(id, { triado: true });
    } catch (err) {
      console.error("Erro ao arquivar pensamento:", err);
    }
  };

  const handleDelete = (id: string) => {
    setPensamentoToDelete(id);
  };

  const formatDate = (dateString: string | undefined) => {
    if (!dateString) return "";
    const date = new Date(dateString);
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);

    if (date.toDateString() === today.toDateString()) {
      return date.toLocaleTimeString(language === "en" ? "en-US" : "pt-BR", {
        hour: "2-digit",
        minute: "2-digit",
      });
    } else if (date.toDateString() === yesterday.toDateString()) {
      return language === "en" ? "Yesterday" : "Ontem";
    } else {
      return date.toLocaleDateString(language === "en" ? "en-US" : "pt-BR");
    }
  };

  return (
    <div className="space-y-6 md:space-y-8 pb-16">
      {/* Header */}
      <div className="md:pr-14">
        <h1 className="text-headline-lg-mobile md:text-headline-lg text-on-surface font-sans font-bold">
          {t("inbox.title")}
        </h1>
      </div>

      {/* Loading */}
      {loading && pensamentos.length === 0 && (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <SkeletonLoader key={i} variant="task" />
          ))}
        </div>
      )}

      {/* Error */}
      {error && <ErrorState error={error} onRetry={refetch} />}

      <div>
        {/* Empty State */}
        {!loading && pensamentos.length === 0 ? (
          <div className="text-center py-12">
            <p className="text-headline-sm text-on-surface mb-2 font-sans font-bold">
              {t("inbox.noThoughts")}
            </p>
            <p className="text-body-md text-on-surface-variant">
              {t("inbox.thoughtsDesc")}
            </p>
          </div>
        ) : (
          <div className="columns-1 md:columns-2 gap-4">
            {[...pensamentos]
              .sort(
                (a, b) =>
                  new Date(b.criado_em).getTime() - new Date(a.criado_em).getTime()
              )
              .map((pensamento) => (
                <div
                  key={pensamento.id}
                  className="bg-surface-container rounded-xl p-4 space-y-3 border-l-4 border-l-primary border-t border-r border-b border-outline-variant shadow-sm break-inside-avoid mb-4"
                >
                  {/* Header com título e data */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <h3 className="text-body-md font-medium text-on-surface">
                        {pensamento.titulo}
                      </h3>
                      <p className="text-label-xs text-on-surface-variant mt-1">
                        {formatDate(pensamento.criado_em)}
                      </p>
                    </div>
                  </div>

                  {/* Detalhes se houver */}
                  {pensamento.detalhes && (
                    <DescricaoTexto
                      texto={pensamento.detalhes}
                      className="text-body-sm text-on-surface-variant bg-surface p-3 rounded-lg"
                    />
                  )}

                  {/* Ações alinhadas */}
                  <div className="flex items-center gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedBlocoId("");
                        setActionError(null);
                        setIsCreatingTask(pensamento.id);
                      }}
                      className="flex-1 min-h-[42px] px-3 py-2 flex items-center justify-center gap-2 bg-primary text-on-primary rounded-lg text-label-sm font-medium hover:opacity-90 transition-opacity cursor-pointer"
                    >
                      <Plus size={16} aria-hidden="true" />
                      {t("inbox.triageAsTask")}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleArchive(pensamento.id)}
                      className="min-w-[42px] min-h-[42px] inline-flex items-center justify-center border border-outline-variant bg-surface text-on-surface-variant hover:text-primary hover:bg-surface-container-high rounded-lg transition-colors cursor-pointer"
                      aria-label={language === "en" ? "Archive thought" : "Arquivar pensamento"}
                      title={language === "en" ? "Archive" : "Arquivar"}
                    >
                      <Archive size={18} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(pensamento.id)}
                      className="min-w-[42px] min-h-[42px] inline-flex items-center justify-center border border-outline-variant bg-surface text-on-surface-variant hover:text-error hover:bg-surface-container-high rounded-lg transition-colors cursor-pointer"
                      aria-label={t("inbox.discard")}
                      title={t("inbox.discard")}
                    >
                      <Trash2 size={18} aria-hidden="true" />
                    </button>
                  </div>

                  {/* Modal para escolher bloco (opcional) */}
                  {isCreatingTask === pensamento.id && (
                    <Modal
                      isOpen={isCreatingTask === pensamento.id}
                      onClose={() => setIsCreatingTask(null)}
                      title={t("inbox.triageAsTask")}
                    >
                      <div className="space-y-4">
                        <p className="text-body-sm text-on-surface-variant">
                          {t("inbox.selectBlock")}
                        </p>

                        <div className="space-y-2 max-h-60 overflow-y-auto">
                          <button
                            type="button"
                            onClick={() => setSelectedBlocoId("")}
                            className={`w-full p-3 text-left rounded-lg border-2 transition-colors ${
                              selectedBlocoId === ""
                                ? "border-primary bg-primary-container text-on-primary-container"
                                : "border-outline-variant bg-surface text-on-surface hover:bg-surface-container"
                            }`}
                          >
                            <p className="font-medium">{t("task.noBlock")}</p>
                            <p className="text-label-xs mt-1 opacity-80">
                              {language === "en"
                                ? "Appears directly in Today without linking to a block"
                                : "Fica disponível em Hoje sem vincular a um bloco"}
                            </p>
                          </button>

                          {blocos.map((bloco) => (
                            <button
                              key={bloco.id}
                              type="button"
                              onClick={() => setSelectedBlocoId(bloco.id)}
                              className={`w-full p-3 text-left rounded-lg border-2 transition-colors ${
                                selectedBlocoId === bloco.id
                                  ? "border-primary bg-primary-container text-on-primary-container"
                                  : "border-outline-variant bg-surface text-on-surface hover:bg-surface-container"
                              }`}
                            >
                              <p className="font-medium">{bloco.nome}</p>
                              {bloco.descricao && (
                                <p className="text-label-xs mt-1 opacity-80">
                                  {bloco.descricao}
                                </p>
                              )}
                            </button>
                          ))}
                        </div>

                        {actionError && (
                          <p role="alert" className="text-xs text-error">
                            {actionError}
                          </p>
                        )}

                        <div className="flex gap-3 pt-4">
                          <button
                            type="button"
                            onClick={() => setIsCreatingTask(null)}
                            className="flex-1 min-h-[42px] px-4 py-2 bg-surface-container text-on-surface rounded-lg hover:bg-surface-container-high transition-colors"
                          >
                            {t("inbox.cancel")}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleCreateTaskFromPensamento(pensamento.id)}
                            disabled={isSubmitting}
                            className="flex-1 min-h-[42px] px-4 py-2 bg-primary text-on-primary rounded-lg hover:opacity-90 transition-opacity disabled:opacity-50"
                          >
                            {isSubmitting ? t("inbox.creating") : t("inbox.create")}
                          </button>
                        </div>
                      </div>
                    </Modal>
                  )}
                </div>
              ))}
          </div>
        )}
      </div>

      <ConfirmModal
        isOpen={!!pensamentoToDelete}
        onClose={() => setPensamentoToDelete(null)}
        onConfirm={async () => {
          if (pensamentoToDelete) {
            try {
              await deletePensamento(pensamentoToDelete);
            } catch (err) {
              console.error("Erro ao remover pensamento:", err);
            }
          }
          setPensamentoToDelete(null);
        }}
        title={language === "en" ? "Delete Thought" : "Remover Pensamento"}
        message={
          language === "en"
            ? "Are you sure you want to delete this permanently?"
            : "Deseja remover permanentemente este pensamento?"
        }
        isDanger
      />
    </div>
  );
};
