import React, { useId } from "react";
import { DndContext, PointerSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { Check, Circle, CircleDot, GripVertical, Hourglass } from "lucide-react";
import {
  COLUNAS,
  colunaDa,
  lerLink,
  tarefasAgora,
  ultimoRelato,
  type Coluna,
  type EtapaGuia,
  type FaseGuia,
  type Relato,
  type RespostaEtapa,
  type RespostasGuia,
} from "../utils/guiaProjeto";

const FASES: { id: FaseGuia; nome: string }[] = [
  { id: "planejamento", nome: "Planejamento" },
  { id: "execucao", nome: "Execução" },
];
const ICONES = { fazer: Circle, fazendo: CircleDot, aval: Hourglass, feito: Check };

const nomeSituacao = (r?: RespostaEtapa) =>
  r?.situacao === "pulada" ? "Pulada" : COLUNAS.find((c) => c.id === colunaDa(r))!.nome;

const quando = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

interface VisaoProps {
  etapas: EtapaGuia[];
  respostas: RespostasGuia;
  aberta?: string;
  onAbrir: (id: string) => void;
}

interface TrilhaProps extends VisaoProps {
  podeAbrir: (etapa: EtapaGuia) => boolean;
  relatos?: Relato[];
  /** Onde o projeto está agora. */
  atual?: string;
}

/** O caminho inteiro, na ordem. O que já foi feito fica pintado. */
export const TrilhaVisual: React.FC<TrilhaProps> = ({ etapas, respostas, relatos = [], aberta, atual, podeAbrir, onAbrir }) => {
  // A página pode ter duas trilhas: a do projeto atual e a de um publicado.
  const id = useId();
  return (
    <div className="space-y-4">
      {FASES.filter((fase) => etapas.some((e) => e.fase === fase.id)).map((fase) => (
        <div key={fase.id} className="space-y-2">
          <h3 id={`${id}-${fase.id}`} className="text-label-lg font-semibold text-on-surface-variant">
            {fase.nome}
          </h3>
          <ol aria-labelledby={`${id}-${fase.id}`} className="grid grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] gap-2">
            {etapas
              .filter((e) => e.fase === fase.id)
              .map((e) => {
                const coluna = colunaDa(respostas[e.id]);
                const tarefas = tarefasAgora(e, respostas, relatos);
                const feitas = tarefas.filter((t) => t.situacao === "feita").length;
                const pulada = respostas[e.id]?.situacao === "pulada";
                const pintado = pulada ? 0 : coluna === "feito" ? 100 : tarefas.length ? (feitas / tarefas.length) * 100 : 0;
                const Icone = ICONES[coluna];
                const aqui = e.id === atual;
                return (
                  <li key={e.id} className="min-w-0">
                    <button
                      type="button"
                      disabled={!podeAbrir(e)}
                      aria-current={aqui ? "step" : undefined}
                      aria-pressed={e.id === aberta}
                      onClick={() => onAbrir(e.id)}
                      className={`flex h-full w-full flex-col gap-2 rounded-lg border p-2 text-left text-on-surface transition-colors enabled:cursor-pointer enabled:hover:bg-surface-container-high disabled:cursor-not-allowed ${
                        e.id === aberta ? "border-primary bg-surface-container" : "border-transparent"
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`block h-3.5 w-full overflow-hidden rounded-full border border-primary ${pulada ? "border-dashed" : ""} ${
                          aqui ? "ring-2 ring-primary ring-offset-2 ring-offset-surface" : ""
                        }`}
                      >
                        <span className="block h-full bg-primary transition-[width] motion-reduce:transition-none" style={{ width: `${pintado}%` }} />
                      </span>
                      <span className="flex min-w-0 items-start gap-1.5">
                        <Icone size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
                        <span className="min-w-0 break-words">
                          <span className={`block text-label-sm ${aqui ? "font-bold" : "font-medium"}`}>{e.titulo}</span>{" "}
                          <span className="block text-label-sm font-normal text-on-surface-variant">
                            {aqui && coluna !== "aval" ? "Você está aqui" : nomeSituacao(respostas[e.id])}
                            {tarefas.length > 0 && coluna !== "feito" && `, ${feitas} de ${tarefas.length}`}
                          </span>
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
          </ol>
        </div>
      ))}
    </div>
  );
};

interface QuadroProps extends VisaoProps {
  /** Só as etapas desta fase mudam de coluna. */
  fase: FaseGuia;
  relatos: Relato[];
  onMover: (id: string, coluna: Coluna) => void;
}

/** As mesmas etapas da trilha, por situação. Dá para arrastar ou usar o seletor. */
export const QuadroVisual: React.FC<QuadroProps> = ({ etapas, respostas, aberta, fase, relatos, onAbrir, onMover }) => {
  const sensores = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));
  const soltar = ({ active, over }: DragEndEvent) => {
    if (over) onMover(String(active.id), over.id as Coluna);
  };
  return (
    <DndContext sensors={sensores} onDragEnd={soltar}>
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4 items-stretch">
        {COLUNAS.map((coluna) => (
          <ColunaQuadro key={coluna.id} {...coluna} total={etapas.filter((e) => colunaDa(respostas[e.id]) === coluna.id).length}>
            {etapas
              .filter((e) => colunaDa(respostas[e.id]) === coluna.id)
              .map((e) => (
                <Cartao
                  key={e.id}
                  etapa={e}
                  resposta={respostas[e.id]}
                  relato={ultimoRelato(relatos, e.id)}
                  aberta={e.id === aberta}
                  movel={e.fase === fase}
                  onAbrir={onAbrir}
                  onMover={onMover}
                />
              ))}
          </ColunaQuadro>
        ))}
      </div>
    </DndContext>
  );
};

const ColunaQuadro: React.FC<{ id: Coluna; nome: string; total: number; children: React.ReactNode }> = ({
  id,
  nome,
  total,
  children,
}) => {
  const { setNodeRef, isOver } = useDroppable({ id });
  return (
    <section
      ref={setNodeRef}
      aria-labelledby={`coluna-${id}`}
      className={`min-h-[8rem] rounded-lg border p-3 space-y-2 bg-surface-container ${isOver ? "border-primary" : "border-outline-variant"}`}
    >
      <h3 id={`coluna-${id}`} className="flex justify-between gap-2 text-label-lg font-semibold text-on-surface">
        {nome}
        <span className="tabular-nums font-normal text-on-surface-variant">{total}</span>
      </h3>
      {total > 0 ? <ul className="space-y-2">{children}</ul> : <p className="text-body-sm text-on-surface-variant">Nenhuma etapa</p>}
    </section>
  );
};

interface CartaoProps {
  etapa: EtapaGuia;
  resposta?: RespostaEtapa;
  relato?: Relato;
  aberta: boolean;
  movel: boolean;
  onAbrir: (id: string) => void;
  onMover: (id: string, coluna: Coluna) => void;
}

const Cartao: React.FC<CartaoProps> = ({ etapa, resposta, relato, aberta, movel, onAbrir, onMover }) => {
  const { setNodeRef, listeners, transform, isDragging } = useDraggable({ id: etapa.id, disabled: !movel });
  return (
    <li
      ref={setNodeRef}
      style={transform ? { transform: `translate(${transform.x}px, ${transform.y}px)` } : undefined}
      className={`rounded-lg border bg-surface p-3 space-y-2 ${aberta ? "border-primary" : "border-outline-variant"} ${isDragging ? "relative z-10 shadow-lg" : ""}`}
    >
      <div className="flex items-start gap-1">
        {movel && (
          // Só para mouse e toque. Pelo teclado, o seletor abaixo faz o mesmo.
          <span {...listeners} aria-hidden="true" className="-ml-1 shrink-0 cursor-grab touch-none p-1 text-on-surface-variant">
            <GripVertical size={16} />
          </span>
        )}
        <button
          type="button"
          onClick={() => onAbrir(etapa.id)}
          aria-label={`Abrir ${etapa.titulo}`}
          className="min-h-[24px] text-left text-body-md font-medium text-on-surface hover:underline cursor-pointer break-words"
        >
          {etapa.titulo}
        </button>
      </div>
      {movel ? (
        <select
          aria-label={`Mover ${etapa.titulo} para`}
          value={colunaDa(resposta)}
          onChange={(ev) => onMover(etapa.id, ev.target.value as Coluna)}
          className="w-full min-h-[36px] rounded-lg border border-outline bg-surface-container-lowest px-2 text-body-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
        >
          {COLUNAS.map((c) => (
            <option key={c.id} value={c.id}>{c.nome}</option>
          ))}
        </select>
      ) : (
        <p className="text-body-sm text-on-surface-variant">
          {etapa.fase === "execucao" ? "Abre quando a execução começar" : "Do planejamento"}
        </p>
      )}
      {resposta?.situacao === "pulada" && <p className="text-body-sm text-on-surface-variant">Pulada</p>}
      {relato && (
        <p className="line-clamp-3 break-words text-body-sm text-on-surface">
          <span className="font-medium">{relato.agente}:</span> {relato.resumo}
        </p>
      )}
      {resposta?.em && <p className="text-label-sm text-on-surface-variant">Atualizada em {quando(resposta.em)}</p>}
    </li>
  );
};

const ehLink = (texto: string) => /^https?:\/\/\S+$/i.test(texto);

export const LinkGerado: React.FC<{ link: string }> = ({ link }) =>
  ehLink(link) ? (
    <a href={link} target="_blank" rel="noopener noreferrer" className="break-all font-medium text-primary underline">
      {link}
      <span className="sr-only"> (abre em outra aba)</span>
    </a>
  ) : (
    <span className="break-all">{link}</span>
  );

interface ResumoProps {
  etapa: EtapaGuia;
  resposta?: RespostaEtapa;
  /** Perguntas da etapa, na ordem. */
  campos: { id: string; pergunta: string; link?: boolean }[];
  futura: boolean;
  children?: React.ReactNode;
}

/** Etapa de outra fase: mostra o que foi feito, sem editar. */
export const EtapaResumo: React.FC<ResumoProps> = ({ etapa, resposta, campos, futura, children }) => {
  const feitas = campos.filter((c) => resposta?.campos?.[c.id]?.trim());
  return (
    <div className="rounded-lg border border-outline-variant bg-surface p-5 space-y-4">
      <div>
        <h3 className="text-title-lg font-semibold text-on-surface">{etapa.titulo}</h3>
        <p className="text-body-sm text-on-surface-variant">
          {futura ? "Abre quando a execução começar." : nomeSituacao(resposta)}
          {resposta?.em && ` · Atualizada em ${quando(resposta.em)}`}
        </p>
      </div>
      <dl className="space-y-3 text-body-md">
        <div>
          <dt className="font-semibold text-on-surface">Para que serve</dt>
          <dd className="text-on-surface">{etapa.objetivo}</dd>
        </div>
        {etapa.motivo && (
          <div>
            <dt className="font-semibold text-on-surface">Por que está no seu projeto</dt>
            <dd className="text-on-surface">{etapa.motivo}</dd>
          </div>
        )}
        {feitas.map((c) => (
          <div key={c.id}>
            <dt className="font-semibold text-on-surface">{c.pergunta}</dt>
            <dd className="whitespace-pre-wrap break-words text-on-surface">
              {c.link ? <LinkGerado link={lerLink(resposta?.campos?.[c.id]) ?? resposta!.campos![c.id]} /> : resposta?.campos?.[c.id]}
            </dd>
          </div>
        ))}
        {resposta?.link?.trim() && (
          <div>
            <dt className="font-semibold text-on-surface">O que foi gerado</dt>
            <dd className="text-on-surface"><LinkGerado link={resposta.link.trim()} /></dd>
          </div>
        )}
      </dl>
      {children}
    </div>
  );
};
