// Fonte única do guia de projetos: usada pela tela, pela função de IA e pelo MCP.
// Sem dependências, para funcionar no navegador, no Deno e nos testes.

export type FaseGuia = "planejamento" | "execucao";

export interface CampoGuia {
  id: string;
  pergunta: string;
  dica?: string;
  opcional?: boolean;
  /** Quando existe, a pessoa escolhe uma opção em vez de escrever. */
  opcoes?: OpcaoEscolha[];
  /** Só vale com um endereço que outra pessoa consiga abrir. */
  link?: boolean;
}

export interface OpcaoEscolha {
  nome: string;
  vantagem: string;
  dificuldade: string;
}

export interface SiteParecido {
  nome: string;
  /** O que ele tem em comum com o palpite. */
  parecido: string;
  /** Só existe quando o Broto abriu a página e confirmou. */
  endereco?: string;
}

export interface Palpite {
  titulo: string;
  resumo: string;
  area: string;
  referencia?: SiteParecido;
}

export interface FaixaDias {
  min: number;
  max: number;
}

export interface ConceitoGuia {
  nome: string;
  o_que_e: string;
  por_que: string;
  minimo: string;
  busca: string;
}

/** Cada parte do tipo de projeto traz os próprios conceitos, para nenhuma ficar sem explicação. */
export interface ParteGuia {
  nome: string;
  o_que_e: string;
  /** O que muda em relação a um projeto sem esta parte. */
  diferenca: string;
  conceitos: ConceitoGuia[];
}

export interface GuiaIniciante {
  /** Como a pessoa diz o tipo do projeto, por exemplo "Desenvolvimento web com processamento de áudio". */
  tipo: string;
  /** Respostas curtas para quando alguém perguntar sobre o projeto. */
  explicar: { que_projeto: string; como_funciona: string };
  /** O caminho da informação, da ação da pessoa até o resultado. */
  passos: string[];
  partes: ParteGuia[];
  tempo: { integral: FaixaDias; normal: FaixaDias };
  requisitos: { ram: string; espaco: string; materiais: string[] };
  escolhas: { pergunta: string; opcoes: OpcaoEscolha[] }[];
  primeiro_passo: string;
}

export interface PerguntaIdeia {
  pergunta: string;
  opcoes: string[];
}

/** Sem `respostas`, a rodada ainda está aberta. */
export interface Rodada {
  perguntas: PerguntaIdeia[];
  respostas?: string[];
}

export interface ItemEscopo {
  nome: string;
  descricao: string;
  /** Trecho do texto da pessoa que deu origem ao item. */
  trecho: string;
}

export interface SugestaoEscopo {
  nome: string;
  descricao: string;
  motivo: string;
}

export interface Escopo {
  resumo: string;
  problema: string;
  publico: string;
  funcionalidades: ItemEscopo[];
  fora: string[];
  decidir: string[];
  sugestoes: SugestaoEscopo[];
}

export interface Avaliacao {
  media: number;
  criterios: { id: string; nota: number; motivo: string }[];
  melhorias: string[];
  modelo: string;
}

export interface Descoberta {
  rodadas?: Rodada[];
  /** Títulos dos palpites que a pessoa recusou. */
  recusados?: string[];
  /** Tudo o que a pessoa escreveu em "Detalhar escopo". */
  texto?: string;
  escopo?: Escopo;
  avaliacao?: Avaliacao;
  palpites?: Palpite[];
  /** Vazio quando o guia veio do escopo, e não de um palpite. */
  escolhido?: number;
  guia?: GuiaIniciante;
  /** Etapas deste projeto. Vazio = etapas padrão. */
  trilha?: Trilha;
  trabalho?: Trabalho;
}

export interface EtapaGuia {
  id: string;
  fase: FaseGuia;
  titulo: string;
  objetivo: string;
  voceDecide: string;
  iaPode: string;
  iaNaoFaz: string;
  campos: CampoGuia[];
  /** Presente só nas etapas que podem ser puladas. */
  pular?: string;
  /** Pode sair da trilha, conforme o projeto. */
  opcional?: boolean;
  /** Por que a etapa está neste projeto. */
  motivo?: string;
  /** Tarefas enviadas pela IA conectada. */
  tarefas?: Tarefa[];
}

export interface Tarefa {
  id: string;
  titulo: string;
}

export interface RespostaEtapa {
  campos?: Record<string, string>;
  situacao?: "concluida" | "pulada";
  /** Coluna do quadro enquanto a etapa está aberta. Vazio = A fazer. */
  andamento?: "fazendo" | "aval";
  /** Link ou caminho do que a etapa gerou. */
  link?: string;
  /** Última atualização, em ISO. */
  em?: string;
  /** Último relato da IA que a pessoa já tinha quando mudou a etapa. */
  relato_visto?: string;
  /** O que a pessoa pediu para a IA mudar. */
  pedido?: string;
  /** Tarefas que a pessoa marcou. `visto`: último aviso da IA sobre a tarefa naquele momento. */
  tarefas?: Record<string, { feita: boolean; visto?: string }>;
  /** Só para mostrar: quem concluiu foi a IA. */
  pela_ia?: boolean;
}
export type RespostasGuia = Record<string, RespostaEtapa>;

export const ETAPAS_GUIA: readonly EtapaGuia[] = [
  {
    id: "ideia",
    fase: "planejamento",
    titulo: "Sua ideia",
    objetivo: "Descobrir o que você quer construir.",
    voceDecide: "Qual palpite ou escopo parece mais com o que você imaginou.",
    iaPode: "Fazer perguntas, dar palpites e organizar o que você escreveu.",
    iaNaoFaz: "Escolher por você nem inventar funcionalidade.",
    campos: [],
  },
  {
    id: "guia",
    fase: "planejamento",
    titulo: "Guia do iniciante",
    objetivo: "Entender que projeto é este e conseguir explicar com as suas palavras.",
    voceDecide: "Se faz sentido seguir com o tempo e os materiais que você tem.",
    iaPode: "Explicar o básico e estimar tempo e requisitos.",
    iaNaoFaz: "Construir o projeto. As estimativas podem errar.",
    campos: [],
  },
  {
    id: "trabalho",
    fase: "planejamento",
    titulo: "Como você vai trabalhar",
    objetivo: "Escolher quem ajuda na construção e como.",
    voceDecide: "Se usa uma IA, qual delas e quanto ela faz.",
    iaPode: "Ler o projeto e marcar o que concluiu, se você conectar.",
    iaNaoFaz: "Publicar. Quem cola o link e encerra o projeto é você.",
    campos: [],
  },
  {
    id: "etapas",
    fase: "planejamento",
    titulo: "Suas etapas",
    objetivo: "Montar o caminho deste projeto, do planejamento à publicação.",
    voceDecide: "Quais etapas ficam, quais saem e em que ordem.",
    iaPode: "Sugerir etapas para o seu projeto e dizer o motivo de cada uma.",
    iaNaoFaz: "Criar funcionalidade que você não pediu.",
    campos: [],
  },
  {
    id: "referencias",
    fase: "planejamento",
    titulo: "Referências",
    objetivo: "Ver o que já existe antes de criar do zero.",
    voceDecide: "O que vale aproveitar e o que você faria diferente.",
    iaPode: "Buscar projetos parecidos e resumir, com o link de cada um.",
    iaNaoFaz: "Escolher por você nem citar projeto sem link.",
    campos: [
      { id: "parecidos", pergunta: "O que já existe parecido?", dica: "De 1 a 3 links bastam." },
      { id: "diferente", pergunta: "O que o seu vai fazer diferente?" },
    ],
  },
  {
    id: "alinhamento",
    fase: "planejamento",
    titulo: "Escopo",
    objetivo: "Definir o tamanho do projeto e onde ele termina.",
    voceDecide: "O problema, a menor versão útil e o que fica de fora.",
    iaPode: "Fazer uma pergunta por vez e apontar o que está vago.",
    iaNaoFaz: "Acrescentar funcionalidade que você não pediu.",
    campos: [
      { id: "problema", pergunta: "Que problema resolve, e para quem?" },
      { id: "menor_versao", pergunta: "Qual é a menor versão que já ajuda essa pessoa?" },
      { id: "fora", pergunta: "O que fica de fora desta versão?", dica: "Pelo menos uma coisa." },
      { id: "risco", pergunta: "O que pode impedir você de terminar?" },
    ],
  },
  {
    id: "visual",
    fase: "planejamento",
    titulo: "Identidade visual",
    objetivo: "Decidir a aparência uma vez, para não redesenhar durante o código.",
    voceDecide: "Cores, fonte e a sensação que a tela passa.",
    iaPode: "Mostrar opções e conferir contraste e acessibilidade.",
    iaNaoFaz: "Começar a programar a tela.",
    campos: [{ id: "decisoes", pergunta: "Quais cores, fonte e referências você escolheu?" }],
    pular: "Meu projeto não tem tela",
    opcional: true,
  },
  {
    id: "arquitetura",
    fase: "planejamento",
    titulo: "Arquitetura",
    objetivo: "Escolher as tecnologias e saber o motivo de cada uma.",
    voceDecide: "Cada tecnologia, sabendo a vantagem e a dificuldade.",
    iaPode: "Comparar até 3 opções, com vantagens e custos.",
    iaNaoFaz: "Decidir a tecnologia por você.",
    campos: [{ id: "stack", pergunta: "Quais tecnologias vai usar, e por que cada uma?" }],
    pular: "Já sei a stack, quero pular",
    opcional: true,
  },
  {
    id: "tarefas",
    fase: "planejamento",
    titulo: "Tarefas",
    objetivo: "Dividir o projeto em partes que cabem num dia.",
    voceDecide: "A ordem e o que significa estar pronto.",
    iaPode: "Quebrar uma tarefa grande em partes menores.",
    iaNaoFaz: "Criar tarefa fora do escopo que você definiu.",
    campos: [
      { id: "lista", pergunta: "Quais são as tarefas, em ordem?", dica: "Uma por linha." },
      { id: "pronto", pergunta: "Como você vai saber que o projeto está pronto?" },
    ],
  },
  {
    id: "construcao",
    fase: "execucao",
    titulo: "Construção",
    objetivo: "Fazer uma tarefa por vez e entender o que foi feito.",
    voceDecide: "Qual tarefa vem agora e se o código entra no projeto.",
    iaPode: "Explicar, sugerir e escrever o código de uma tarefa por vez.",
    iaNaoFaz: "Mexer em outra tarefa ou refatorar o que não foi pedido.",
    campos: [
      { id: "feito", pergunta: "Quais tarefas já funcionam?" },
      {
        id: "explico",
        pergunta: "Com suas palavras: como funciona a parte mais difícil?",
        dica: "Peça uma explicação à IA quando quiser.",
        opcional: true,
      },
    ],
  },
  {
    id: "revisao",
    fase: "execucao",
    titulo: "Revisão",
    objetivo: "Encontrar problemas antes de quem vai usar.",
    voceDecide: "O que corrigir agora e o que fica para depois.",
    iaPode: "Revisar sem saber como foi feito. Prefira uma IA diferente da que ajudou.",
    iaNaoFaz: "Dizer que testou sem ter testado.",
    campos: [
      { id: "testei", pergunta: "O que você testou com as próprias mãos?" },
      { id: "corrigir", pergunta: "O que a revisão apontou e o que você corrigiu?" },
    ],
  },
  {
    id: "fechamento",
    fase: "execucao",
    titulo: "Publicação",
    objetivo: "Entregar e guardar o que você aprendeu.",
    voceDecide: "Que esta versão está pronta, mesmo sem estar perfeita.",
    iaPode: "Ajudar a escrever o README e a descrição do projeto.",
    iaNaoFaz: "Sugerir funcionalidade nova. Ela entra como ideia, em Ideias.",
    campos: [
      { id: "onde", pergunta: "Onde o projeto foi publicado?", dica: "Cole o link do site ou do repositório.", link: true },
      { id: "aprendi", pergunta: "O que você sabe fazer agora que não sabia antes?" },
    ],
  },
];

/** Vêm antes da trilha, sempre nesta ordem. */
export const PREPARO: readonly string[] = ["ideia", "guia", "trabalho", "etapas"];
/** Etapas do Broto que entram na trilha de cada projeto. */
export const CATALOGO = ETAPAS_GUIA.filter((e) => !PREPARO.includes(e.id));

export interface EtapaExtra {
  fase: FaseGuia;
  titulo: string;
  objetivo: string;
  pronto_quando: string;
  origem: "ia" | "pessoa";
}
export interface ItemTrilha {
  id: string;
  motivo?: string;
  /** Só nas etapas criadas para este projeto. */
  extra?: EtapaExtra;
  tarefas?: Tarefa[];
}
export interface Trilha {
  itens: ItemTrilha[];
  /** Etapas opcionais que não entraram, com o motivo. */
  fora: { id: string; motivo: string }[];
}

export const trilhaPadrao = (): Trilha => ({ itens: CATALOGO.map(({ id }) => ({ id })), fora: [] });

const etapaDoItem = ({ id, motivo, extra, tarefas }: ItemTrilha): EtapaGuia[] => {
  if (!extra) return CATALOGO.filter((e) => e.id === id).map((e) => ({ ...e, motivo, tarefas }));
  return [
    {
      id,
      motivo,
      tarefas,
      fase: extra.fase,
      titulo: extra.titulo,
      objetivo: extra.objetivo,
      voceDecide: "Se o resultado já é suficiente para seguir.",
      iaPode: "Explicar o assunto e sugerir um caminho curto para esta etapa.",
      iaNaoFaz: "Aumentar o escopo do projeto.",
      campos: [
        { id: "feito", pergunta: "O que você fez e o que descobriu?", dica: `Pronta quando: ${extra.pronto_quando}` },
      ],
      pular: "Não preciso mais desta etapa",
      opcional: true,
    },
  ];
};

/** Todas as etapas do projeto, em ordem. Sem trilha própria, valem as etapas padrão. */
export function etapasDoProjeto(descoberta: Descoberta): EtapaGuia[] {
  const etapas = [
    ...ETAPAS_GUIA.filter((e) => PREPARO.includes(e.id)),
    ...(descoberta.trilha ?? trilhaPadrao()).itens.flatMap(etapaDoItem),
  ];
  return [...etapas.filter((e) => e.fase === "planejamento"), ...etapas.filter((e) => e.fase === "execucao")];
}

export const etapasDaFase = (fase: FaseGuia, descoberta: Descoberta) =>
  etapasDoProjeto(descoberta).filter((e) => e.fase === fase);

const faseDoItem = (item: ItemTrilha) => etapaDoItem(item)[0]?.fase;

/** Troca de lugar com a vizinha da mesma fase. Direção: -1 sobe, 1 desce. */
export function moverNaTrilha(trilha: Trilha, id: string, direcao: -1 | 1): Trilha {
  const itens = [...trilha.itens];
  const de = itens.findIndex((i) => i.id === id);
  if (de < 0) return trilha;
  let para = de + direcao;
  while (itens[para] && faseDoItem(itens[para]) !== faseDoItem(itens[de])) para += direcao;
  if (!itens[para]) return trilha;
  [itens[de], itens[para]] = [itens[para], itens[de]];
  return { ...trilha, itens };
}

/** Etapa fixa não sai. A opcional do Broto pode voltar depois. */
export function tirarDaTrilha(trilha: Trilha, id: string): Trilha {
  const item = trilha.itens.find((i) => i.id === id);
  if (!item || !etapaDoItem(item)[0]?.opcional) return trilha;
  return {
    itens: trilha.itens.filter((i) => i.id !== id),
    fora: item.extra ? trilha.fora : [...trilha.fora, { id, motivo: "Você tirou esta etapa." }],
  };
}

const antesDe = (itens: ItemTrilha[], ancora: string, novo: ItemTrilha) => {
  const i = itens.findIndex((x) => x.id === ancora);
  return i < 0 ? [...itens, novo] : [...itens.slice(0, i), novo, ...itens.slice(i)];
};

/** Devolve uma etapa do Broto ao lugar de costume. */
export function incluirNaTrilha(trilha: Trilha, id: string): Trilha {
  if (trilha.itens.some((i) => i.id === id) || !CATALOGO.some((e) => e.id === id)) return trilha;
  const depois = CATALOGO.slice(CATALOGO.findIndex((e) => e.id === id) + 1);
  const ancora = depois.find((e) => trilha.itens.some((i) => i.id === e.id))?.id ?? "";
  return { itens: antesDe(trilha.itens, ancora, { id }), fora: trilha.fora.filter((f) => f.id !== id) };
}

const novoId = () => `extra_${crypto.randomUUID().slice(0, 8)}`;
export const MAX_EXTRAS = 8;

/** Entra antes da última etapa do Broto na fase: Tarefas ou Publicação. */
const incluirItemExtra = (trilha: Trilha, item: ItemTrilha & { extra: EtapaExtra }): Trilha => ({
  ...trilha,
  itens: antesDe(trilha.itens, item.extra.fase === "planejamento" ? "tarefas" : "fechamento", item),
});

export function criarEtapa(trilha: Trilha, titulo: string, pronto_quando: string, fase: FaseGuia): Trilha {
  if (trilha.itens.filter((i) => i.extra).length >= MAX_EXTRAS) return trilha;
  return incluirItemExtra(trilha, {
    id: novoId(),
    motivo: "Você criou esta etapa.",
    extra: { fase, titulo, objetivo: pronto_quando, pronto_quando, origem: "pessoa" },
  });
}

export const temConteudo = (r?: RespostaEtapa) =>
  Boolean(r?.situacao || r?.link?.trim() || Object.values(r?.campos ?? {}).some((c) => c.trim()));

export type Coluna = "fazer" | "fazendo" | "aval" | "feito";
export const COLUNAS: readonly { id: Coluna; nome: string }[] = [
  { id: "fazer", nome: "A fazer" },
  { id: "fazendo", nome: "Fazendo" },
  { id: "aval", nome: "Esperando meu aval" },
  { id: "feito", nome: "Feito" },
];
export const colunaDa = (r?: RespostaEtapa): Coluna => (r?.situacao ? "feito" : r?.andamento ?? "fazer");

/**
 * Muda só a posição no quadro. As respostas da etapa continuam.
 * `relatoVisto`: o relato mais recente da IA. A escolha da pessoa vale até chegar outro.
 */
export function moverEtapa(
  respostas: RespostasGuia,
  id: string,
  coluna: Coluna,
  em: string,
  relatoVisto?: string
): RespostasGuia {
  const nova: RespostaEtapa = { ...respostas[id], em };
  delete nova.situacao;
  delete nova.andamento;
  delete nova.pedido;
  if (relatoVisto) nova.relato_visto = relatoVisto;
  if (coluna === "feito") nova.situacao = "concluida";
  else if (coluna !== "fazer") nova.andamento = coluna;
  return { ...respostas, [id]: nova };
}

export const etapaResolvida = (respostas: RespostasGuia, id: string) =>
  Boolean(respostas[id]?.situacao);

/** Aviso da IA conectada sobre uma etapa. Só o MCP grava. */
export interface Relato {
  id: string;
  etapa_id: string;
  /** Vazio = o aviso é da etapa inteira. */
  tarefa_id?: string | null;
  situacao: "fazendo" | "aval" | "feito";
  resumo: string;
  /** Como a IA conferiu. */
  teste?: string | null;
  link: string | null;
  agente: string;
  criado_em: string;
}

/** Sem `tarefaId`, vale qualquer aviso da etapa, inclusive os das tarefas dela. */
export const ultimoRelato = (relatos: Relato[], etapaId: string, tarefaId?: string): Relato | undefined =>
  relatos
    .filter((r) => r.etapa_id === etapaId && (!tarefaId || r.tarefa_id === tarefaId))
    .reduce<Relato | undefined>((a, b) => {
      const depois = a ? Date.parse(b.criado_em) - Date.parse(a.criado_em) : 1;
      // No mesmo instante, vale o aviso da etapa: ele vem logo depois do da última tarefa.
      return depois > 0 || (depois === 0 && !b.tarefa_id) ? b : a;
    }, undefined);

/**
 * Junta o que a pessoa marcou com o que a IA avisou. Só para mostrar: não gravar.
 * A IA conclui etapas. Se a pessoa reabre, vale a pessoa até chegar outro aviso.
 * Etapa feita não reabre pela IA, e relato já visto não desfaz a escolha da pessoa.
 */
export function comRelatos(respostas: RespostasGuia, relatos: Relato[]): RespostasGuia {
  const juntas = { ...respostas };
  for (const id of new Set(relatos.map((r) => r.etapa_id))) {
    const r = ultimoRelato(relatos, id)!;
    const atual = respostas[id];
    if (atual?.situacao || atual?.relato_visto === r.id) continue;
    const base = { ...atual, em: r.criado_em, pedido: undefined };
    juntas[id] =
      r.situacao === "feito" && !r.tarefa_id
        ? { ...base, andamento: undefined, situacao: "concluida", pela_ia: true }
        : { ...base, andamento: r.situacao === "aval" ? "aval" : "fazendo" };
  }
  return juntas;
}

/** O nome da tarefa vira o id: a mesma linha é sempre a mesma tarefa. */
const idDaTarefa = (titulo: string) => {
  let h = 2166136261;
  for (const c of normalizar(titulo) || titulo) h = Math.imul(h ^ c.codePointAt(0)!, 16777619);
  return `t_${(h >>> 0).toString(36)}`;
};

/** As tarefas da IA ou, na Construção, as linhas que a pessoa escreveu em Tarefas. */
export const tarefasDaEtapa = (etapa: EtapaGuia, respostas: RespostasGuia): Tarefa[] =>
  etapa.tarefas?.length
    ? etapa.tarefas
    : etapa.id === "construcao"
      ? linhasDeTarefas(respostas.tarefas?.campos?.lista).map((titulo) => ({ id: idDaTarefa(titulo), titulo }))
      : [];

export interface TarefaAgora extends Tarefa {
  situacao: "falta" | "fazendo" | "feita";
  relato?: Relato;
}

/** Vale o que veio por último: a marca da pessoa ou o aviso da IA. */
export function tarefasAgora(etapa: EtapaGuia, respostas: RespostasGuia, relatos: Relato[]): TarefaAgora[] {
  const resposta = respostas[etapa.id];
  const linhas = resposta?.campos?.feito?.split("\n") ?? [];
  return tarefasDaEtapa(etapa, respostas).map((t) => {
    const relato = ultimoRelato(relatos, etapa.id, t.id);
    const marca = resposta?.tarefas?.[t.id];
    if (relato && marca?.visto !== relato.id) {
      return { ...t, relato, situacao: relato.situacao === "feito" ? "feita" : "fazendo" };
    }
    const feita = marca ? marca.feita : !etapa.tarefas?.length && linhas.includes(t.titulo);
    return { ...t, relato, situacao: feita ? "feita" : "falta" };
  });
}

/** A pessoa marca ou desmarca uma tarefa. Nas linhas escritas por ela, a resposta da etapa acompanha. */
export function marcarTarefa(
  etapa: EtapaGuia,
  respostas: RespostasGuia,
  relatos: Relato[],
  tarefaId: string,
  feita: boolean
): RespostaEtapa {
  const atual = respostas[etapa.id] ?? {};
  const visto = ultimoRelato(relatos, etapa.id, tarefaId)?.id;
  const nova = { ...atual, tarefas: { ...atual.tarefas, [tarefaId]: { feita, ...(visto ? { visto } : {}) } } };
  if (etapa.tarefas?.length) return nova;
  const agora = tarefasAgora(etapa, { ...respostas, [etapa.id]: nova }, relatos);
  const resto = (atual.campos?.feito ?? "").split("\n").filter((l) => l && !agora.some((t) => t.titulo === l));
  const feito = [...agora.filter((t) => t.situacao === "feita").map((t) => t.titulo), ...resto].join("\n");
  return { ...nova, campos: { ...atual.campos, feito } };
}

export type QuemDefine = "broto" | "ia";

export const FERRAMENTAS = [
  { id: "openbot", nome: "OpenBot" },
  { id: "claude", nome: "Claude Code" },
  { id: "codex", nome: "Codex" },
  { id: "antigravity", nome: "Antigravity" },
  { id: "outra", nome: "Outra IA" },
  { id: "nenhuma", nome: "Nenhuma IA" },
] as const;
export type Ferramenta = (typeof FERRAMENTAS)[number]["id"];

export const MODOS = [
  {
    id: "juntos",
    nome: "Fazemos juntos",
    descricao: "Uma tarefa por vez. A IA mostra o que vai fazer antes de fazer.",
    regra: "Uma tarefa por vez. Antes de cada mudança, diga o que vai fazer e espere eu concordar. Depois, explique o que mudou.",
  },
  {
    id: "ia",
    nome: "A IA faz, eu acompanho",
    descricao: "A IA segue as tarefas e marca cada uma no Broto. Você confere e pode reabrir.",
    regra: "Siga as tarefas na ordem e teste cada uma antes de marcar como feita. Explique o que fez em linguagem simples. Pare só quando precisar de uma decisão minha.",
  },
] as const;
export type Modo = (typeof MODOS)[number]["id"];

export interface Trabalho {
  ferramenta: Ferramenta;
  /** Vazio quando a pessoa não usa IA. */
  modo?: Modo;
}
/** Um modo que saiu da lista conta como não escolhido. */
export const modoDe = (t?: Partial<Trabalho>) => MODOS.find((m) => m.id === t?.modo);

/** Preparo primeiro, depois o que está em "Fazendo", depois a ordem da trilha. Null quando a fase terminou. */
export function etapaAtual(respostas: RespostasGuia, fase: FaseGuia, descoberta: Descoberta): EtapaGuia | null {
  const abertas = etapasDaFase(fase, descoberta).filter((e) => !etapaResolvida(respostas, e.id));
  return (
    abertas.find((e) => PREPARO.includes(e.id)) ??
    abertas.find((e) => respostas[e.id]?.andamento === "fazendo") ??
    abertas[0] ??
    null
  );
}

/** Em "Arquitetura", as perguntas vêm do guia do iniciante. */
export function camposDaEtapa(etapa: EtapaGuia, descoberta: Descoberta): CampoGuia[] {
  if (etapa.id !== "arquitetura" || !descoberta.guia) {
    // Com tarefas para marcar, escrever o que foi feito deixa de ser obrigatório.
    return etapa.tarefas?.length ? etapa.campos.map((c) => (c.id === "feito" ? { ...c, opcional: true } : c)) : etapa.campos;
  }
  return [
    ...descoberta.guia.escolhas.map((e, i) => ({ id: `escolha_${i}`, pergunta: e.pergunta, opcoes: e.opcoes })),
    { id: "motivo", pergunta: "Quer anotar o motivo das escolhas?", opcional: true },
  ];
}

/**
 * Endereço de um projeto publicado, ou null. Confere só o formato: não abre o site.
 * Endereço do próprio computador não conta, porque só a pessoa consegue abrir.
 */
export function lerLink(texto = ""): string | null {
  const t = texto.trim();
  const achado = /https?:\/\/\S+/i.exec(t)?.[0].replace(/[.,;:!?)\]]+$/, "") ?? (/^[^\s:@]+\.[^\s:@]+$/.test(t) ? `https://${t}` : "");
  try {
    const url = new URL(achado);
    const nome = url.hostname;
    const publico = /^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z][a-z0-9-]+$/i.test(nome) && !/\.(local|localhost|internal)$/i.test(nome);
    return publico && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

/** Link da etapa Publicação. Sem ele, o projeto não vai para Publicados. */
export const linkPublicado = (respostas: RespostasGuia) => lerLink(respostas.fechamento?.campos?.onde);

export const camposFaltando = (etapa: EtapaGuia, respostas: RespostasGuia, descoberta: Descoberta) =>
  camposDaEtapa(etapa, descoberta).filter((c) => {
    const valor = respostas[etapa.id]?.campos?.[c.id]?.trim();
    return !c.opcional && (c.link ? !lerLink(valor) : !valor);
  });

/** Guia novo: as escolhas antigas não valem mais; os outros textos ficam para revisão. */
export function respostasComGuiaNovo(respostas: RespostasGuia, descoberta: Descoberta): RespostasGuia {
  const novas: RespostasGuia = { ...respostas, ideia: { situacao: "concluida" } };
  for (const e of etapasDaFase("planejamento", descoberta)) {
    if (e.id === "ideia" || e.id === "trabalho") continue;
    const { campos, link, relato_visto } = respostas[e.id] ?? {};
    novas[e.id] = {
      ...(e.id === "arquitetura" ? {} : { campos, link }),
      // Sem isto, um aviso antigo da IA voltaria a mover a etapa.
      ...(relato_visto ? { relato_visto } : {}),
    };
  }
  return novas;
}

/** Leva o escopo detalhado para a etapa Escopo, sem trocar o que a pessoa já escreveu. */
export function respostasDoEscopo(respostas: RespostasGuia, escopo: Escopo): RespostasGuia {
  const atuais = respostas.alinhamento?.campos ?? {};
  const doEscopo: Record<string, string> = {
    problema: [escopo.problema, escopo.publico && `Para: ${escopo.publico}`].filter(Boolean).join("\n"),
    menor_versao: escopo.funcionalidades.map((f) => `${f.nome}: ${f.descricao}`).join("\n"),
    fora: escopo.fora.join("\n"),
  };
  const campos = { ...atuais };
  for (const [id, valor] of Object.entries(doEscopo)) {
    if (!campos[id]?.trim() && valor) campos[id] = valor.slice(0, 4000);
  }
  return { ...respostas, alinhamento: { ...respostas.alinhamento, campos } };
}

/** Aceitar uma sugestão também a escreve no texto, para ela não sumir se o escopo for refeito. */
export function aceitarSugestao(d: Descoberta, indice: number): Descoberta {
  const s = d.escopo?.sugestoes[indice];
  if (!d.escopo || !s) return d;
  const trecho = `Também quero: ${s.nome}. ${s.descricao}`;
  return {
    ...d,
    texto: `${d.texto ?? ""}\n${trecho}`.trim(),
    avaliacao: undefined,
    escopo: {
      ...d.escopo,
      funcionalidades: [...d.escopo.funcionalidades, { nome: s.nome, descricao: s.descricao, trecho }],
      sugestoes: d.escopo.sugestoes.filter((_, i) => i !== indice),
    },
  };
}

export const recusarSugestao = (d: Descoberta, indice: number): Descoberta =>
  d.escopo
    ? { ...d, escopo: { ...d.escopo, sugestoes: d.escopo.sugestoes.filter((_, i) => i !== indice) } }
    : d;

export const CRITERIOS_ESCOPO = [
  { id: "clareza", nome: "Clareza", pergunta: "Dá para entender o que o projeto faz e para quem?" },
  { id: "limites", nome: "Limites", pergunta: "Está claro o que entra e o que fica de fora?" },
  { id: "tamanho", nome: "Tamanho", pergunta: "A primeira versão é pequena o bastante para um iniciante terminar?" },
  { id: "viabilidade", nome: "Viabilidade", pergunta: "Dá para construir com o que está descrito?" },
] as const;

/** Só o escopo pronto. É tudo o que a IA avaliadora recebe. */
export function textoDoEscopo(e: Escopo): string {
  const lista = (itens: string[]) => (itens.length ? itens.map((i) => `- ${i}`).join("\n") : "- Não definido");
  return [
    `Resumo: ${e.resumo}`,
    `Problema: ${e.problema || "Não definido"}`,
    `Público: ${e.publico || "Não definido"}`,
    `Funcionalidades:\n${lista(e.funcionalidades.map((f) => `${f.nome}: ${f.descricao}`))}`,
    `Fora desta versão:\n${lista(e.fora)}`,
    `Falta decidir:\n${lista(e.decidir)}`,
  ].join("\n");
}

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => {
  if (!v || typeof v !== "object" || Array.isArray(v)) throw new Error("objeto esperado");
  return v as Obj;
};
const txt = (v: unknown, max = 600): string => {
  if (typeof v !== "string" || !v.trim()) throw new Error("texto esperado");
  return v.trim().slice(0, max);
};
const lista = <T>(v: unknown, min: number, max: number, item: (x: unknown) => T): T[] => {
  if (!Array.isArray(v) || v.length < min) throw new Error("lista curta");
  return v.slice(0, max).map(item);
};
const faixa = (v: unknown): FaixaDias => {
  const { min, max } = obj(v);
  if (typeof min !== "number" || typeof max !== "number" || !(min >= 1) || !(max >= min) || max > 1000) {
    throw new Error("faixa de dias inválida");
  }
  return { min: Math.round(min), max: Math.round(max) };
};

/** Confere a resposta da IA. Lança erro se o formato não servir. */
export const validarPalpites = (v: unknown): Palpite[] =>
  lista(obj(v).palpites, 2, 4, (x) => {
    const p = obj(x);
    const r = p.referencia && typeof p.referencia === "object" ? obj(p.referencia) : {};
    const nome = opcional(r.nome, 80);
    const parecido = opcional(r.parecido, 300);
    const endereco = opcional(r.endereco, 300);
    return {
      titulo: txt(p.titulo, 120),
      resumo: txt(p.resumo),
      area: txt(p.area, 120),
      ...(nome && parecido ? { referencia: { nome, parecido, ...(endereco ? { endereco } : {}) } } : {}),
    };
  });

export const validarPerguntas = (v: unknown): PerguntaIdeia[] =>
  lista(obj(v).perguntas, 3, 3, (x) => {
    const p = obj(x);
    // "Não sei" e "Outra" já existem na tela.
    const opcoes = lista(p.opcoes, 2, 6, (o) => txt(o, 120)).filter((o) => !/^(não sei|nao sei|outr[ao])/i.test(o));
    if (opcoes.length < 2) throw new Error("opções insuficientes");
    return { pergunta: txt(p.pergunta, 200), opcoes: opcoes.slice(0, 4) };
  });

export const normalizar = (t: string) =>
  t
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

const NEGACAO = /^(nao|nem|nunca|sem)$/;

/** Maior sequência de palavras em comum, na mesma ordem. */
function emComum(a: string[], b: string[]): number {
  let linha = new Array<number>(b.length + 1).fill(0);
  for (const x of a) {
    const nova = [0];
    b.forEach((y, j) => nova.push(x === y ? linha[j] + 1 : Math.max(linha[j + 1], nova[j])));
    linha = nova;
  }
  return linha[b.length];
}

/**
 * Procura no texto da pessoa o trecho citado pela IA e devolve as palavras dela.
 * Ignora acento, maiúscula e pontuação. Em trechos de 5 palavras ou mais, aceita
 * até 20% de diferença, porque a IA corrige a fala transcrita ("eles gera" vira
 * "ele gera"). Uma negação nunca pode sobrar nem faltar.
 */
export function acharTrecho(trecho: string, texto: string): string | null {
  const alvo = normalizar(trecho).split(" ");
  if (alvo.join("").length < 3) return null;
  const originais = texto.split(/\s+/).filter(Boolean);
  const palavras = originais.flatMap((o, i) =>
    normalizar(o)
      .split(" ")
      .filter(Boolean)
      .map((p) => ({ p, i }))
  );
  const negacoes = (ps: string[]) => ps.filter((p) => NEGACAO.test(p)).length;
  const minimo = alvo.length >= 5 ? Math.ceil(alvo.length * 0.8) : alvo.length;
  let melhor = { iguais: 0, inicio: -1 };
  for (let i = 0; i + alvo.length <= palavras.length; i++) {
    const janela = palavras.slice(i, i + alvo.length).map(({ p }) => p);
    if (negacoes(janela) !== negacoes(alvo)) continue;
    const iguais = emComum(alvo, janela);
    if (iguais >= minimo && iguais > melhor.iguais) melhor = { iguais, inicio: i };
  }
  if (melhor.inicio < 0) return null;
  const [de, ate] = [palavras[melhor.inicio].i, palavras[melhor.inicio + alvo.length - 1].i];
  return originais.slice(de, ate + 1).join(" ").replace(/[.,;:]+$/, "");
}

const opcional = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/**
 * A IA só escolhe entre usar ou não as etapas opcionais e sugere até 3 novas.
 * As fixas entram sempre. `manter`: etapas que a pessoa criou ou já preencheu.
 */
export function validarTrilha(v: unknown, manter: ItemTrilha[] = []): Trilha {
  const bruto = obj(v);
  const sobre = new Map(lista(bruto.etapas, 1, 20, obj).map((e) => [e.id, e]));
  let trilha: Trilha = { itens: [], fora: [] };
  for (const { id, opcional: podeSair } of CATALOGO) {
    const e = sobre.get(id);
    const motivo = opcional(e?.motivo, 300);
    if (podeSair && e?.usar === false) trilha.fora.push({ id, motivo: motivo || "A IA não viu necessidade." });
    else trilha.itens.push(motivo ? { id, motivo } : { id });
  }
  const usados = new Set([...CATALOGO.map((e) => e.titulo), ...manter.map((i) => i.extra?.titulo ?? "")].map(normalizar));
  for (const x of lista(bruto.extras, 0, 3, obj)) {
    const titulo = txt(x.titulo, 60);
    if (usados.has(normalizar(titulo))) continue;
    usados.add(normalizar(titulo));
    const ancora = CATALOGO.find((e) => e.id === x.antes_de) ?? CATALOGO.find((e) => e.id === "tarefas")!;
    const item: ItemTrilha = {
      id: novoId(),
      motivo: txt(x.motivo, 300),
      extra: {
        fase: ancora.fase,
        titulo,
        objetivo: txt(x.objetivo, 300),
        pronto_quando: txt(x.pronto_quando, 300),
        origem: "ia",
      },
    };
    // Âncora que ficou de fora: a etapa entra no fim da fase, antes de Tarefas ou Publicação.
    const temAncora = trilha.itens.some((i) => i.id === ancora.id);
    trilha = temAncora
      ? { ...trilha, itens: antesDe(trilha.itens, ancora.id, item) }
      : incluirItemExtra(trilha, { ...item, extra: item.extra! });
  }
  for (const i of manter) if (i.extra) trilha = incluirItemExtra(trilha, { ...i, extra: i.extra });
  return trilha;
}

export const MAX_ETAPAS_PLANO = 12;
export const MAX_TAREFAS = 15;

/** Tarefa com o mesmo nome continua com o mesmo id, para não perder o que já foi feito. */
const lerTarefas = (v: unknown, minimo: number): Tarefa[] => {
  if (!Array.isArray(v) || v.length < minimo) throw new Error("Envie as tarefas como uma lista de textos.");
  if (v.length > MAX_TAREFAS) throw new Error(`No máximo ${MAX_TAREFAS} tarefas por etapa. Junte as menores.`);
  const vistas = new Map<string, Tarefa>();
  for (const x of v) {
    if (typeof x !== "string" || !x.trim()) throw new Error("Cada tarefa precisa ser um texto curto.");
    const titulo = x.trim().replace(/\s+/g, " ").slice(0, 160);
    vistas.set(idDaTarefa(titulo), { id: idDaTarefa(titulo), titulo });
  }
  return [...vistas.values()];
};

/** Troca as tarefas de uma etapa. As que já foram feitas continuam. */
export function trilhaComTarefas(trilha: Trilha, etapaId: string, tarefas: unknown, feitas: Tarefa[]): Trilha {
  const novas = lerTarefas(tarefas, 1);
  const mantidas = feitas.filter((f) => !novas.some((n) => n.id === f.id));
  return { ...trilha, itens: trilha.itens.map((i) => (i.id === etapaId ? { ...i, tarefas: [...mantidas, ...novas] } : i)) };
}

/**
 * Etapas e tarefas definidas pela IA da pessoa. Aqui ela pode tirar qualquer etapa do Broto,
 * menos Publicação. `manter`: etapas que a pessoa criou ou já preencheu.
 * Os erros são lidos pela IA: dizem o que corrigir.
 */
export function validarPlano(v: unknown, anterior: Trilha | undefined, manter: ItemTrilha[] = []): Trilha {
  if (!Array.isArray(v) || !v.length) throw new Error("Envie pelo menos uma etapa.");
  if (v.length > MAX_ETAPAS_PLANO) throw new Error(`No máximo ${MAX_ETAPAS_PLANO} etapas. Junte as menores.`);
  const itens: ItemTrilha[] = [];
  let fim: ItemTrilha = { id: "fechamento" };
  for (const [n, x] of v.entries()) {
    const e = x && typeof x === "object" ? (x as Obj) : {};
    const motivo = opcional(e.motivo, 300);
    const tarefas = e.tarefas === undefined ? [] : lerTarefas(e.tarefas, 0);
    const comum = { ...(motivo ? { motivo } : {}), ...(tarefas.length ? { tarefas } : {}) };
    const titulo = opcional(e.titulo, 60);
    const daqui = CATALOGO.find((c) => c.id === e.id || (!e.id && normalizar(c.titulo) === normalizar(titulo)));
    if (daqui) {
      if (daqui.id === "fechamento") fim = { id: daqui.id, ...comum };
      else if (!itens.some((i) => i.id === daqui.id)) itens.push({ id: daqui.id, ...comum });
      continue;
    }
    const objetivo = opcional(e.objetivo, 300);
    const pronto_quando = opcional(e.pronto_quando, 300);
    if (!titulo || !objetivo || !pronto_quando || (e.fase !== "planejamento" && e.fase !== "execucao")) {
      throw new Error(`Etapa ${n + 1}: envie titulo, objetivo, pronto_quando e fase ("planejamento" ou "execucao").`);
    }
    if (itens.some((i) => normalizar(i.extra?.titulo ?? "") === normalizar(titulo))) continue;
    const antiga = anterior?.itens.find((i) => i.extra && normalizar(i.extra.titulo) === normalizar(titulo));
    itens.push({
      id: antiga?.id ?? novoId(),
      ...comum,
      extra: { fase: e.fase, titulo, objetivo, pronto_quando, origem: antiga?.extra?.origem ?? "ia" },
    });
  }
  if (!itens.some((i) => faseDoItem(i) === "execucao")) {
    throw new Error("Falta uma etapa de execução além de Publicação, com o que vai ser construído.");
  }
  itens.push(fim);
  let trilha: Trilha = {
    itens,
    fora: CATALOGO.filter((c) => !itens.some((i) => i.id === c.id)).map(({ id }) => ({ id, motivo: "Sua IA não usou esta etapa." })),
  };
  for (const i of manter) {
    if (trilha.itens.some((x) => x.id === i.id)) continue;
    trilha = i.extra ? incluirItemExtra(trilha, { ...i, extra: i.extra }) : incluirNaTrilha(trilha, i.id);
  }
  return trilha;
}

/**
 * Item sem origem no texto não entra no escopo: vira sugestão, e a pessoa decide.
 * Acréscimos da própria IA: no máximo 2.
 */
export function validarEscopo(v: unknown, texto: string): Escopo {
  const e = obj(v);
  const itens = lista(e.funcionalidades, 0, 15, (x) => {
    const f = obj(x);
    return { nome: txt(f.nome, 120), descricao: txt(f.descricao, 400), trecho: acharTrecho(opcional(f.trecho, 600), texto) };
  });
  const fora = lista(e.fora, 0, 8, (x) => {
    const f = obj(x);
    return { item: txt(f.item, 200), trecho: acharTrecho(opcional(f.trecho, 600), texto) };
  });
  const sugestoes = lista(e.sugestoes, 0, 2, (x) => {
    const g = obj(x);
    return { nome: txt(g.nome, 120), descricao: txt(g.descricao, 400), motivo: txt(g.motivo, 300) };
  });
  const comOrigem = <T extends { trecho: string | null }>(x: T): x is T & { trecho: string } => x.trecho !== null;
  return {
    resumo: txt(e.resumo, 600),
    problema: opcional(e.problema, 600),
    publico: opcional(e.publico, 300),
    funcionalidades: itens.filter(comOrigem),
    fora: fora.filter(comOrigem).map((f) => f.item),
    decidir: [
      ...lista(e.decidir, 0, 5, (x) => txt(x, 300)),
      ...fora.filter((f) => !comOrigem(f)).map((f) => `Isto fica de fora? ${f.item}`),
    ],
    sugestoes: [
      ...itens
        .filter((i) => !comOrigem(i))
        .map(({ nome, descricao }) => ({ nome, descricao, motivo: "Não achei a origem disto no seu texto." })),
      ...sugestoes,
    ],
  };
}

export function validarAvaliacao(v: unknown, modelo: string): Avaliacao {
  const a = obj(v);
  const recebidos = lista(a.criterios, CRITERIOS_ESCOPO.length, 10, obj);
  const criterios = CRITERIOS_ESCOPO.map(({ id }) => {
    const c = recebidos.find((r) => r.id === id);
    const nota = c?.nota;
    if (typeof nota !== "number" || !(nota >= 0 && nota <= 10)) throw new Error("nota inválida");
    return { id, nota: Math.round(nota), motivo: txt(c?.motivo, 400) };
  });
  // A conta é feita aqui: modelos de linguagem erram médias.
  const media = Math.round((criterios.reduce((t, c) => t + c.nota, 0) / criterios.length) * 10) / 10;
  return { media, criterios, melhorias: lista(a.melhorias, 0, 3, (x) => txt(x, 400)), modelo };
}

export function validarGuia(v: unknown): GuiaIniciante {
  const g = obj(v);
  const tempo = obj(g.tempo);
  const req = obj(g.requisitos);
  const explicar = obj(g.explicar);
  return {
    tipo: txt(g.tipo, 160),
    explicar: { que_projeto: txt(explicar.que_projeto), como_funciona: txt(explicar.como_funciona, 900) },
    passos: lista(g.passos, 2, 6, (x) => txt(x, 300)),
    partes: lista(g.partes, 1, 4, (x) => {
      const p = obj(x);
      return {
        nome: txt(p.nome, 80),
        o_que_e: txt(p.o_que_e),
        diferenca: txt(p.diferenca),
        conceitos: lista(p.conceitos, 1, 3, (y) => {
          const c = obj(y);
          return {
            nome: txt(c.nome, 80),
            o_que_e: txt(c.o_que_e),
            por_que: txt(c.por_que),
            minimo: txt(c.minimo),
            busca: txt(c.busca, 120),
          };
        }),
      };
    }),
    tempo: { integral: faixa(tempo.integral), normal: faixa(tempo.normal) },
    requisitos: {
      ram: txt(req.ram, 200),
      espaco: txt(req.espaco, 200),
      materiais: lista(req.materiais, 0, 5, (x) => txt(x, 200)),
    },
    escolhas: lista(g.escolhas, 1, 4, (x) => {
      const e = obj(x);
      return {
        pergunta: txt(e.pergunta, 200),
        opcoes: lista(e.opcoes, 2, 3, (y) => {
          const o = obj(y);
          return { nome: txt(o.nome, 80), vantagem: txt(o.vantagem, 300), dificuldade: txt(o.dificuldade, 300) };
        }),
      };
    }),
    primeiro_passo: txt(g.primeiro_passo),
  };
}

const cortar = (texto: string, max: number) =>
  texto.length > max ? `${texto.slice(0, max)} [cortado]` : texto;

/** Imagens coladas no Broto ficam embutidas em base64: não ajudam a IA e pesam muito. */
const semImagens = (texto: string) => texto.replace(/!\[[^\]]*\]\([^)]*\)/g, "").trim();

export interface ProjetoParaIA {
  titulo: string;
  descricao: string;
  respostas: RespostasGuia;
  descoberta: Descoberta;
}

/** O que a pessoa respondeu nas rodadas de perguntas. "Não sei" fica de fora. */
const respostasDasRodadas = (rodadas: Rodada[] = []): string[] =>
  rodadas.flatMap((r) =>
    r.perguntas.flatMap((p, i) => {
      const resposta = r.respostas?.[i]?.trim();
      return resposta && resposta !== "Não sei" ? [`- ${p.pergunta} ${resposta}`] : [];
    })
  );

/** Uma tarefa por linha, sem marcador nem número na frente. */
export const linhasDeTarefas = (texto = ""): string[] => [
  ...new Set(
    texto
      .split("\n")
      .map((l) => l.trim().replace(/^(?:[-*•]|\d+[.)])\s+/, ""))
      .filter(Boolean)
  ),
];

/** Palavras que em português sempre levam acento ou cedilha. */
const FALTA_ACENTO = /(?<!\p{L})(?:voce|nao|tambem|entao|\p{L}+(?:cao|coes))(?!\p{L})/iu;
/** Identificadores e textos copiados: podem vir sem acento. */
const SEM_CONFERIR = ["id", "antes_de", "trecho", "endereco", "busca"];

/** A IA às vezes escreve a resposta inteira sem acentos. */
export function semAcentos(v: unknown): boolean {
  if (typeof v === "string") return FALTA_ACENTO.test(v);
  if (!v || typeof v !== "object") return false;
  return Object.entries(v).some(([chave, x]) => !SEM_CONFERIR.includes(chave) && semAcentos(x));
}

const CONSTRUIR =
  /^(?:eu )?(?:instal|baix|configur|program|desenvolv|codific|cri|desenh|test|public)(?:o|ar|e)(?!\p{L})/iu;

/** "O que acontece por dentro" fala do projeto pronto. Aqui a IA listou como construir. */
export function passosDeConstrucao(v: unknown): boolean {
  const passos = (v as { passos?: unknown } | null)?.passos;
  return Array.isArray(passos) && passos.filter((p) => typeof p === "string" && CONSTRUIR.test(p.trim())).length >= 2;
}

/** Decisões já tomadas, em texto. Só entram etapas até a atual. */
export function resumoDoProjeto(projeto: ProjetoParaIA, etapa: EtapaGuia): string {
  const linhas = [`Projeto: ${cortar(projeto.titulo, 300)}`];
  const descricao = semImagens(projeto.descricao);
  if (descricao) linhas.push(`Ideia: ${cortar(descricao, 1500)}`);
  const { palpites, escolhido, guia, escopo, rodadas } = projeto.descoberta;
  const caminho = escolhido === undefined ? undefined : palpites?.[escolhido];
  if (caminho) {
    linhas.push(`Caminho escolhido: ${caminho.titulo}. ${caminho.resumo}`, `Tipo de projeto: ${caminho.area}`);
    if (caminho.referencia) linhas.push(`Parecido com ${caminho.referencia.nome}: ${caminho.referencia.parecido}`);
    const ditas = respostasDasRodadas(rodadas);
    if (ditas.length) linhas.push(`O que a pessoa respondeu sobre a ideia:\n${cortar(ditas.join("\n"), 3000)}`);
  } else if (escopo) linhas.push(textoDoEscopo(escopo));
  if (guia) linhas.push(`Partes do projeto: ${guia.partes.map((p) => p.nome).join(", ")}`);
  for (const e of etapasDoProjeto(projeto.descoberta)) {
    for (const c of camposDaEtapa(e, projeto.descoberta)) {
      const r = projeto.respostas[e.id]?.campos?.[c.id]?.trim();
      if (r) linhas.push(`${e.titulo} | ${c.pergunta} ${cortar(semImagens(r), 1200)}`);
    }
    if (e.id === etapa.id) break;
  }
  return linhas.join("\n");
}

/** Prompt pronto para colar em qualquer IA, com os limites da etapa. */
export function montarPrompt(projeto: ProjetoParaIA, etapa: EtapaGuia): string {
  const regra = modoDe(projeto.descoberta.trabalho)?.regra;
  return [
    `Você vai me ajudar só na etapa "${etapa.titulo}" do meu projeto.`,
    "",
    resumoDoProjeto(projeto, etapa),
    "",
    `Objetivo da etapa: ${etapa.objetivo}`,
    `Você pode: ${etapa.iaPode}`,
    `Você não deve: ${etapa.iaNaoFaz}`,
    `Quem decide sou eu: ${etapa.voceDecide}`,
    ...(regra ? [`Como trabalhamos: ${regra}`] : []),
    "",
    "Regras da conversa:",
    "1. Sou iniciante: explique cada termo técnico na primeira vez que usar.",
    "2. Faça uma pergunta por vez e espere a minha resposta.",
    "3. Responda em linguagem direta, com no máximo 5 itens.",
    "4. Se eu sair do escopo, avise e sugira guardar como ideia para depois.",
    "5. Se não souber algo, diga que não sabe.",
  ].join("\n");
}
