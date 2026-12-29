import React, { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Plus, Sparkles, X } from "lucide-react";
import type { Projeto } from "../types/database";
import { chamarGuia, type Avanco } from "../utils/ajudaIA";
import { getErrorMessage } from "../utils/errors";
import {
  CATALOGO,
  MAX_EXTRAS,
  criarEtapa,
  etapasDaFase,
  incluirNaTrilha,
  moverNaTrilha,
  temConteudo,
  tirarDaTrilha,
  trilhaPadrao,
  type EtapaGuia,
  type FaseGuia,
  type RespostasGuia,
  type Trilha,
} from "../utils/guiaProjeto";
import { BarraGeracao } from "./BarraGeracao";
import { ConfirmModal } from "./ConfirmModal";
import { AvisoIA } from "./DescobertaProjeto";
import { botaoPrincipal, botaoSecundario } from "./botoesGuia";

const NOMES: Record<FaseGuia, string> = { planejamento: "Planejamento", execucao: "Execução" };
const INICIO: Avanco = { percentual: 5, etapa: "Esperando a IA começar" };
const campoTexto =
  "w-full rounded-lg border border-outline bg-surface-container-lowest px-3 py-2 text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-primary";
const botaoIcone =
  "inline-flex h-9 w-9 items-center justify-center rounded-lg text-on-surface enabled:hover:bg-surface-container-high enabled:cursor-pointer disabled:opacity-40";

interface EtapasEditorProps {
  projeto: Projeto;
  respostas: RespostasGuia;
  /** Fases que ainda podem mudar. No planejamento, as duas. */
  fases: FaseGuia[];
  onSalvar: (descoberta: Projeto["descoberta"]) => Promise<void>;
  onAtualizar: () => Promise<void>;
  /** A IA montou a lista. */
  onEtapasNovas: () => void;
  /** Grava o que ainda não foi salvo, antes de a IA ler o projeto. */
  salvarAntes: () => Promise<void>;
  textoSeguir: string;
  onSeguir: () => void;
  /** Quem define é a IA da pessoa: a sugestão do Broto não aparece por cima. */
  comMinhaIA?: boolean;
}

export const EtapasEditor: React.FC<EtapasEditorProps> = ({
  projeto,
  respostas,
  fases,
  onSalvar,
  onAtualizar,
  onEtapasNovas,
  salvarAntes,
  textoSeguir,
  onSeguir,
  comMinhaIA = false,
}) => {
  // Mostra a mudança na hora; o servidor recebe em seguida, uma gravação por vez.
  const [local, setLocal] = useState<Trilha | null>(null);
  const [avanco, setAvanco] = useState<Avanco | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState("");
  const [tirar, setTirar] = useState<EtapaGuia | null>(null);
  const [trocar, setTrocar] = useState(false);
  const [nova, setNova] = useState({ titulo: "", pronto: "", fase: fases[0] });
  const fila = useRef<Promise<boolean>>(Promise.resolve(true));
  const focar = useRef<string[]>([]);

  const trilha = local ?? projeto.descoberta.trilha;
  const comIA = fases.includes("planejamento");

  useEffect(() => {
    for (const id of focar.current) {
      const alvo = document.getElementById(id) as HTMLButtonElement | null;
      if (alvo && !alvo.disabled) {
        alvo.focus();
        break;
      }
    }
    focar.current = [];
  }, [local]);

  const gravar = (t: Trilha) => {
    fila.current = fila.current.then(async () => {
      try {
        await onSalvar({ ...projeto.descoberta, trilha: t });
        setErro(null);
        return true;
      } catch (err) {
        console.error("Erro ao salvar as etapas:", err);
        setErro("Não consegui salvar as etapas. Elas continuam nesta tela.");
        return false;
      }
    });
    return fila.current;
  };
  const mudar = (t: Trilha, texto: string) => {
    setLocal(t);
    setAviso(texto);
    void gravar(t);
  };

  /** Se a última gravação falhou, tenta de novo. Falso = ainda não salvou. */
  const garantirSalvo = async () => (await fila.current) || !local || (await gravar(local));

  const propor = async () => {
    // A IA parte do que está no servidor: sem salvar, a etapa criada agora se perderia.
    if (!(await garantirSalvo())) return;
    setErro(null);
    setAvanco(INICIO);
    try {
      await salvarAntes();
      await chamarGuia({ acao: "etapas", projeto_id: projeto.id }, setAvanco);
      await onAtualizar();
      setLocal(null);
      setAviso("Etapas prontas. Confira a lista.");
      onEtapasNovas();
    } catch (err) {
      setErro(getErrorMessage(err) ?? "A IA não respondeu.");
    } finally {
      setAvanco(null);
    }
  };

  const seguir = async () => {
    if (await garantirSalvo()) onSeguir();
  };

  const mover = (e: EtapaGuia, direcao: -1 | 1) => {
    if (!trilha) return;
    const t = moverNaTrilha(trilha, e.id, direcao);
    const posicao = etapasDaTrilha(t, e.fase).findIndex((x) => x.id === e.id) + 1;
    focar.current = direcao < 0 ? [`subir-${e.id}`, `descer-${e.id}`] : [`descer-${e.id}`, `subir-${e.id}`];
    mudar(t, `${e.titulo} agora é a etapa ${posicao} de ${NOMES[e.fase]}.`);
  };
  const remover = (e: EtapaGuia) => trilha && mudar(tirarDaTrilha(trilha, e.id), `${e.titulo} saiu das etapas.`);

  const criar = (ev: React.FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    const titulo = nova.titulo.trim();
    const pronto = nova.pronto.trim();
    if (!trilha || !titulo || !pronto) return;
    mudar(criarEtapa(trilha, titulo, pronto, nova.fase), `${titulo} entrou nas etapas.`);
    // Tira a marca de "já preenchido": o campo vazio não aparece como erro.
    ev.currentTarget.reset();
    setNova({ ...nova, titulo: "", pronto: "" });
  };

  const alerta = erro && (
    <p role="alert" className="text-body-sm text-error">
      {erro}{" "}
      {local && !avanco && (
        <button type="button" onClick={() => void gravar(local)} className="font-semibold text-primary underline cursor-pointer">
          Salvar de novo
        </button>
      )}
    </p>
  );

  if (avanco) return <BarraGeracao titulo="Montando suas etapas" avanco={avanco} />;

  if (!trilha) {
    return (
      <div className="space-y-4">
        <p className="text-body-md text-on-surface">
          A IA lê o seu projeto e sugere as etapas. Você tira, inclui e muda a ordem antes de começar.
        </p>
        <AvisoIA />
        {alerta}
        <div className="flex flex-wrap gap-3">
          <button type="button" onClick={() => void propor()} className={botaoPrincipal}>
            <Sparkles size={18} aria-hidden="true" /> Montar etapas com IA
          </button>
          <button type="button" onClick={() => mudar(trilhaPadrao(), "Etapas padrão prontas.")} className={botaoSecundario}>
            Usar as etapas padrão
          </button>
        </div>
      </div>
    );
  }

  const fora = CATALOGO.filter((e) => fases.includes(e.fase)).flatMap((e) => {
    const f = trilha.fora.find((x) => x.id === e.id);
    return f ? [{ ...e, motivo: f.motivo }] : [];
  });
  const cheia = trilha.itens.filter((i) => i.extra).length >= MAX_EXTRAS;

  return (
    <div className="space-y-6">
      {fases.map((fase) => {
        const etapas = etapasDaTrilha(trilha, fase);
        return (
          <section key={fase} aria-labelledby={`editor-${fase}`} className="space-y-2">
            <h4 id={`editor-${fase}`} className="text-label-lg font-semibold text-on-surface-variant">{NOMES[fase]}</h4>
            <ol className="space-y-2">
              {etapas.map((e, i) => (
                <li key={e.id} className="flex items-start gap-3 rounded-lg border border-outline-variant bg-surface-container-lowest px-4 py-3">
                  <span className="pt-0.5 tabular-nums text-on-surface-variant">{i + 1}</span>
                  <div className="min-w-0 flex-1">
                    <p className="text-body-md font-medium text-on-surface break-words">
                      {e.titulo}
                      {!e.opcional && <span className="text-label-sm font-normal text-on-surface-variant"> · Fixa</span>}
                      {e.id.startsWith("extra_") && (
                        <span className="text-label-sm font-normal text-on-surface-variant"> · Só deste projeto</span>
                      )}
                    </p>
                    <p className="text-body-sm text-on-surface-variant break-words">{e.motivo || e.objetivo}</p>
                    {e.tarefas && e.tarefas.length > 0 && (
                      <details className="pt-1 text-body-sm text-on-surface">
                        <summary className="cursor-pointer">{e.tarefas.length === 1 ? "1 tarefa" : `${e.tarefas.length} tarefas`}</summary>
                        <ul className="list-disc space-y-1 pl-5 pt-1 break-words">{e.tarefas.map((t) => <li key={t.id}>{t.titulo}</li>)}</ul>
                      </details>
                    )}
                  </div>
                  <div className="flex shrink-0">
                    <button type="button" id={`subir-${e.id}`} disabled={i === 0} aria-label={`Subir ${e.titulo}`} onClick={() => mover(e, -1)} className={botaoIcone}>
                      <ArrowUp size={18} aria-hidden="true" />
                    </button>
                    <button type="button" id={`descer-${e.id}`} disabled={i === etapas.length - 1} aria-label={`Descer ${e.titulo}`} onClick={() => mover(e, 1)} className={botaoIcone}>
                      <ArrowDown size={18} aria-hidden="true" />
                    </button>
                    {e.opcional ? (
                      <button type="button" aria-label={`Tirar ${e.titulo}`} onClick={() => (temConteudo(respostas[e.id]) ? setTirar(e) : remover(e))} className={botaoIcone}>
                        <X size={18} aria-hidden="true" />
                      </button>
                    ) : (
                      <span className="w-9" />
                    )}
                  </div>
                </li>
              ))}
            </ol>
          </section>
        );
      })}

      {fora.length > 0 && (
        <section aria-labelledby="editor-fora" className="space-y-2">
          <h4 id="editor-fora" className="text-label-lg font-semibold text-on-surface-variant">Ficaram de fora</h4>
          <ul className="space-y-2">
            {fora.map((e) => (
              <li key={e.id} className="flex flex-wrap items-center gap-3 rounded-lg border border-dashed border-outline px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="text-body-md font-medium text-on-surface">{e.titulo}</p>
                  <p className="text-body-sm text-on-surface-variant">{e.motivo}</p>
                </div>
                <button type="button" aria-label={`Incluir ${e.titulo}`} onClick={() => mudar(incluirNaTrilha(trilha, e.id), `${e.titulo} voltou para as etapas.`)} className={botaoSecundario}>
                  Incluir
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <details className="rounded-lg border border-outline-variant p-4">
        <summary className="cursor-pointer text-label-lg font-medium text-on-surface">Criar uma etapa</summary>
        {cheia ? (
          <p className="pt-3 text-body-sm text-on-surface-variant">
            O projeto já tem {MAX_EXTRAS} etapas próprias. Tire uma para criar outra.
          </p>
        ) : (
          <form onSubmit={criar} className="space-y-3 pt-4">
            <div className="space-y-1.5">
              <label htmlFor="nova-titulo" className="block text-label-lg font-medium text-on-surface">Nome da etapa</label>
              <input id="nova-titulo" required maxLength={60} value={nova.titulo} onChange={(e) => setNova({ ...nova, titulo: e.target.value })} className={campoTexto} />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="nova-pronto" className="block text-label-lg font-medium text-on-surface">Como você vai saber que ela terminou?</label>
              <input id="nova-pronto" required maxLength={300} value={nova.pronto} onChange={(e) => setNova({ ...nova, pronto: e.target.value })} className={campoTexto} />
            </div>
            {fases.length > 1 && (
              <div className="space-y-1.5">
                <label htmlFor="nova-fase" className="block text-label-lg font-medium text-on-surface">Em que fase ela entra?</label>
                <select id="nova-fase" value={nova.fase} onChange={(e) => setNova({ ...nova, fase: e.target.value as FaseGuia })} className={campoTexto}>
                  {fases.map((f) => <option key={f} value={f}>{NOMES[f]}</option>)}
                </select>
              </div>
            )}
            <button type="submit" className={botaoSecundario}>
              <Plus size={18} aria-hidden="true" /> Criar etapa
            </button>
          </form>
        )}
      </details>

      {alerta}
      <p aria-live="polite" className="text-body-sm text-on-surface-variant">{aviso}</p>
      <div className="flex flex-wrap gap-3">
        <button type="button" onClick={() => void seguir()} className={botaoPrincipal}>{textoSeguir}</button>
        {comIA && !comMinhaIA && (
          <button type="button" onClick={() => setTrocar(true)} className={botaoSecundario}>
            <Sparkles size={18} aria-hidden="true" /> Pedir sugestão da IA
          </button>
        )}
      </div>

      {comIA && comMinhaIA && (
        <p className="text-body-sm text-on-surface-variant">Para refazer a lista, peça à sua IA um plano novo.</p>
      )}

      <ConfirmModal
        isOpen={Boolean(tirar)}
        onClose={() => setTirar(null)}
        onConfirm={() => tirar && remover(tirar)}
        title={`Tirar "${tirar?.titulo ?? ""}"?`}
        message="Esta etapa já tem respostas suas. Ela sai da trilha e do quadro."
        confirmLabel="Tirar etapa"
      />
      <ConfirmModal
        isOpen={trocar}
        onClose={() => setTrocar(false)}
        onConfirm={() => void propor()}
        title="Pedir novas etapas à IA?"
        message="A IA monta a lista de novo, com outra ordem. As etapas que você criou ou já respondeu continuam."
        confirmLabel="Pedir sugestão"
        isDanger={false}
      />
    </div>
  );
};

const etapasDaTrilha = (trilha: Trilha, fase: FaseGuia) =>
  etapasDaFase(fase, { trilha }).filter((e) => trilha.itens.some((i) => i.id === e.id));
