import React, { useState } from "react";
import { useFutureIdeas } from "../hooks/useFutureIdeas";
import { IdeiaCard, ConfirmModal, SkeletonLoader, GridContainer, ErrorState } from "../components";
import { IdeiaModal } from "../components/IdeiaModal";
import { Modal } from "../components/Modal";
import { useProjetos } from "../hooks/useProjetos";
import { getErrorMessage } from "../utils/errors";
import type { IdeiaFutura } from "../types/database";
import { useLanguage } from "../contexts/LanguageContext";

export const IdeiasPage: React.FC = () => {
  const { t } = useLanguage();
  const { ideias, loading, error, createIdeia, updateIdeia, deleteIdeia, refetch } =
    useFutureIdeas();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedIdeia, setSelectedIdeia] = useState<IdeiaFutura | undefined>();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [ideiaToDelete, setIdeiaToDelete] = useState<string | null>(null);

  const { projetos, loading: carregandoProjetos, error: erroProjetos, adicionarNaFila } = useProjetos();
  const [ideiaParaFila, setIdeiaParaFila] = useState<IdeiaFutura | null>(null);
  const [adicionando, setAdicionando] = useState(false);
  const [avisoFila, setAvisoFila] = useState<string | null>(null);

  const emProjetos = new Set(
    projetos.filter((p) => !["publicado", "encerrado"].includes(p.estado)).map((p) => p.ideia_id)
  );

  const confirmarFila = async (fixa: boolean) => {
    if (!ideiaParaFila) return;
    setAdicionando(true);
    try {
      await adicionarNaFila(ideiaParaFila, fixa);
      setAvisoFila(`"${ideiaParaFila.titulo}" entrou no fim da fila.`);
    } catch (err) {
      setAvisoFila(getErrorMessage(err) ?? "Não deu certo. Tente de novo.");
    } finally {
      setAdicionando(false);
      setIdeiaParaFila(null);
    }
  };

  const handleOpenModal = (ideia?: IdeiaFutura) => {
    setSelectedIdeia(ideia);
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setSelectedIdeia(undefined);
  };

  const handleSubmit = async (
    data: Omit<IdeiaFutura, "id" | "usuario_id" | "criado_em">
  ) => {
    setIsSubmitting(true);
    try {
      if (selectedIdeia) {
        await updateIdeia(selectedIdeia.id, data);
      } else {
        await createIdeia(data);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = (id: string) => {
    setIdeiaToDelete(id);
  };

  if (loading) {
    return (
      <div className="space-y-8 pb-16">
        <div className="space-y-2">
          <div className="h-8 bg-surface-variant rounded w-48 animate-pulse" />
          <div className="h-5 bg-surface-variant rounded w-96 animate-pulse" />
        </div>
        <div className="h-10 bg-surface-variant rounded w-32 animate-pulse" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <SkeletonLoader key={i} variant="card" className="h-64" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 md:space-y-8 pb-16">
      {/* Header */}
      <div className="md:pr-14">
        <h1 className="text-headline-lg-mobile md:text-headline-lg text-on-surface mb-1 md:mb-2 font-sans font-bold">
          {t("ideas.title")}
        </h1>
        <p className="text-body-sm md:text-body-md text-on-surface-variant">
          {t("ideas.subtitle")}
        </p>
      </div>

      {/* Error */}
      {error && <ErrorState error={error} onRetry={refetch} />}

      <p role="status" className={avisoFila ? "text-body-sm text-on-surface" : "sr-only"}>
        {avisoFila}
      </p>

      <GridContainer className="space-y-6">
        {/* Create Button */}
        <button
          onClick={() => handleOpenModal()}
          className="px-6 py-3 bg-tertiary text-on-tertiary rounded-lg text-label-lg font-medium hover:bg-tertiary-container transition-colors"
        >
          + {t("ideas.newIdea")}
        </button>

        {/* Grid de Ideias */}
        {ideias.length === 0 ? (
          <div className="text-center py-12">
            <p className="text-headline-sm text-on-surface mb-4 font-sans font-bold">
              {t("ideas.noIdeas")}
            </p>
            <p className="text-body-md text-on-surface-variant">
              {t("ideas.noIdeasDesc")}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {ideias.map((ideia) => (
              <IdeiaCard
                key={ideia.id}
                ideia={ideia}
                onEdit={() => handleOpenModal(ideia)}
                onDelete={() => handleDelete(ideia.id)}
                onQueue={
                  carregandoProjetos || erroProjetos || emProjetos.has(ideia.id)
                    ? undefined
                    : () => setIdeiaParaFila(ideia)
                }
              />
            ))}
          </div>
        )}
      </GridContainer>

      {/* Modal */}
      <IdeiaModal
        isOpen={isModalOpen}
        ideia={selectedIdeia}
        onClose={handleCloseModal}
        onSubmit={handleSubmit}
        loading={isSubmitting}
      />

      <Modal
        isOpen={!!ideiaParaFila}
        onClose={() => setIdeiaParaFila(null)}
        title="Esta ideia pode esperar?"
      >
        <div className="space-y-4">
          <p className="text-body-md text-on-surface-variant">
            Ela entra no fim da fila. Se puder esperar, você poderá deixar outra passar na frente quando
            chegar a vez dela.
          </p>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              disabled={adicionando}
              onClick={() => void confirmarFila(false)}
              className="min-h-[42px] px-5 rounded-lg bg-primary text-on-primary text-label-lg font-medium enabled:hover:opacity-90 enabled:cursor-pointer disabled:opacity-50"
            >
              Pode esperar
            </button>
            <button
              type="button"
              disabled={adicionando}
              onClick={() => void confirmarFila(true)}
              className="min-h-[42px] px-5 rounded-lg border border-outline text-on-surface text-label-lg font-medium enabled:hover:bg-surface-container-high enabled:cursor-pointer disabled:opacity-50"
            >
              Não pode esperar
            </button>
          </div>
        </div>
      </Modal>

      <ConfirmModal
        isOpen={!!ideiaToDelete}
        onClose={() => setIdeiaToDelete(null)}
        onConfirm={async () => {
          if (ideiaToDelete) {
            try {
              await deleteIdeia(ideiaToDelete);
            } catch (err) {
              console.error("Erro ao remover ideia:", err);
            }
          }
        }}
        title={t("ideas.deleteConfirm")}
        message={t("ideas.deleteConfirm")}
      />
    </div>
  );
};

