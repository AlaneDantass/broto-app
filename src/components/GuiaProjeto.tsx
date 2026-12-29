import React, { useCallback, useEffect, useRef, useState } from "react";
import { Copy, Loader2, Plug, Sparkles } from "lucide-react";
import type { Projeto } from "../types/database";
import { useConfiguracoes } from "../hooks/useConfiguracoes";
import { useRelatos } from "../hooks/useRelatos";
import { EsperandoPlano } from "./EsperandoPlano";
import { EtapasEditor } from "./EtapasEditor";
import { ListaTarefas } from "./ListaTarefas";
import { RelatosEtapa } from "./RelatosEtapa";
import { TrabalhoEtapa } from "./TrabalhoEtapa";
import { EtapaResumo, LinkGerado, QuadroVisual, TrilhaVisual } from "./TrilhaProjeto";
import { AvisoIA, EscolhaCampo, GuiaIniciantePainel, PalpitesEtapa } from "./DescobertaProjeto";
import { chamarGuia, type AjudaEtapa } from "../utils/ajudaIA";
import {
  PREPARO,
  camposDaEtapa,
  camposFaltando,
  colunaDa,
  comRelatos,
  etapaAtual,
  etapasDoProjeto,
  lerLink,
  marcarTarefa,
  montarPrompt,
  moverEtapa,
  respostasComGuiaNovo,
  respostasDoEscopo,
  tarefasAgora,
  ultimoRelato,
  type Coluna,
  type EtapaGuia,
  type FaseGuia,
  type Relato,
  type RespostaEtapa,
  type RespostasGuia,
  type TarefaAgora,
} from "../utils/guiaProjeto";
import { getErrorMessage } from "../utils/errors";
import { botaoSecundario } from "./botoesGuia";

interface GuiaProjetoProps {
  projeto: Projeto;
  fase: FaseGuia;
  /** A pessoa acabou de começar esta fase: leva a tela à etapa aberta. */
  irAoAbrir?: boolean;
  onSalvar: (id: string, respostas: RespostasGuia) => Promise<void>;
  onAtualizar: () => Promise<void>;
  /** Como a pessoa trabalhou no projeto mais recente. */
  trabalhoAnterior?: React.ComponentProps<typeof TrabalhoEtapa>["anterior"];
  onSalvarDescoberta: (id: string, descoberta: Projeto["descoberta"]) => Promise<void>;
  /** Mostrado quando todas as etapas da fase terminaram. Recebe também o que a IA concluiu. */
  acoesFinais: (respostas: RespostasGuia) => React.ReactNode;
}

const chaveRascunho = (id: string) => `broto:guia-projeto:${id}`;

const lerRascunho = (id: string): RespostasGuia | null => {
  try {
    const texto = localStorage.getItem(chaveRascunho(id));
    return texto ? (JSON.parse(texto) as RespostasGuia) : null;
  } catch {
    // Rascunho ilegível ou armazenamento bloqueado: vale o que está no servidor.
    return null;
  }
};

const gravarRascunho = (id: string, respostas: RespostasGuia | null) => {
  try {
    if (respostas) localStorage.setItem(chaveRascunho(id), JSON.stringify(respostas));
    else localStorage.removeItem(chaveRascunho(id));
  } catch {
    // Sem armazenamento local, o salvamento no servidor continua valendo.
  }
};

const CHAVE_VISAO = "broto:guia-visao";
const lerVisao = (): "trilha" | "quadro" => {
  try {
    return localStorage.getItem(CHAVE_VISAO) === "quadro" ? "quadro" : "trilha";
  } catch {
    return "trilha";
  }
};

const ACOES = { fazendo: "começou", feito: "concluiu", aval: "precisa de você em" };
const resumir = (r: Relato, etapas: EtapaGuia[]) => {
  const etapa = etapas.find((e) => e.id === r.etapa_id);
  const tarefa = r.tarefa_id && etapa?.tarefas?.find((t) => t.id === r.tarefa_id)?.titulo;
  return `${ACOES[r.situacao]} "${tarefa || etapa?.titulo || "uma etapa"}".`;
};

export const GuiaProjeto: React.FC<GuiaProjetoProps> = ({
  projeto,
  fase,
  irAoAbrir = false,
  onSalvar,
  onAtualizar,
  trabalhoAnterior,
  onSalvarDescoberta,
  acoesFinais,
}) => {
  const [minhas, setRespostas] = useState<RespostasGuia>(
    () => lerRascunho(projeto.id) ?? projeto.respostas
  );
  const [situacao, setSituacao] = useState<"parado" | "salvando" | "salvo" | "erro">("parado");
  const [etapaAberta, setEtapaAberta] = useState<string | null>(null);
  const [visao, setVisao] = useState(lerVisao);
  const [avisoQuadro, setAvisoQuadro] = useState("");
  const [usarBroto, setUsarBroto] = useState(false);
  const { config } = useConfiguracoes();

  const painel = useRef<HTMLDivElement>(null);
  const atual = useRef(minhas);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const fila = useRef<Promise<void>>(Promise.resolve());
  const salvarRef = useRef(onSalvar);
  useEffect(() => {
    salvarRef.current = onSalvar;
  });

  const salvarAgora = useCallback(() => {
    clearTimeout(timer.current);
    timer.current = undefined;
    // Em série: uma gravação antiga nunca termina depois de uma nova.
    fila.current = fila.current.then(async () => {
      const enviado = atual.current;
      setSituacao("salvando");
      try {
        await salvarRef.current(projeto.id, enviado);
        if (atual.current === enviado) gravarRascunho(projeto.id, null);
        setSituacao("salvo");
      } catch (err) {
        console.error("Erro ao salvar o guia do projeto:", err);
        setSituacao("erro");
      }
    });
    return fila.current;
  }, [projeto.id]);

  useEffect(
    () => () => {
      if (timer.current) void salvarAgora();
    },
    [salvarAgora]
  );

  const mudar = (novas: RespostasGuia) => {
    atual.current = novas;
    setRespostas(novas);
    gravarRascunho(projeto.id, novas);
  };

  const { descoberta } = projeto;
  const etapas = etapasDoProjeto(descoberta);
  const usaIA = Boolean(descoberta.trabalho?.modo);
  const relatos = useRelatos(projeto.id, usaIA);
  // Para mostrar. O que a pessoa escreve e grava fica em `atual`.
  const respostas = comRelatos(minhas, relatos);
  // A IA também muda etapas, tarefas e fase: um aviso novo pede o projeto de novo.
  const atualizarRef = useRef(onAtualizar);
  useEffect(() => {
    atualizarRef.current = onAtualizar;
  });
  useEffect(() => {
    if (relatos.length) void atualizarRef.current();
  }, [relatos]);
  const ultimo = relatos.reduce<Relato | null>((a, b) => (!a || Date.parse(b.criado_em) > Date.parse(a.criado_em) ? b : a), null);
  const comMinhaIA = config?.etapas_definidas_por === "ia" && usaIA && !usarBroto;
  const visto = (id: string) => ultimoRelato(relatos, id)?.id;
  const pendente = etapaAtual(respostas, fase, descoberta);
  const etapa = etapas.find((e) => e.id === etapaAberta) ?? pendente;
  const resolvidas = etapas.filter((e) => respostas[e.id]?.situacao).length;
  // O preparo segue em ordem. Depois dele, a pessoa abre qualquer etapa.
  const preparado = fase === "execucao" || PREPARO.every((id) => respostas[id]?.situacao);
  const podeAbrir = (e: EtapaGuia) =>
    PREPARO.includes(e.id) ? Boolean(respostas[e.id]?.situacao) || e.id === pendente?.id : preparado;

  const trocarVisao = (nova: "trilha" | "quadro") => {
    setVisao(nova);
    try {
      localStorage.setItem(CHAVE_VISAO, nova);
    } catch {
      // Sem armazenamento, a escolha vale só nesta visita.
    }
  };

  const abrir = (id: string) => {
    setAvisoQuadro("");
    setEtapaAberta(id);
  };

  /** Leva a tela e o foco ao começo do que acabou de abrir. */
  const irAoPainel = () =>
    requestAnimationFrame(() => {
      painel.current?.focus({ preventScroll: true });
      painel.current?.scrollIntoView({ block: "start" });
    });

  /** O quadro ocupa a tela: leva a pessoa até a etapa que abriu embaixo. */
  const abrirDoQuadro = (id: string) => {
    setEtapaAberta(id);
    irAoPainel();
  };

  // Só ao abrir: depois, quem manda na rolagem é a pessoa.
  const aoAbrir = useRef(irAoAbrir);
  useEffect(() => {
    if (!aoAbrir.current) return;
    const quadro = irAoPainel();
    return () => cancelAnimationFrame(quadro);
  }, []);

  const mover = (id: string, coluna: Coluna) => {
    const alvo = etapas.find((e) => e.id === id);
    if (!alvo || colunaDa(respostas[id]) === coluna) return;
    if (coluna === "feito") {
      const faltam = camposFaltando(alvo, atual.current, descoberta).length;
      if (faltam) {
        abrirDoQuadro(id);
        setAvisoQuadro(
          `${alvo.titulo} ainda não pode ir para Feito: ${faltam === 1 ? "falta 1 resposta" : `faltam ${faltam} respostas`}.`
        );
        return;
      }
    }
    mudar(moverEtapa(atual.current, id, coluna, new Date().toISOString(), visto(id)));
    setAvisoQuadro(`${alvo.titulo} mudou de coluna.`);
    void salvarAgora();
  };

  /** Quem começa a escrever começou a etapa: ela vai para Fazendo. */
  const alterar = (parte: Pick<RespostaEtapa, "campos" | "link" | "tarefas">) => {
    if (!etapa) return;
    // Quem está escrevendo não muda de etapa quando a IA conclui esta.
    setEtapaAberta(etapa.id);
    const anterior = atual.current[etapa.id];
    setAvisoQuadro("");
    mudar({
      ...atual.current,
      [etapa.id]: {
        ...anterior,
        ...parte,
        em: new Date().toISOString(),
        ...(anterior?.situacao ? {} : { andamento: anterior?.andamento ?? "fazendo" }),
      },
    });
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void salvarAgora(), 800);
  };
  const escrever = (campo: string, valor: string) =>
    etapa && alterar({ campos: { ...atual.current[etapa.id]?.campos, [campo]: valor } });

  const marcar = (tarefaId: string, feita: boolean) => {
    if (!etapa) return;
    const { campos, tarefas } = marcarTarefa(etapa, atual.current, relatos, tarefaId, feita);
    // Desmarcar numa etapa que a IA concluiu reabre a etapa.
    if (!feita && respostas[etapa.id]?.pela_ia) {
      mudar(moverEtapa(atual.current, etapa.id, "fazendo", new Date().toISOString(), visto(etapa.id)));
    }
    alterar({ campos, tarefas });
  };

  const fechar = (valor: "concluida" | "pulada") => {
    if (!etapa) return;
    const fechadas = moverEtapa(atual.current, etapa.id, "feito", new Date().toISOString(), visto(etapa.id));
    mudar({ ...fechadas, [etapa.id]: { ...fechadas[etapa.id], situacao: valor } });
    setAvisoQuadro("");
    setEtapaAberta(null);
    irAoPainel();
    void salvarAgora();
  };

  const pedirAjuste = (pedido: string) => {
    if (!etapa) return;
    const movidas = moverEtapa(atual.current, etapa.id, "fazendo", new Date().toISOString(), visto(etapa.id));
    mudar({ ...movidas, [etapa.id]: { ...movidas[etapa.id], pedido } });
    void salvarAgora();
  };

  const aplicar = (novas: RespostasGuia, abrir: string | null = null) => {
    mudar(novas);
    setEtapaAberta(abrir);
    irAoPainel();
    void salvarAgora();
  };

  const voltarAoProjeto = () => {
    setEtapaAberta(null);
    irAoPainel();
  };

  const { guia } = projeto.descoberta;

  return (
    <section aria-label={`Guia de ${projeto.titulo}`} className="space-y-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-headline-sm font-sans font-bold text-on-surface">{projeto.titulo}</h2>
        <p className="text-body-sm text-on-surface-variant tabular-nums" aria-live="polite">
          {resolvidas} de {etapas.length} etapas
          {situacao === "salvando" && " · Salvando…"}
          {situacao === "salvo" && " · Salvo"}
        </p>
      </div>

      {ultimo && (
        <p aria-live="polite" className="flex items-start gap-2 text-body-sm text-on-surface">
          <Plug size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
          <span className="min-w-0 break-words">
            {ultimo.agente}, {new Date(ultimo.criado_em).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}:{" "}
            {resumir(ultimo, etapas)}
          </span>
        </p>
      )}

      {situacao === "erro" && (
        <div role="alert" className="flex flex-wrap items-center gap-3 rounded-lg border border-error/30 p-3 text-body-sm text-on-surface">
          Não consegui salvar. Seu texto continua guardado neste aparelho.
          <button type="button" onClick={() => void salvarAgora()} className="font-semibold text-primary underline cursor-pointer">
            Tentar de novo
          </button>
        </div>
      )}

      {preparado && (
        <div className="flex flex-wrap items-center gap-2">
          <div role="group" aria-label="Como ver as etapas" className="inline-flex rounded-lg border border-outline p-0.5">
            {(["trilha", "quadro"] as const).map((v) => (
              <button
                key={v}
                type="button"
                aria-pressed={visao === v}
                onClick={() => trocarVisao(v)}
                className={`min-h-[36px] px-4 rounded-md text-label-sm font-medium cursor-pointer ${
                  visao === v ? "bg-primary text-on-primary" : "text-on-surface hover:bg-surface-container-high"
                }`}
              >
                {v === "trilha" ? "Trilha" : "Quadro"}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => abrir("etapas")}
            className="min-h-[36px] px-4 rounded-lg text-label-sm font-medium text-on-surface hover:bg-surface-container-high cursor-pointer"
          >
            Ajustar etapas
          </button>
          <button
            type="button"
            onClick={() => abrir("trabalho")}
            className="min-h-[36px] px-4 rounded-lg text-label-sm font-medium text-on-surface hover:bg-surface-container-high cursor-pointer"
          >
            Como vou trabalhar
          </button>
        </div>
      )}

      {preparado && visao === "quadro" ? (
        <QuadroVisual
          etapas={etapas.filter((e) => !PREPARO.includes(e.id))}
          respostas={respostas}
          aberta={etapa?.id}
          fase={fase}
          relatos={relatos}
          onAbrir={(id) => {
            setAvisoQuadro("");
            abrirDoQuadro(id);
          }}
          onMover={mover}
        />
      ) : (
        <TrilhaVisual etapas={comMinhaIA && !descoberta.trilha ? etapas.filter((e) => PREPARO.includes(e.id)) : etapas} respostas={respostas} relatos={relatos} atual={pendente?.id} aberta={etapa?.id} podeAbrir={podeAbrir} onAbrir={abrir} />
      )}

      <div ref={painel} tabIndex={-1} role="group" aria-label="Etapa aberta" className="space-y-5 scroll-mt-6 focus:outline-none">
      <p aria-live="polite" className="text-body-md font-medium text-on-surface empty:hidden">{avisoQuadro}</p>
      {guia && etapa && !PREPARO.includes(etapa.id) && (
        <details className="rounded-lg border border-outline-variant bg-surface p-4">
          <summary className="cursor-pointer text-label-lg font-medium text-on-surface">
            Consultar o guia do iniciante
          </summary>
          <div className="pt-4">
            <GuiaIniciantePainel guia={guia} escolhas={respostas.arquitetura?.campos} />
          </div>
        </details>
      )}

      {etapa?.id === "etapas" ? (
        <div className="rounded-lg border border-outline-variant bg-surface p-5 space-y-4">
          <div>
            <h3 className="text-title-lg font-semibold text-on-surface">{etapa.titulo}</h3>
            <p className="text-body-sm text-on-surface-variant">{etapa.objetivo}</p>
          </div>
          {comMinhaIA && !descoberta.trilha ? (
            <EsperandoPlano titulo={projeto.titulo} ferramenta={descoberta.trabalho!.ferramenta} onUsarBroto={() => setUsarBroto(true)} />
          ) : (
          <EtapasEditor
            comMinhaIA={comMinhaIA}
            projeto={projeto}
            respostas={respostas}
            fases={fase === "planejamento" ? ["planejamento", "execucao"] : ["execucao"]}
            onSalvar={(nova) => onSalvarDescoberta(projeto.id, nova)}
            onAtualizar={onAtualizar}
            onEtapasNovas={irAoPainel}
            salvarAntes={salvarAgora}
            textoSeguir={respostas.etapas?.situacao ? "Voltar ao projeto" : "Usar estas etapas"}
            onSeguir={() => (respostas.etapas?.situacao ? voltarAoProjeto() : fechar("concluida"))}
          />
          )}
        </div>
      ) : etapa?.id === "trabalho" ? (
        <div className="rounded-lg border border-outline-variant bg-surface p-5 space-y-4">
          <div>
            <h3 className="text-title-lg font-semibold text-on-surface">{etapa.titulo}</h3>
            <p className="text-body-sm text-on-surface-variant">{etapa.objetivo}</p>
          </div>
          <TrabalhoEtapa
            projeto={projeto}
            anterior={trabalhoAnterior}
            onSalvar={(trabalho) => onSalvarDescoberta(projeto.id, { ...projeto.descoberta, trabalho })}
            textoSeguir={respostas.trabalho?.situacao ? "Voltar ao projeto" : "Trabalhar assim"}
            onSeguir={() => (respostas.trabalho?.situacao ? voltarAoProjeto() : fechar("concluida"))}
          />
        </div>
      ) : etapa && etapa.fase !== fase ? (
        <EtapaResumo
          etapa={etapa}
          resposta={respostas[etapa.id]}
          campos={camposDaEtapa(etapa, descoberta)}
          futura={etapa.fase === "execucao"}
        >
          {tarefasAgora(etapa, respostas, relatos).length > 0 && (
            <ListaTarefas titulo="Tarefas desta etapa" tarefas={tarefasAgora(etapa, respostas, relatos)} />
          )}
          <RelatosEtapa relatos={relatos.filter((r) => r.etapa_id === etapa.id)} tarefas={etapa.tarefas} />
          {etapa.id === "ideia" && descoberta.escopo && (
            <p className="text-body-md text-on-surface">{descoberta.escopo.resumo}</p>
          )}
          {etapa.id === "guia" && guia && <GuiaIniciantePainel guia={guia} escolhas={respostas.arquitetura?.campos} />}
        </EtapaResumo>
      ) : etapa?.id === "ideia" ? (
        <div className="rounded-lg border border-outline-variant bg-surface p-5 space-y-4">
          <div>
            <h3 className="text-title-lg font-semibold text-on-surface">{etapa.titulo}</h3>
            <p className="text-body-sm text-on-surface-variant">{etapa.objetivo}</p>
          </div>
          <PalpitesEtapa
            projetoId={projeto.id}
            titulo={projeto.titulo}
            descoberta={projeto.descoberta}
            onAtualizar={onAtualizar}
            onMudar={(nova) => onSalvarDescoberta(projeto.id, nova)}
            onGuiaPronto={(novo, doEscopo) => {
              const base: RespostasGuia = novo
                ? respostasComGuiaNovo(atual.current, descoberta)
                : { ...atual.current, ideia: { situacao: "concluida" } };
              const { escopo } = projeto.descoberta;
              aplicar(doEscopo && escopo ? respostasDoEscopo(base, escopo) : base, "guia");
            }}
            onPalpitesNovos={() => aplicar({ ...respostasComGuiaNovo(atual.current, descoberta), ideia: {} })}
            onPerguntasNovas={irAoPainel}
            onPular={() =>
              aplicar({ ...atual.current, ideia: { situacao: "pulada" }, guia: { situacao: "pulada" } })
            }
          />
        </div>
      ) : etapa ? (
        <EtapaAberta
          key={etapa.id}
          etapa={etapa}
          projeto={projeto}
          respostas={respostas}
          relatos={relatos.filter((r) => r.etapa_id === etapa.id)}
          tarefas={tarefasAgora(etapa, respostas, relatos)}
          onMarcar={marcar}
          onReabrir={() => mover(etapa.id, "fazendo")}
          onPedirAjuste={pedirAjuste}
          onEscrever={escrever}
          onLink={(link) => alterar({ link })}
          onFechar={fechar}
          salvarAntes={salvarAgora}
        />
      ) : (
        <div className="rounded-lg border border-outline-variant bg-surface p-5 space-y-4">
          <p className="text-body-md text-on-surface">
            {fase === "planejamento"
              ? "Planejamento completo. O que você quer fazer com este projeto?"
              : "Todas as etapas foram concluídas. Falta só marcar como publicado."}
          </p>
          {acoesFinais(respostas)}
        </div>
      )}
      </div>
    </section>
  );
};

interface LinkCampoProps {
  id: string;
  pergunta: string;
  dica?: string;
  valor: string;
  onMudar: (valor: string) => void;
}

/** O erro só aparece depois que a pessoa sai do campo, para não acusar no meio da escrita. */
const LinkCampo: React.FC<LinkCampoProps> = ({ id, pergunta, dica, valor, onMudar }) => {
  const [saiu, setSaiu] = useState(Boolean(valor));
  const invalido = saiu && Boolean(valor.trim()) && !lerLink(valor);
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-label-lg font-medium text-on-surface">{pergunta}</label>
      <p id={`${id}-dica`} className="text-body-sm text-on-surface-variant">
        {dica} O Broto confere só o formato. Abra o link antes, para ver se funciona.
      </p>
      <input
        id={id}
        inputMode="url"
        autoComplete="off"
        maxLength={500}
        placeholder="https://"
        value={valor}
        onChange={(e) => onMudar(e.target.value)}
        onBlur={() => setSaiu(true)}
        aria-invalid={invalido}
        aria-describedby={`${id}-dica ${id}-erro`}
        className="w-full rounded-lg border border-outline bg-surface-container-lowest px-3 py-2 text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
      />
      <p id={`${id}-erro`} aria-live="polite" className="text-body-sm text-error empty:hidden">
        {invalido && "Este link não abre para outras pessoas. Cole o endereço completo, como https://meujogo.netlify.app."}
      </p>
    </div>
  );
};

interface EtapaAbertaProps {
  etapa: EtapaGuia;
  projeto: Projeto;
  respostas: RespostasGuia;
  relatos: Relato[];
  tarefas: TarefaAgora[];
  onMarcar: (tarefaId: string, feita: boolean) => void;
  onReabrir: () => void;
  onPedirAjuste: (texto: string) => void;
  onEscrever: (campo: string, valor: string) => void;
  onLink: (link: string) => void;
  onFechar: (situacao: "concluida" | "pulada") => void;
  salvarAntes: () => Promise<void>;
}

const EtapaAberta: React.FC<EtapaAbertaProps> = ({
  etapa,
  projeto,
  respostas,
  relatos,
  tarefas,
  onMarcar,
  onReabrir,
  onPedirAjuste,
  onEscrever,
  onLink,
  onFechar,
  salvarAntes,
}) => {
  const [ajuda, setAjuda] = useState<AjudaEtapa | null>(null);
  const [pedindo, setPedindo] = useState(false);
  const [erroIA, setErroIA] = useState<string | null>(null);
  const [copiado, setCopiado] = useState<"sim" | "erro" | null>(null);
  const faltam = camposFaltando(etapa, respostas, projeto.descoberta).length;
  const ehGuia = etapa.id === "guia";
  const feita = Boolean(respostas[etapa.id]?.situacao);
  const link = respostas[etapa.id]?.link ?? "";

  const pedirAjuda = async () => {
    setPedindo(true);
    setErroIA(null);
    try {
      await salvarAntes();
      setAjuda(await chamarGuia<AjudaEtapa>({ acao: "ajuda", projeto_id: projeto.id, etapa_id: etapa.id }));
    } catch (err) {
      setErroIA(getErrorMessage(err) ?? "A IA não respondeu.");
    } finally {
      setPedindo(false);
    }
  };

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(
        montarPrompt(
          { titulo: projeto.titulo, descricao: projeto.descricao, respostas, descoberta: projeto.descoberta },
          etapa
        )
      );
      setCopiado("sim");
    } catch {
      setCopiado("erro");
    }
  };

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] items-start">
      <div className="rounded-lg border border-outline-variant bg-surface p-5 space-y-5">
        <div>
          <h3 className="text-title-lg font-semibold text-on-surface">{etapa.titulo}</h3>
          <p className="text-body-sm text-on-surface-variant">{etapa.objetivo}</p>
          {etapa.motivo && (
            <p className="pt-2 text-body-sm text-on-surface">
              <span className="font-semibold">Neste projeto:</span> {etapa.motivo}
            </p>
          )}
        </div>

        <RelatosEtapa
          relatos={relatos}
          tarefas={tarefas}
          pedido={respostas[etapa.id]?.pedido}
          onPedirAjuste={respostas[etapa.id]?.andamento === "aval" || respostas[etapa.id]?.pela_ia ? onPedirAjuste : undefined}
        />

        {etapa.tarefas && etapa.tarefas.length > 0 && (
          <ListaTarefas titulo="Tarefas desta etapa" tarefas={tarefas} onMarcar={onMarcar} />
        )}

        {ehGuia &&
          (projeto.descoberta.guia ? (
            <GuiaIniciantePainel guia={projeto.descoberta.guia} escolhas={respostas.arquitetura?.campos} />
          ) : (
            <p className="text-body-md text-on-surface">
              Você pulou o guia. Para gerar um, volte em "Sua ideia" e peça os palpites.
            </p>
          ))}

        {camposDaEtapa(etapa, projeto.descoberta).map((campo) => {
          // As caixas de marcar já dizem o que funciona. Só aparece se houver texto guardado.
          if (campo.id === "feito" && etapa.tarefas?.length && !respostas[etapa.id]?.campos?.feito) return null;
          const id = `guia-${etapa.id}-${campo.id}`;
          if (campo.opcoes) {
            return (
              <EscolhaCampo
                key={campo.id}
                id={id}
                campo={campo}
                valor={respostas[etapa.id]?.campos?.[campo.id] ?? ""}
                onEscolher={(nome) => onEscrever(campo.id, nome)}
              />
            );
          }
          if (campo.link) {
            return (
              <LinkCampo
                key={campo.id}
                id={id}
                pergunta={campo.pergunta}
                dica={campo.dica}
                valor={respostas[etapa.id]?.campos?.[campo.id] ?? ""}
                onMudar={(valor) => onEscrever(campo.id, valor)}
              />
            );
          }
          // Tarefas que a própria pessoa escreveu: marcar aqui já responde a pergunta.
          if (campo.id === "feito" && !etapa.tarefas?.length && tarefas.length) {
            const linhas = (respostas[etapa.id]?.campos?.feito ?? "").split("\n");
            const ehTarefa = (l: string) => tarefas.some((t) => t.titulo === l);
            return (
              <div key={campo.id} className="space-y-4">
                <ListaTarefas titulo={campo.pergunta} tarefas={tarefas} onMarcar={onMarcar} ajuda="Para mudar a lista, abra a etapa Tarefas." />
                <div className="space-y-1.5">
                  <label htmlFor={id} className="block text-label-lg font-medium text-on-surface">
                    Mais alguma coisa já funciona? <span className="font-normal text-on-surface-variant">(opcional)</span>
                  </label>
                  <textarea
                    id={id}
                    rows={2}
                    maxLength={2000}
                    value={linhas.filter((l) => !ehTarefa(l)).join("\n")}
                    onChange={(e) => onEscrever(campo.id, [...linhas.filter(ehTarefa), ...(e.target.value ? [e.target.value] : [])].join("\n"))}
                    className="w-full rounded-lg border border-outline bg-surface-container-lowest px-3 py-2 text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>
              </div>
            );
          }
          return (
            <div key={campo.id} className="space-y-1.5">
              <label htmlFor={id} className="block text-label-lg font-medium text-on-surface">
                {campo.pergunta}
                {campo.opcional && <span className="font-normal text-on-surface-variant"> (opcional)</span>}
              </label>
              {campo.dica && (
                <p id={`${id}-dica`} className="text-body-sm text-on-surface-variant">
                  {campo.dica}
                </p>
              )}
              <textarea
                id={id}
                rows={3}
                maxLength={4000}
                aria-describedby={campo.dica ? `${id}-dica` : undefined}
                value={respostas[etapa.id]?.campos?.[campo.id] ?? ""}
                onChange={(e) => onEscrever(campo.id, e.target.value)}
                className="w-full rounded-lg border border-outline bg-surface-container-lowest px-3 py-2 text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
              />
            </div>
          );
        })}

        {!ehGuia && !etapa.campos.some((c) => c.link) && (
          <div className="space-y-1.5">
            <label htmlFor={`guia-${etapa.id}-link`} className="block text-label-lg font-medium text-on-surface">
              Link ou arquivo do que você fez <span className="font-normal text-on-surface-variant">(opcional)</span>
            </label>
            <input
              id={`guia-${etapa.id}-link`}
              maxLength={500}
              value={link}
              onChange={(e) => onLink(e.target.value)}
              className="w-full rounded-lg border border-outline bg-surface-container-lowest px-3 py-2 text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
            />
            {feita && link.trim() && <p className="text-body-sm"><LinkGerado link={link.trim()} /></p>}
          </div>
        )}

        {feita && !ehGuia && (
          <button type="button" onClick={onReabrir} className={botaoSecundario}>Reabrir etapa</button>
        )}

        {!feita && (
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={faltam > 0}
              onClick={() => onFechar("concluida")}
              className="min-h-[42px] px-5 rounded-lg bg-primary text-on-primary text-label-lg font-medium enabled:hover:opacity-90 enabled:cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {ehGuia
                ? "Li o guia, quero seguir"
                : respostas[etapa.id]?.andamento === "aval"
                  ? "Aprovar e concluir"
                  : "Concluir etapa"}
            </button>
            {etapa.pular && (
              <button
                type="button"
                onClick={() => onFechar("pulada")}
                className="min-h-[42px] px-4 rounded-lg text-label-lg font-medium text-on-surface hover:bg-surface-container-high cursor-pointer"
              >
                {etapa.pular}
              </button>
            )}
            {faltam > 0 && (
              <p className="text-body-sm text-on-surface-variant">
                {faltam === 1 ? "Falta 1 resposta." : `Faltam ${faltam} respostas.`}
              </p>
            )}
          </div>
        )}
      </div>

      <aside aria-label="Uso da IA nesta etapa" className="rounded-lg bg-surface-container p-5 space-y-4 border border-outline-variant">
        <h3 className="text-title-md font-semibold text-on-surface">A IA nesta etapa</h3>
        <dl className="space-y-3 text-body-sm">
          {[
            ["Você decide", etapa.voceDecide],
            ["A IA pode", etapa.iaPode],
            ["A IA não faz", etapa.iaNaoFaz],
          ].map(([termo, texto]) => (
            <div key={termo}>
              <dt className="font-semibold text-on-surface">{termo}</dt>
              <dd className="text-on-surface-variant">{texto}</dd>
            </div>
          ))}
        </dl>

        <AvisoIA />

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={pedindo}
            onClick={() => void pedirAjuda()}
            className="inline-flex items-center gap-2 min-h-[40px] px-4 rounded-lg bg-tertiary text-on-tertiary text-label-sm font-medium enabled:hover:opacity-90 enabled:cursor-pointer disabled:opacity-60"
          >
            {pedindo ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Sparkles size={16} aria-hidden="true" />}
            {pedindo ? "Pensando…" : "Me explica esta etapa"}
          </button>
          <button
            type="button"
            onClick={() => void copiar()}
            className="inline-flex items-center gap-2 min-h-[40px] px-4 rounded-lg border border-outline text-on-surface text-label-sm font-medium hover:bg-surface-container-high cursor-pointer"
          >
            <Copy size={16} aria-hidden="true" />
            Copiar prompt da etapa
          </button>
        </div>

        <div aria-live="polite" className="space-y-3 text-body-sm">
          {copiado === "sim" && <p className="text-on-surface">Prompt copiado. Cole na IA que você já usa.</p>}
          {copiado === "erro" && <p className="text-error">O navegador não deixou copiar. Tente de novo.</p>}
          {erroIA && <p className="text-error">{erroIA}</p>}
          {ajuda && (
            <div className="rounded-lg bg-surface border border-outline-variant p-4 space-y-3 text-on-surface">
              <p>{ajuda.explicacao}</p>
              <p><span className="font-semibold">Próximo passo:</span> {ajuda.passo}</p>
              {ajuda.alerta && <p><span className="font-semibold">Cuidado com o escopo:</span> {ajuda.alerta}</p>}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
};
