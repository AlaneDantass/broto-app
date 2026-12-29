import React, { useEffect, useMemo, useRef } from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { Card } from "./Card";
import { useProjetos } from "../hooks/useProjetos";
import { useRelatos } from "../hooks/useRelatos";
import { projetoEm } from "../utils/filaProjetos";
import { quadroResumo, type CartaoResumo } from "../utils/quadroResumo";
import type { Projeto } from "../types/database";

const MAX_CARTOES = 3;

/** Resumo do projeto em andamento na página inicial. Sem projeto, não ocupa espaço. */
export const ProjetoAtual: React.FC = () => {
  const { projetos, refetch } = useProjetos();
  // O mesmo projeto que a página Projetos abre primeiro.
  const projeto = projetoEm(projetos, "execucao") ?? projetoEm(projetos, "planejamento");
  return projeto ? <Quadro key={projeto.id} projeto={projeto} onAtualizar={refetch} /> : null;
};

const Quadro: React.FC<{ projeto: Projeto; onAtualizar: () => Promise<void> }> = ({ projeto, onAtualizar }) => {
  const relatos = useRelatos(projeto.id, false);
  // A IA também muda etapas e fase: um aviso novo pede o projeto de novo.
  const atualizarRef = useRef(onAtualizar);
  useEffect(() => {
    atualizarRef.current = onAtualizar;
  });
  useEffect(() => {
    if (relatos.length) void atualizarRef.current();
  }, [relatos]);

  const { agora, fazer, feito, prontas, total, preparando } = useMemo(() => quadroResumo(projeto, relatos), [projeto, relatos]);
  const executando = projeto.estado === "execucao";

  return (
    <section aria-labelledby="projeto-atual">
      <Card className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1 basis-60">
            <h2 id="projeto-atual" className="text-headline-sm font-sans font-bold text-on-surface break-words">
              Projeto atual: {projeto.titulo}
            </h2>
            <p className="text-body-sm text-on-surface-variant">
              {preparando ? "Preparando o projeto" : `${executando ? "Em execução" : "Em planejamento"}. ${prontas} de ${total} etapas prontas`}
            </p>
          </div>
          {/* O guia só abre no computador. */}
          <Link
            to="/projetos"
            className="hidden md:inline-flex items-center gap-2 min-h-[40px] px-4 rounded-lg border border-outline text-on-surface text-label-sm font-medium hover:bg-surface-container-high"
          >
            Abrir projeto <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>

        {!preparando && (
          <div aria-hidden="true" className="h-2 overflow-hidden rounded-full border border-primary">
            <div className="h-full bg-primary transition-[width] motion-reduce:transition-none" style={{ width: `${total ? (prontas / total) * 100 : 0}%` }} />
          </div>
        )}

        <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
          <Coluna id="fazer" nome="A fazer" cartoes={fazer} vazio="Nada na fila" />
          <Coluna
            id="agora"
            nome="Agora"
            cartoes={agora}
            vazio={executando ? "Tudo pronto. Falta marcar como publicado." : "Planejamento pronto. Falta começar a execução."}
            destaque
          />
          <Coluna id="feito" nome="Feito" cartoes={feito} vazio="Nenhuma ainda" />
        </div>
      </Card>
    </section>
  );
};

interface ColunaProps {
  id: string;
  nome: string;
  cartoes: CartaoResumo[];
  vazio: string;
  destaque?: boolean;
}

/** No celular, só "Agora" mostra os cartões. As outras viram uma contagem. */
const Coluna: React.FC<ColunaProps> = ({ id, nome, cartoes, vazio, destaque = false }) => {
  const resto = cartoes.length - MAX_CARTOES;
  const soNoComputador = destaque ? "" : "hidden md:block";
  return (
    <section
      aria-labelledby={`resumo-${id}`}
      className={`min-w-0 space-y-2 rounded-lg border bg-surface p-3 ${
        destaque ? "order-first col-span-2 border-primary md:order-none md:col-span-1" : "border-outline-variant"
      }`}
    >
      <h3 id={`resumo-${id}`} className="flex justify-between gap-2 text-label-lg font-semibold text-on-surface">
        {nome}
        <span className="tabular-nums font-normal text-on-surface-variant">{cartoes.length}</span>
      </h3>
      {cartoes.length === 0 ? (
        <p className={`text-body-sm text-on-surface-variant ${soNoComputador}`}>{vazio}</p>
      ) : (
        <ul className={`space-y-2 ${soNoComputador}`}>
          {cartoes.slice(0, MAX_CARTOES).map((c) => (
            <li key={c.id} className="rounded-lg border border-outline-variant bg-surface-container px-3 py-2">
              <p className="text-body-sm font-medium text-on-surface break-words">{c.titulo}</p>
              {c.detalhe && <p className="text-label-sm text-on-surface-variant break-words">{c.detalhe}</p>}
            </li>
          ))}
        </ul>
      )}
      {resto > 0 && <p className={`text-label-sm text-on-surface-variant ${soNoComputador}`}>e mais {resto}</p>}
    </section>
  );
};
