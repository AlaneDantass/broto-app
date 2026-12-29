import { test } from "node:test";
import { gerar, medir } from "../supabase/functions/guia-projeto/gerar.ts";
import { confirmarSites, enderecoPublico, paginaFalaDe } from "../supabase/functions/_shared/confereSite.ts";
import assert from "node:assert/strict";
import { candidatosAoPlanejamento, filaOrdenada, motivoBloqueio } from "../src/utils/filaProjetos.ts";
import {
  ETAPAS_GUIA,
  camposFaltando,
  etapaAtual,
  etapasDaFase,
  modoDe,
  lerLink,
  marcarTarefa,
  tarefasAgora,
  trilhaComTarefas,
  validarPlano,
  linhasDeTarefas,
  passosDeConstrucao,
  semAcentos,
  montarPrompt,
  camposDaEtapa,
  respostasComGuiaNovo,
  validarGuia,
  resumoDoProjeto,
  validarPalpites,
  validarAvaliacao,
  validarEscopo,
  validarPerguntas,
  aceitarSugestao,
  respostasDoEscopo,
  textoDoEscopo,
  acharTrecho,
  colunaDa,
  comRelatos,
  ultimoRelato,
  type Relato,
  criarEtapa,
  etapasDoProjeto,
  incluirNaTrilha,
  moverEtapa,
  moverNaTrilha,
  tirarDaTrilha,
  trilhaPadrao,
  validarTrilha,
  type RespostasGuia,
} from "../supabase/functions/_shared/guiaProjeto.ts";
import type { EstadoProjeto, Projeto } from "../src/types/database.ts";

const completas = (fase: "planejamento" | "execucao"): RespostasGuia =>
  Object.fromEntries(etapasDaFase(fase, {}).map((e) => [e.id, { situacao: "concluida" as const }]));

const p = (id: string, estado: EstadoProjeto, minuto: number, extra: Partial<Projeto> = {}): Projeto => ({
  id, estado, usuario_id: "u", ideia_id: null, titulo: id, descricao: "", fixa: false, respostas: {}, descoberta: {},
  entrou_na_fila_em: `2026-12-28T10:${String(minuto).padStart(2, "0")}:00Z`,
  atualizado_em: "2026-12-28T10:00:00Z", ...extra,
});

test("a fila respeita a ordem de chegada", () => {
  assert.deepEqual(filaOrdenada([p("b", "fila", 2), p("a", "fila", 1)]).map((x) => x.id), ["a", "b"]);
});

test("índice 0 no início pode dar lugar à próxima ideia de índice 1", () => {
  const fila = [p("a", "fila", 1), p("b", "fila", 2), p("c", "fila", 3, { fixa: true }), p("d", "fila", 4, { fixa: true })];
  const { proximo, substituto } = candidatosAoPlanejamento(fila);
  assert.equal(proximo?.id, "a");
  assert.equal(substituto?.id, "c");
  assert.equal(motivoBloqueio(fila, fila[2], "planejamento"), null);
  assert.ok(motivoBloqueio(fila, fila[1], "planejamento"));
  assert.ok(motivoBloqueio(fila, fila[3], "planejamento"));
});

test("índice 1 no início não pode ser atrasado", () => {
  const fila = [p("a", "fila", 1, { fixa: true }), p("b", "fila", 2, { fixa: true })];
  assert.equal(candidatosAoPlanejamento(fila).substituto, null);
  assert.ok(motivoBloqueio(fila, fila[1], "planejamento"));
});

test("planejamento, execução, hibernação e arquivo aceitam só um projeto", () => {
  const pronto = p("x", "planejamento", 1, { respostas: completas("planejamento") });
  assert.ok(motivoBloqueio([p("a", "fila", 2), pronto], p("a", "fila", 2), "planejamento"));
  assert.equal(motivoBloqueio([pronto], pronto, "execucao"), null);
  assert.equal(motivoBloqueio([pronto], pronto, "hibernando"), null);
  assert.ok(motivoBloqueio([pronto, p("e", "execucao", 0)], pronto, "execucao"));
  assert.ok(motivoBloqueio([pronto, p("h", "hibernando", 0)], pronto, "hibernando"));
  const exec = p("e", "execucao", 0);
  assert.ok(motivoBloqueio([exec, p("z", "arquivado", 0)], exec, "arquivado"));
  assert.ok(motivoBloqueio([exec, p("z", "arquivado", 0)], p("z", "arquivado", 0), "execucao"));
});

test("não dá para pular fases nem publicar com etapas abertas", () => {
  const cru = p("x", "planejamento", 1);
  assert.ok(motivoBloqueio([cru], cru, "execucao"));
  assert.ok(motivoBloqueio([cru], cru, "publicado"));
  const exec = p("e", "execucao", 1);
  assert.ok(motivoBloqueio([exec], exec, "publicado"));
  const semLink = { ...exec, respostas: completas("execucao") };
  assert.match(motivoBloqueio([semLink], semLink, "publicado")!, /Falta o link/);
  const fim = { ...exec, respostas: { ...semLink.respostas, fechamento: { situacao: "concluida" as const, campos: { onde: "https://github.com/x/jogo" } } } };
  assert.equal(motivoBloqueio([fim], fim, "publicado"), null);
});

const etapa = (id: string) => ETAPAS_GUIA.find((e) => e.id === id)!;
const guia = {
  tipo: "Desenvolvimento web com processamento de áudio",
  explicar: { que_projeto: "Um site que toca notas.", como_funciona: "O programa lê o som." },
  passos: ["Você envia o som.", "O programa mostra a nota."],
  partes: ["Desenvolvimento web", "Processamento de áudio"].map((nome) => ({
    nome, o_que_e: "x", diferenca: "x", conceitos: [{ nome: "c", o_que_e: "x", por_que: "x", minimo: "x", busca: "x" }],
  })),
  tempo: { integral: { min: 5, max: 10 }, normal: { min: 20, max: 40 } },
  requisitos: { ram: "8 GB", espaco: "2 GB", materiais: [] },
  escolhas: [{ pergunta: "Como tocar o som?", opcoes: ["Tone.js", "Web Audio"].map((nome) => ({ nome, vantagem: "x", dificuldade: "x" })) }],
  primeiro_passo: "Abra um exemplo.",
};

test("a etapa atual é a primeira sem situação, e etapa pulada conta como resolvida", () => {
  assert.equal(etapaAtual({}, "planejamento", {})?.id, "ideia");
  const r: RespostasGuia = { ideia: { situacao: "pulada" }, guia: { situacao: "pulada" }, etapas: { situacao: "concluida" }, trabalho: { situacao: "concluida" } };
  assert.equal(etapaAtual(r, "planejamento", {})?.id, "referencias");
  assert.equal(etapaAtual(completas("execucao"), "execucao", {}), null);
});

test("o fluxo original continua, com a ideia e o guia antes", () => {
  assert.deepEqual(ETAPAS_GUIA.map((e) => e.id), [
    "ideia", "guia", "trabalho", "etapas", "referencias", "alinhamento", "visual", "arquitetura", "tarefas",
    "construcao", "revisao", "fechamento",
  ]);
});

test("as escolhas vêm do guia, e sem guia a pessoa escreve", () => {
  assert.deepEqual(camposDaEtapa(etapa("arquitetura"), {}).map((c) => c.id), ["stack"]);
  assert.deepEqual(camposDaEtapa(etapa("arquitetura"), { guia }).map((c) => c.id), ["escolha_0", "motivo"]);
});

test("espaços não valem como resposta e campo opcional não trava a etapa", () => {
  const r: RespostasGuia = { arquitetura: { campos: { escolha_0: "  " } }, construcao: { campos: { feito: "tela" } } };
  assert.equal(camposFaltando(etapa("arquitetura"), r, { guia }).length, 1);
  assert.equal(camposFaltando(etapa("construcao"), r, {}).length, 0);
});

test("guia novo limpa as escolhas, reabre as etapas e guarda os outros textos", () => {
  const r = respostasComGuiaNovo({
    ...completas("planejamento"),
    arquitetura: { situacao: "concluida", campos: { escolha_0: "Tone.js" } },
    alinhamento: { situacao: "concluida", campos: { fora: "login" } },
  }, {});
  assert.equal(etapaAtual(r, "planejamento", {})?.id, "guia");
  assert.equal(r.arquitetura.campos, undefined);
  assert.equal(r.alinhamento.campos?.fora, "login");
});

test("a resposta da IA só passa no formato certo", () => {
  assert.deepEqual(validarGuia(guia), guia);
  assert.throws(() => validarGuia({ ...guia, tempo: { ...guia.tempo, normal: { min: 9, max: 2 } } }));
  assert.throws(() => validarGuia({ ...guia, escolhas: [] }));
  assert.throws(() => validarPalpites({ palpites: [{ titulo: "só um", resumo: "x", area: "x" }] }));
  assert.throws(() => validarPalpites(null));
});

test("o prompt leva o caminho escolhido e os limites, sem imagens nem etapas futuras", () => {
  const texto = montarPrompt(
    {
      titulo: "Kalimba",
      descricao: "App ![foto](data:image/png;base64,AAAA) de música",
      respostas: { alinhamento: { campos: { fora: "sem login" } }, tarefas: { campos: { lista: "FUTURO" } } },
      descoberta: { palpites: [{ titulo: "Kalimba na tela", resumo: "Toca com clique.", area: "Web" }], escolhido: 0 },
    },
    etapa("visual")
  );
  assert.match(texto, /Caminho escolhido: Kalimba na tela/);
  assert.match(texto, /sem login/);
  assert.match(texto, /Você não deve/);
  assert.doesNotMatch(texto, /base64|FUTURO/);
});

const TEXTO = "Quero tocar kalimba no site. As notas têm que acender! Login não precisa agora.";
const bruto = {
  resumo: "Site para tocar kalimba.", problema: "", publico: "",
  funcionalidades: [
    { nome: "Tocar", descricao: "Toca as notas.", trecho: "tocar Kalimba, no site" },
    { nome: "Ranking", descricao: "Compara pessoas.", trecho: "quero um ranking" },
  ],
  fora: [{ item: "Login", trecho: "login nao precisa agora" }, { item: "Pagamento", trecho: "sem pagamento" }],
  decidir: ["Funciona no celular?"],
  sugestoes: [1, 2, 3].map((n) => ({ nome: `S${n}`, descricao: "x", motivo: "x" })),
};

test("trecho vale sem acento e pontuação, e volta com as palavras da pessoa", () => {
  assert.equal(acharTrecho("as notas tem que acender", TEXTO), "As notas têm que acender!");
  assert.equal(acharTrecho("notas que brilham", TEXTO), null);
  assert.equal(acharTrecho("ite", TEXTO), null);
  assert.equal(acharTrecho("", TEXTO), null);
});

test("aceita a correção da fala, mas não invenção nem negação trocada", () => {
  const fala = "E aí eles gera o pdf da tablatura e além disso eu não quero ter login agora";
  assert.equal(acharTrecho("ele gera o pdf da tablatura", fala), "eles gera o pdf da tablatura");
  assert.equal(acharTrecho("ele envia o pdf por email", fala), null);
  assert.equal(acharTrecho("disso eu já quero ter login agora", fala), null);
  assert.equal(acharTrecho("quero um ranking", fala), null);
});

test("funcionalidade sem origem vira sugestão e a IA só acrescenta 2", () => {
  const e = validarEscopo(bruto, TEXTO);
  assert.deepEqual(e.funcionalidades.map((f) => f.nome), ["Tocar"]);
  assert.deepEqual(e.sugestoes.map((x) => x.nome), ["Ranking", "S1", "S2"]);
  assert.deepEqual(e.fora, ["Login"]);
  assert.ok(e.decidir.includes("Isto fica de fora? Pagamento"));
});

test("aceitar sugestão entra no escopo e no texto, e apaga a nota antiga", () => {
  const nota = { media: 5, criterios: [], melhorias: [], modelo: "x" };
  const d = aceitarSugestao({ texto: TEXTO, escopo: validarEscopo(bruto, TEXTO), avaliacao: nota }, 0);
  const f = d.escopo!.funcionalidades.at(-1)!;
  assert.equal(f.nome, "Ranking");
  assert.ok(acharTrecho(f.trecho, d.texto!));
  assert.equal(d.escopo!.sugestoes.length, 2);
  assert.equal(d.avaliacao, undefined);
});

test("a avaliadora não recebe sugestões nem trechos do texto original", () => {
  const t = textoDoEscopo(validarEscopo(bruto, TEXTO));
  assert.match(t, /Tocar/);
  assert.doesNotMatch(t, /Ranking|S1|tocar Kalimba, no site/);
});

test("a média é calculada aqui e nota fora de 0 a 10 é recusada", () => {
  const criterios = ["clareza", "limites", "tamanho", "viabilidade"].map((id, i) => ({ id, nota: 6 + i, motivo: "x" }));
  assert.equal(validarAvaliacao({ criterios, melhorias: [] }, "m").media, 7.5);
  assert.throws(() => validarAvaliacao({ criterios: criterios.map((c) => ({ ...c, nota: 11 })), melhorias: [] }, "m"));
  assert.throws(() => validarAvaliacao({ criterios: criterios.map((c) => ({ ...c, id: "clareza" })), melhorias: [] }, "m"));
});

test("o escopo detalhado preenche a etapa Escopo sem trocar o que já existe", () => {
  const r = respostasDoEscopo({ alinhamento: { campos: { fora: "minha resposta" } } }, validarEscopo(bruto, TEXTO));
  assert.equal(r.alinhamento.campos?.fora, "minha resposta");
  assert.equal(r.alinhamento.campos?.menor_versao, "Tocar: Toca as notas.");
});

test("perguntas vêm em 3, sem repetir a opção Não sei", () => {
  const p1 = { pergunta: "Para quem?", opcoes: ["Para mim", "Iniciantes", "Não sei"] };
  assert.deepEqual(validarPerguntas({ perguntas: [p1, p1, p1] })[0].opcoes, ["Para mim", "Iniciantes"]);
  assert.throws(() => validarPerguntas({ perguntas: [p1] }));
});

test("só abre endereço público com https", () => {
  assert.equal(enderecoPublico("www.flowkey.com")?.href, "https://www.flowkey.com/");
  for (const ruim of ["http://flowkey.com", "https://127.0.0.1", "https://[::1]/", "https://2130706433", "https://localhost", "https://a.internal", "https://a.com:8080", "https://u:s@a.com", "javascript:alert(1)", "file:///etc/passwd", ""]) {
    assert.equal(enderecoPublico(ruim), null, ruim);
  }
});

test("a página precisa falar do nome citado", () => {
  assert.ok(paginaFalaDe("Simply Piano", "<title>SimplyPiano by JoyTunes</title>"));
  assert.ok(!paginaFalaDe("Simply Piano", "<title>Loja de sapatos</title>"));
  assert.ok(!paginaFalaDe("Flowkey", "Flowkey.com: this domain is for sale"));
});

test("site não confirmado perde o endereço e desvio interno não é aberto", async () => {
  const real = globalThis.fetch;
  const abertos: string[] = [];
  globalThis.fetch = (async (u: URL) => {
    abertos.push(u.href);
    if (u.hostname === "certo.com") return new Response("<title>Certo</title>");
    if (u.hostname === "desvia.com") return new Response(null, { status: 302, headers: { location: "https://127.0.0.1/x" } });
    if (u.hostname === "muda.com") return new Response(null, { status: 301, headers: { location: "https://certo.com/novo" } });
    throw new Error("fora do ar");
  }) as typeof fetch;
  const p = (nome: string, endereco: string) => ({ titulo: "t", resumo: "r", area: "a", referencia: { nome, endereco, parecido: "x" } });
  try {
    const r = await confirmarSites([p("Certo", "https://certo.com"), p("Desvia", "https://desvia.com"), p("Certo", "https://muda.com"), p("Cai", "https://cai.com"), { titulo: "t", resumo: "r", area: "a" }]);
    assert.deepEqual(r.map((x) => x.referencia?.endereco), ["https://certo.com/", undefined, "https://certo.com/novo", undefined, undefined]);
    assert.equal(r[3].referencia?.nome, "Cai");
    assert.ok(!abertos.some((a) => a.includes("127.0.0.1")));
  } finally {
    globalThis.fetch = real;
  }
});

test("palpite sem site parecido continua válido", () => {
  const p = { titulo: "t", resumo: "r", area: "a" };
  const r = validarPalpites({ palpites: [p, { ...p, referencia: { nome: "", endereco: "", parecido: "" } }] });
  assert.ok(r.every((x) => !("referencia" in x)));
});

test("parte do projeto sem conceito é recusada", () => {
  assert.equal(validarGuia(guia).partes[1].nome, "Processamento de áudio");
  assert.throws(() => validarGuia({ ...guia, partes: [guia.partes[0], { ...guia.partes[1], conceitos: [] }] }));
});

test("o tipo do palpite escolhido chega à IA do guia", () => {
  const palpites = [{ titulo: "Kalimba", resumo: "Toca.", area: "Desenvolvimento web com processamento de áudio" }];
  const etapa = etapasDaFase("planejamento", {})[1];
  const t = resumoDoProjeto({ titulo: "K", descricao: "", respostas: {}, descoberta: { palpites, escolhido: 0 } }, etapa);
  assert.match(t, /Tipo de projeto: Desenvolvimento web com processamento de áudio/);
});

test("a barra avança pelas partes que chegaram e não chega a 100 sozinha", () => {
  const marcos = [{ chave: "resumo", nome: "Resumo" }, { chave: "item", nome: "Item", vezes: 3 }];
  assert.deepEqual(medir(marcos, "{"), { percentual: 10, etapa: "A IA começou a responder" });
  const meio = medir(marcos, '{"resumo": "x", "lista": [{"item": "a"}, {"item":');
  assert.equal(meio.etapa, "Item 2 de 3");
  const fim = medir(marcos, '{"resumo":"x","lista":[{"item":1},{"item":2},{"item":3},{"item":4}]}');
  assert.ok(meio.percentual > 10 && fim.percentual > meio.percentual && fim.percentual < 97);
});

const ids = (t: { itens: { id: string; extra?: { titulo: string } }[] }) => t.itens.map((i) => i.extra?.titulo ?? i.id);
const daIA = (extras: unknown[] = []) => ({
  etapas: [
    { id: "visual", usar: false, motivo: "Não tem tela." },
    { id: "revisao", usar: false, motivo: "Tentativa de tirar etapa fixa." },
    { id: "inventada", usar: true, motivo: "x" },
  ],
  extras,
});
const extra = (titulo: string, antes_de: string) => ({ titulo, objetivo: "o", motivo: "m", pronto_quando: "p", antes_de });

test("a IA tira só etapa opcional, e as fixas continuam", () => {
  const t = validarTrilha(daIA());
  assert.deepEqual(ids(t), ["referencias", "alinhamento", "arquitetura", "tarefas", "construcao", "revisao", "fechamento"]);
  assert.deepEqual(t.fora, [{ id: "visual", motivo: "Não tem tela." }]);
  assert.throws(() => validarTrilha({ etapas: [] }));
});

test("etapa nova entra no lugar pedido, sem repetir, e a da pessoa é mantida", () => {
  const minha = criarEtapa(trilhaPadrao(), "Gravar sons", "Tenho 7 sons", "execucao").itens.filter((i) => i.extra);
  const t = validarTrilha(
    daIA([extra("Testar a transcrição", "arquitetura"), extra("tarefas", "tarefas"), extra("Gravar Sons", "revisao"), extra("Quarta", "tarefas")]),
    minha
  );
  assert.deepEqual(ids(t), [
    "referencias", "alinhamento", "Testar a transcrição", "arquitetura", "tarefas", "construcao", "revisao", "Gravar sons", "fechamento",
  ]);
  const semAncora = validarTrilha(daIA([extra("Juntar dados", "visual")]));
  assert.deepEqual(ids(semAncora).slice(2, 5), ["arquitetura", "Juntar dados", "tarefas"]);
  assert.equal(etapasDoProjeto({ trilha: t }).find((e) => e.titulo === "Gravar sons")?.fase, "execucao");
});

test("editar a trilha respeita fases e etapas fixas", () => {
  const t = trilhaPadrao();
  assert.deepEqual(ids(moverNaTrilha(t, "alinhamento", -1)).slice(0, 2), ["alinhamento", "referencias"]);
  assert.equal(moverNaTrilha(t, "tarefas", 1), t);
  assert.equal(moverNaTrilha(t, "referencias", -1), t);
  assert.equal(tirarDaTrilha(t, "tarefas"), t);
  const sem = tirarDaTrilha(t, "visual");
  assert.equal(sem.fora[0].id, "visual");
  assert.deepEqual(incluirNaTrilha(sem, "visual"), t);
});

test("vaga de execução ocupada diz como liberar", () => {
  const novo = p("novo", "planejamento", 1, { respostas: completas("planejamento") });
  const atual = p("atual", "execucao", 2);
  const velho = p("velho", "arquivado", 3);
  assert.match(motivoBloqueio([novo, atual], novo, "execucao")!, /arquive esse projeto em Configurações/);
  assert.match(motivoBloqueio([atual, velho], velho, "execucao")!, /publique esse projeto ou encerre em Configurações/);
});

test("planejamento só termina com a etapa extra resolvida", () => {
  const trilha = criarEtapa(trilhaPadrao(), "Testar a ideia", "Vi funcionar", "planejamento");
  const id = trilha.itens.find((i) => i.extra)!.id;
  const x = p("x", "planejamento", 1, { respostas: completas("planejamento"), descoberta: { trilha } });
  assert.equal(etapaAtual(x.respostas, "planejamento", x.descoberta)?.id, id);
  assert.ok(motivoBloqueio([x], x, "execucao"));
  x.respostas[id] = { situacao: "concluida" };
  assert.equal(motivoBloqueio([x], x, "execucao"), null);
});

test("mover no quadro guarda as respostas, e Fazendo vira a etapa atual", () => {
  const base: RespostasGuia = {
    ideia: { situacao: "concluida" }, guia: { situacao: "concluida" }, etapas: { situacao: "concluida" }, trabalho: { situacao: "concluida" },
    tarefas: { campos: { lista: "a" }, situacao: "concluida" },
  };
  const r = moverEtapa(base, "tarefas", "fazendo", "2026-12-29T10:00:00Z");
  assert.equal(colunaDa(r.tarefas), "fazendo");
  assert.equal(r.tarefas.campos?.lista, "a");
  assert.equal(etapaAtual(r, "planejamento", {})?.id, "tarefas");
  assert.deepEqual(["aval", "fazer", "feito"].map((c) => colunaDa(moverEtapa(r, "tarefas", c as "aval", "x").tarefas)), ["aval", "fazer", "feito"]);
  assert.equal(colunaDa(undefined), "fazer");
});

test("modelo travado não segura a resposta: o próximo sai em paralelo", async (t) => {
  const real = globalThis.fetch;
  t.after(() => { globalThis.fetch = real; });
  const pedidos: string[] = [];
  let cancelado = false;
  globalThis.fetch = ((url: string, { signal }: RequestInit) => {
    const modelo = String(url).match(/models\/([^:]+)/)![1];
    pedidos.push(modelo);
    if (modelo === "travado") {
      return new Promise((_, falhar) => signal!.addEventListener("abort", () => { cancelado = true; falhar(signal!.reason); }));
    }
    const linha = `data: ${JSON.stringify({ modelVersion: modelo, candidates: [{ content: { parts: [{ text: '{"a":1}' }] } }] })}\n\n`;
    return Promise.resolve(new Response(linha));
  }) as typeof fetch;
  const pedido = { chave: "x", modelos: ["travado", "livre"], corpo: {}, marcos: [], avisar: () => {} };
  const inicio = Date.now();
  assert.deepEqual(await gerar(pedido), { saida: { a: 1 }, modelo: "livre" });
  assert.ok(Date.now() - inicio < 8_000);
  assert.ok(cancelado);
  // O travado fica por último na chamada seguinte.
  const segunda = Date.now();
  await gerar(pedido);
  assert.ok(Date.now() - segunda < 1_000);
  assert.deepEqual(pedidos, ["travado", "livre", "livre"]);
});

const relato = (id: string, situacao: "fazendo" | "aval", minuto: number): Relato => ({
  id, etapa_id: "tarefas", situacao, resumo: id, link: null, agente: "Claude Code", criado_em: `2026-12-29T10:0${minuto}:00Z`,
});

test("relato da IA move a etapa, mas a escolha da pessoa vale até o próximo", () => {
  const r1 = [relato("b", "aval", 2), relato("a", "fazendo", 1)];
  assert.equal(ultimoRelato(r1, "tarefas")?.id, "b");
  assert.equal(colunaDa(comRelatos({}, r1).tarefas), "aval");
  const minha = moverEtapa({ tarefas: { campos: { lista: "x" } } }, "tarefas", "fazendo", "2026-12-29T09:00:00Z", "b");
  assert.equal(colunaDa(comRelatos(minha, r1).tarefas), "fazendo");
  const r2 = [...r1, relato("c", "aval", 3)];
  assert.equal(colunaDa(comRelatos(minha, r2).tarefas), "aval");
  assert.equal(comRelatos(minha, r2).tarefas.campos?.lista, "x");
  const feita = moverEtapa(minha, "tarefas", "feito", "x", "c");
  assert.equal(colunaDa(comRelatos(feita, [...r2, relato("d", "fazendo", 4)]).tarefas), "feito");
});

test("um modo que saiu da lista conta como não escolhido", () => {
  assert.equal(modoDe({ ferramenta: "claude", modo: "eu" as never }), undefined);
  assert.equal(modoDe({ ferramenta: "claude", modo: "ia" })?.nome, "A IA faz, eu acompanho");
});

test("as respostas das perguntas seguem com o palpite escolhido", () => {
  const descoberta = {
    palpites: [{ titulo: "Jogo", resumo: "Um jogo.", area: "Jogos" }],
    rodadas: [{ perguntas: [{ pergunta: "Onde roda?", opcoes: [] }, { pergunta: "Para quem?", opcoes: [] }], respostas: ["No navegador", "Não sei"] }],
  };
  const base = { titulo: "x", descricao: "", respostas: {} };
  const com = resumoDoProjeto({ ...base, descoberta: { ...descoberta, escolhido: 0 } }, etapa("guia"));
  assert.ok(com.includes("- Onde roda? No navegador"));
  assert.ok(!com.includes("Para quem?"));
  assert.ok(!resumoDoProjeto({ ...base, descoberta }, etapa("guia")).includes("No navegador"));
});

test("link de publicação precisa abrir para outras pessoas", () => {
  assert.equal(lerLink("https://github.com/x/jogo"), "https://github.com/x/jogo");
  assert.equal(lerLink("Está em https://meujogo.netlify.app/."), "https://meujogo.netlify.app/");
  assert.equal(lerLink("meujogo.netlify.app"), "https://meujogo.netlify.app/");
  for (const ruim of ["", undefined, "no meu computador", "[teste do fluxo] Site publicado.", "http://localhost:5173", "http://127.0.0.1:3000", "192.168.0.5", "javascript:alert(1)", "file:///home/jogo.html", "https://", "https://jogo", "a@b.com", "https://github.com@", "https://u:s@x.com"]) {
    assert.equal(lerLink(ruim), null, ruim);
  }
  const so = (onde: string) => camposFaltando(etapa("fechamento"), { fechamento: { campos: { onde, aprendi: "x" } } }, {}).length;
  assert.deepEqual([so("feito"), so("https://x.com")], [1, 0]);
});

test("lista de tarefas perde marcador, número, linha vazia e repetida", () => {
  assert.deepEqual(linhasDeTarefas("1. Mar\n\n- Rosa \n3) Jacaré\nRosa\n3 fases"), ["Mar", "Rosa", "Jacaré", "3 fases"]);
  assert.deepEqual(linhasDeTarefas(), []);
});

test("percebe texto sem acento, mas não o trecho da pessoa", () => {
  assert.ok(semAcentos({ palpites: [{ resumo: "Voce clica na tela." }] }));
  assert.ok(semAcentos({ area: "Jogos em duas dimensoes" }) === false);
  assert.ok(semAcentos({ a: "Escreva a funcao" }));
  assert.ok(!semAcentos({ resumo: "Você não perde a função. Escolha a canção.", itens: [{ id: "construcao", trecho: "voce nao perde" }] }));
});

test("percebe passos de construção no lugar do funcionamento", () => {
  assert.ok(passosDeConstrucao({ passos: ["Instalo a ferramenta.", "Desenho o mar.", "O programa conta o tempo."] }));
  assert.ok(!passosDeConstrucao({ passos: ["A pessoa segura o botão.", "O programa desenha a rosa mais perto.", "Escolhe uma nota."] }));
  assert.ok(!passosDeConstrucao({}));
});

test("resposta fraca pede outra, e vale se nada melhor chegar", async (t) => {
  const real = globalThis.fetch;
  t.after(() => { globalThis.fetch = real; });
  let respostas: (string | number)[] = [];
  globalThis.fetch = (() => {
    const r = respostas.shift() ?? 503;
    if (typeof r === "number") return Promise.resolve(new Response("", { status: r }));
    return Promise.resolve(new Response(`data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ a: r }) }] } }] })}\n\n`));
  }) as typeof fetch;
  const pedir = (lista: (string | number)[]) => {
    respostas = lista;
    return gerar({ chave: "x", modelos: ["m1", "m2"], corpo: {}, marcos: [], avisar: () => {}, fraca: semAcentos });
  };
  assert.deepEqual((await pedir(["voce", "você"])).saida, { a: "você" });
  assert.deepEqual((await pedir(["voce", "nao"])).saida, { a: "voce" });
  const inicio = Date.now();
  assert.deepEqual((await pedir(["voce"])).saida, { a: "voce" });
  assert.ok(Date.now() - inicio < 14_000);
});

test("o prompt leva o modo de trabalho", () => {
  const base = { titulo: "x", descricao: "", respostas: {} };
  assert.ok(montarPrompt({ ...base, descoberta: { trabalho: { ferramenta: "claude", modo: "ia" } } }, etapa("tarefas")).includes("teste cada uma antes de marcar"));
  assert.ok(!montarPrompt({ ...base, descoberta: { trabalho: { ferramenta: "nenhuma" } } }, etapa("tarefas")).includes("Como trabalhamos"));
});

const aviso = (id: string, em: string, parte: Partial<Relato>): Relato => ({
  id, etapa_id: "construcao", tarefa_id: null, situacao: "fazendo", resumo: "x", link: null, agente: "IA", criado_em: `2026-12-29T10:${em}:00Z`, ...parte,
});

test("a IA conclui a etapa, e a pessoa pode reabrir", () => {
  const feito = aviso("r1", "01", { situacao: "feito" });
  const com = comRelatos({}, [feito]);
  assert.equal(colunaDa(com.construcao), "feito");
  assert.equal(com.construcao.pela_ia, true);
  const reaberta = moverEtapa({}, "construcao", "fazendo", "x", "r1");
  assert.equal(colunaDa(comRelatos(reaberta, [feito]).construcao), "fazendo");
  assert.equal(colunaDa(comRelatos(reaberta, [feito, aviso("r2", "02", { situacao: "feito" })]).construcao), "feito");
});

test("tarefa feita não conclui a etapa sozinha, e no mesmo instante vale o aviso da etapa", () => {
  const tarefa = aviso("r1", "01", { situacao: "feito", tarefa_id: "t_1" });
  assert.equal(colunaDa(comRelatos({}, [tarefa]).construcao), "fazendo");
  const etapaFeita = aviso("r2", "01", { situacao: "feito" });
  for (const ordem of [[tarefa, etapaFeita], [etapaFeita, tarefa]]) assert.equal(colunaDa(comRelatos({}, ordem).construcao), "feito");
});

test("nas tarefas, vale o que veio por último: a pessoa ou a IA", () => {
  const e = { ...etapa("construcao"), tarefas: [{ id: "t_1", titulo: "Tocar" }] };
  const r1 = aviso("r1", "01", { situacao: "feito", tarefa_id: "t_1" });
  const ver = (r: RespostasGuia, rel: Relato[]) => tarefasAgora(e, r, rel)[0].situacao;
  assert.equal(ver({}, []), "falta");
  assert.equal(ver({}, [r1]), "feita");
  const desmarcada = { construcao: marcarTarefa(e, {}, [r1], "t_1", false) };
  assert.equal(ver(desmarcada, [r1]), "falta");
  assert.equal(ver(desmarcada, [r1, aviso("r2", "02", { tarefa_id: "t_1" })]), "fazendo");
});

test("as linhas da pessoa viram tarefas que a IA também marca", () => {
  const base: RespostasGuia = { tarefas: { campos: { lista: "- Som\n- Tela" } }, construcao: { campos: { feito: "Som\nExtra" } } };
  const e = etapa("construcao");
  const [som, tela] = tarefasAgora(e, base, []);
  assert.deepEqual([som.situacao, tela.situacao], ["feita", "falta"]);
  const marcada = marcarTarefa(e, base, [], tela.id, true);
  assert.equal(marcada.campos?.feito, "Som\nTela\nExtra");
  const daIA = aviso("r1", "01", { situacao: "feito", tarefa_id: tela.id });
  assert.equal(tarefasAgora(e, base, [daIA])[1].situacao, "feita");
});

test("plano da IA: Publicação sempre existe, e o que a pessoa criou continua", () => {
  const constr = { id: "construcao", tarefas: ["A", "a", "B"] };
  const t1 = validarPlano([{ id: "fechamento" }, constr], undefined);
  assert.deepEqual(t1.itens.map((i) => i.id), ["construcao", "fechamento"]);
  assert.equal(t1.itens[0].tarefas?.length, 2);
  assert.equal(incluirNaTrilha(t1, "revisao").itens.length, 3);
  const minha = criarEtapa(t1, "Gravar sons", "Tenho 7", "execucao");
  const t2 = validarPlano([constr], minha, minha.itens.filter((i) => i.extra));
  assert.ok(t2.itens.some((i) => i.extra?.titulo === "Gravar sons"));
  assert.throws(() => validarPlano([], undefined), /pelo menos uma/);
  assert.throws(() => validarPlano([{ id: "referencias" }], undefined), /execução/);
  assert.throws(() => validarPlano([{ id: "construcao", tarefas: Array(16).fill("x") }], undefined), /No máximo 15/);
  assert.throws(() => validarPlano([null, "x"], undefined), /Etapa 1/);
  const feita = t1.itens[0].tarefas![0];
  assert.deepEqual(trilhaComTarefas(t1, "construcao", ["C"], [feita]).itens[0].tarefas?.map((x) => x.titulo), [feita.titulo, "C"]);
});

test("com tarefas da IA, escrever o que foi feito é opcional", () => {
  const e = { ...etapa("construcao"), tarefas: [{ id: "t_1", titulo: "Tocar" }] };
  assert.equal(camposFaltando(e, {}, {}).length, 0);
  assert.equal(camposFaltando(etapa("construcao"), {}, {}).length, 1);
});

test("o próximo projeto lembra a IA e o modo do mais recente", async () => {
  const { trabalhoAnterior } = await import("../src/utils/filaProjetos.ts");
  const p = (id: string, dia: string, trabalho?: object) =>
    ({ id, titulo: id, atualizado_em: `2026-12-${dia}T00:00:00Z`, descoberta: trabalho ? { trabalho } : {} }) as never;
  const lista = [
    p("a", "01", { ferramenta: "codex", modo: "ia" }),
    p("b", "05", { ferramenta: "claude", modo: "juntos" }),
    p("c", "09", { ferramenta: "openbot" }),
    p("d", "10"),
  ];
  assert.deepEqual(trabalhoAnterior(lista, "d"), { titulo: "b", trabalho: { ferramenta: "claude", modo: "juntos" } });
  assert.equal(trabalhoAnterior(lista, "b")?.titulo, "a");
  assert.equal(trabalhoAnterior([p("d", "10")], "d"), undefined);
  assert.equal(trabalhoAnterior([p("e", "10", { ferramenta: "nenhuma" })], "d")?.trabalho.ferramenta, "nenhuma");
});
