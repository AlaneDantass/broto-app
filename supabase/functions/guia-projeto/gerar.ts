/**
 * Pede a resposta ao Gemini em partes, para medir o progresso real e perceber
 * cedo quando um modelo travou. Se um falha ou demora, outro sai em paralelo,
 * e vale a primeira resposta completa.
 */

export interface Avanco {
  percentual: number;
  etapa: string;
}

/** Campo da resposta que serve de marco. `vezes`: quantas vezes ele aparece. */
export interface Marco {
  chave: string;
  nome: string;
  vezes?: number;
}

export class FalhaIA extends Error {
  status: number;
  constructor(status: number) {
    super(`Gemini respondeu ${status}`);
    this.name = "FalhaIA";
    this.status = status;
  }
}

/** Tempo para a IA começar, tempo entre uma parte e outra, e tempo total. */
const ESPERA_INICIO = 25_000;
const ESPERA_PARTE = 20_000;
const ESPERA_TOTAL = 45_000;
/** Sem nenhum sinal neste tempo, o próximo modelo sai junto. */
const ESCALONA = 6_000;
const MAX_TENTATIVAS = 8;
/** Resposta fraca fica guardada enquanto outro modelo tenta fazer melhor, por este tempo. */
const ESPERA_MELHOR = 12_000;
/** Modelo que falhou há pouco vai para o fim da fila. */
const MEMORIA_FALHA = 5 * 60_000;
const falhas = new Map<string, number>();

/**
 * O tamanho da resposta não é conhecido antes, mas as partes dela são.
 * Cada parte que começa a chegar avança a barra. Os 100% só vêm depois de salvar.
 */
export function medir(marcos: Marco[], texto: string): Avanco {
  let vistos = 0;
  let total = 0;
  let ultimo = { posicao: -1, nome: "A IA começou a responder" };
  for (const { chave, nome, vezes = 1 } of marcos) {
    const achados = [...texto.matchAll(new RegExp(`"${chave}"\\s*:`, "g"))].slice(0, vezes);
    total += vezes;
    vistos += achados.length;
    const posicao = achados.at(-1)?.index ?? -1;
    if (posicao > ultimo.posicao) ultimo = { posicao, nome: vezes > 1 ? `${nome} ${achados.length} de ${vezes}` : nome };
  }
  // A última parte vista ainda está sendo escrita: conta pela metade.
  const fracao = vistos ? (vistos - 0.5) / total : 0;
  return { percentual: Math.round(10 + 85 * fracao), etapa: ultimo.nome };
}

async function ler(
  modelo: string,
  chave: string,
  corpo: unknown,
  fim: number,
  cancelar: AbortSignal,
  aoReceber: (texto: string) => void
): Promise<{ saida: unknown; modelo: string }> {
  const controle = new AbortController();
  cancelar.addEventListener("abort", () => controle.abort(), { once: true });
  let relogio: ReturnType<typeof setTimeout> | undefined;
  const esperar = (ms: number) => {
    clearTimeout(relogio);
    relogio = setTimeout(
      () => controle.abort(new DOMException("A IA demorou", "TimeoutError")),
      Math.max(0, Math.min(ms, fim - Date.now()))
    );
  };
  try {
    esperar(ESPERA_INICIO);
    const resposta = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelo)}:streamGenerateContent?alt=sse`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": chave },
        signal: controle.signal,
        body: JSON.stringify(corpo),
      }
    );
    if (!resposta.ok || !resposta.body) {
      await resposta.body?.cancel();
      throw new FalhaIA(resposta.ok ? 500 : resposta.status);
    }

    let texto = "";
    let versao = modelo;
    const tratar = (linha: string) => {
      if (!linha.startsWith("data:")) return;
      const d = JSON.parse(linha.slice(5));
      if (d.error) throw new FalhaIA(Number(d.error.code) || 500);
      if (typeof d.modelVersion === "string") versao = d.modelVersion;
      const partes: { text?: string; thought?: boolean }[] = d.candidates?.[0]?.content?.parts ?? [];
      const novo = partes.map((p) => (p.thought ? "" : (p.text ?? ""))).join("");
      if (!novo) return;
      texto += novo;
      esperar(ESPERA_PARTE);
      aoReceber(texto);
    };

    const leitor = resposta.body.getReader();
    const decodificador = new TextDecoder();
    let resto = "";
    while (true) {
      const { done, value } = await leitor.read();
      resto += decodificador.decode(value, { stream: !done });
      const linhas = resto.split(/\r?\n/);
      resto = done ? "" : (linhas.pop() ?? "");
      linhas.forEach(tratar);
      if (done) break;
    }
    // Resposta cortada no meio não é JSON válido: conta como falha deste modelo.
    return { saida: JSON.parse(texto), modelo: versao };
  } finally {
    clearTimeout(relogio);
  }
}

interface Pedido {
  chave: string;
  /** Em ordem de preferência. O último é o mais disponível. */
  modelos: string[];
  corpo: unknown;
  marcos: Marco[];
  avisar: (avanco: Avanco) => void;
  /** A resposta serve, mas vale pedir outra uma vez. */
  fraca?: (saida: unknown) => boolean;
}

interface Tentativa {
  modelo: string;
  /** Vazio enquanto a IA não começou a responder. */
  avanco?: Avanco;
  fim: Promise<{ t: Tentativa; resultado?: { saida: unknown; modelo: string }; erro?: unknown }>;
}

export async function gerar({ chave, modelos, corpo, marcos, avisar, fraca }: Pedido) {
  let fim = Date.now() + ESPERA_TOTAL;
  const falhouHaPouco = (m: string) => Number(Date.now() - (falhas.get(m) ?? -Infinity) < MEMORIA_FALHA);
  const ordem = [...new Set(modelos)].sort((a, b) => falhouHaPouco(a) - falhouHaPouco(b));
  const semCota = new Set<string>();
  const perdedoras = new AbortController();
  const vivas = new Set<Tentativa>();
  const porTentar = [...ordem];
  let feitas = 0;
  let pausa = 1_000;
  let ultimaFalha: unknown = new FalhaIA(503);
  let guardada: { saida: unknown; modelo: string } | undefined;

  const mostrar = () => {
    const avancos = [...vivas].flatMap((t) => t.avanco ?? []);
    avisar(
      avancos.sort((a, b) => b.percentual - a.percentual)[0] ??
        { percentual: 5, etapa: feitas > 1 ? "A IA está ocupada. Tentando outra" : "Esperando a IA começar" }
    );
  };
  const iniciar = (modelo: string) => {
    feitas++;
    const t = { modelo } as Tentativa;
    t.fim = ler(modelo, chave, corpo, fim, perdedoras.signal, (texto) => {
      t.avanco = medir(marcos, texto);
      mostrar();
    }).then(
      (resultado) => ({ t, resultado }),
      (erro) => ({ t, erro })
    );
    vivas.add(t);
    mostrar();
  };
  const proximo = () => {
    const i = porTentar.findIndex((m) => !semCota.has(m) && ![...vivas].some((t) => t.modelo === m));
    return i < 0 ? undefined : porTentar.splice(i, 1)[0];
  };

  try {
    iniciar(proximo()!);
    while (true) {
      let relogio: ReturnType<typeof setTimeout> | undefined;
      const espera = guardada ? Math.max(0, Math.min(ESCALONA, fim - Date.now())) : ESCALONA;
      const demora = new Promise<null>((ok) => (relogio = setTimeout(() => ok(null), espera)));
      const chegou = await Promise.race([demora, ...[...vivas].map((t) => t.fim)]);
      clearTimeout(relogio);

      if (chegou?.resultado) {
        falhas.delete(chegou.t.modelo);
        if (!fraca?.(chegou.resultado.saida)) return chegou.resultado;
        console.error(`${chegou.t.modelo} respondeu com texto fraco`);
        // Segunda fraca: fica a primeira, para a pessoa não esperar mais.
        if (guardada) return guardada;
        guardada = chegou.resultado;
        fim = Math.min(fim, Date.now() + ESPERA_MELHOR);
        vivas.delete(chegou.t);
        mostrar();
      } else if (guardada && Date.now() >= fim) {
        return guardada;
      } else if (chegou) {
        const { t, erro } = chegou;
        vivas.delete(t);
        ultimaFalha = erro;
        const status = erro instanceof FalhaIA ? erro.status : 0;
        console.error(`${t.modelo} falhou (${status || (erro instanceof Error ? erro.name : "desconhecido")})`);
        // Pedido ou chave com problema: outro modelo daria o mesmo erro.
        if ([400, 401, 403].includes(status) && !guardada) throw erro;
        if (status === 429) semCota.add(t.modelo);
        falhas.set(t.modelo, Date.now());
        mostrar();
      } else {
        // Alguém já está escrevendo: não gasta outra chamada.
        if ([...vivas].some((t) => t.avanco)) continue;
        for (const t of vivas) falhas.set(t.modelo, Date.now());
      }

      const podeMais = feitas < MAX_TENTATIVAS && semCota.size < ordem.length && fim - Date.now() > 5_000;
      let modelo = podeMais ? proximo() : undefined;
      // Todos já tentaram e falharam: espera um pouco e recomeça pelo mais disponível.
      if (!modelo && podeMais && !vivas.size) {
        await new Promise((ok) => setTimeout(ok, pausa + Math.random() * 500));
        pausa *= 2;
        porTentar.push(...[...ordem].reverse());
        modelo = proximo();
      }
      if (modelo) iniciar(modelo);
      else if (!vivas.size) {
        if (guardada) return guardada;
        throw ultimaFalha;
      }
    }
  } finally {
    perdedoras.abort();
  }
}
