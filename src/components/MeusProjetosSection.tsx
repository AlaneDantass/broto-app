import React, { useState } from "react";
import { Hammer } from "lucide-react";
import { SettingsSection } from "./SettingsSection";
import { ConfirmModal } from "./ConfirmModal";
import { QuemDefineEtapas } from "./QuemDefineEtapas";
import { useProjetos } from "../hooks/useProjetos";
import type { Projeto } from "../types/database";
import { motivoBloqueio, projetoEm } from "../utils/filaProjetos";
import { getErrorMessage } from "../utils/errors";

const ETAPAS = { planejamento: "Em planejamento", execucao: "Em execução", hibernando: "Hibernando", arquivado: "Arquivado" };

/** Arquivar e encerrar ficam aqui, longe do guia, para não virarem saída fácil. */
export const MeusProjetosSection: React.FC = () => {
  const { projetos, loading, error, mudarEstado } = useProjetos();
  const [encerrar, setEncerrar] = useState<Projeto | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  const mover = async (projeto: Projeto, destino: "arquivado" | "encerrado") => {
    setOcupado(true);
    setAviso(null);
    try {
      await mudarEstado(projeto, destino);
      setAviso(destino === "arquivado" ? "Projeto arquivado." : "Projeto encerrado.");
    } catch (err) {
      setAviso(getErrorMessage(err) ?? "Não deu certo. Tente de novo.");
    } finally {
      setOcupado(false);
    }
  };

  const estados = Object.keys(ETAPAS) as (keyof typeof ETAPAS)[];
  const abertos = estados.flatMap((estado) => {
    const projeto = projetoEm(projetos, estado);
    return projeto ? [{ estado, projeto }] : [];
  });

  return (
    <SettingsSection
      title={<span className="flex items-center gap-2"><Hammer size={20} aria-hidden="true" /> Meus Projetos</span>}
      description="Escolha quem define as etapas. Pause ou encerre um projeto em andamento."
    >
      <QuemDefineEtapas />
      {loading ? (
        <p className="text-body-sm text-on-surface-variant">Carregando…</p>
      ) : error && projetos.length === 0 ? (
        <p role="alert" className="text-body-sm text-error">Não consegui carregar seus projetos. Atualize a página.</p>
      ) : abertos.length === 0 ? (
        <p className="text-body-sm text-on-surface-variant">Nenhum projeto em andamento.</p>
      ) : (
        <ul className="space-y-3">
          {abertos.map(({ estado, projeto }) => {
            const motivo = estado === "execucao" ? motivoBloqueio(projetos, projeto, "arquivado") : null;
            return (
              <li key={projeto.id} className="flex flex-wrap items-center gap-3">
                <div className="flex-1 min-w-[12rem]">
                  <p className="text-body-md text-on-surface break-words">{projeto.titulo}</p>
                  <p className="text-body-sm text-on-surface-variant">{ETAPAS[estado]}{motivo && `. ${motivo}`}</p>
                </div>
                {estado === "execucao" && (
                  <button type="button" disabled={ocupado || Boolean(motivo)} onClick={() => void mover(projeto, "arquivado")}
                    className="min-h-[40px] px-4 rounded-lg border border-outline text-on-surface text-label-sm font-medium enabled:hover:bg-surface-container-high enabled:cursor-pointer disabled:opacity-50">
                    Arquivar projeto atual
                  </button>
                )}
                <button type="button" disabled={ocupado} onClick={() => setEncerrar(projeto)}
                  aria-label={`Encerrar ${projeto.titulo}`}
                  className="min-h-[40px] px-4 rounded-lg text-error text-label-sm font-medium enabled:hover:bg-error-container enabled:cursor-pointer disabled:opacity-50">
                  Encerrar
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <p aria-live="polite" className="text-body-sm text-on-surface">{aviso}</p>
      <ConfirmModal
        isOpen={Boolean(encerrar)}
        onClose={() => setEncerrar(null)}
        onConfirm={() => {
          if (encerrar) void mover(encerrar, "encerrado");
        }}
        title="Encerrar sem publicar?"
        message="A vaga fica livre e este projeto não pode ser retomado. A ideia continua guardada em Ideias."
        confirmLabel="Encerrar projeto"
      />
    </SettingsSection>
  );
};
