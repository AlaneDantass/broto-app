import { supabase } from "../lib/supabase";

export interface AjudaEtapa {
  explicacao: string;
  passo: string;
  alerta: string | null;
}

export type PedidoGuia =
  | { acao: "perguntas" | "avaliar" | "etapas"; projeto_id: string }
  | { acao: "palpites"; projeto_id: string; respostas: string[] }
  | { acao: "escopo"; projeto_id: string; texto: string }
  /** `audio` em base64. */
  | { acao: "transcrever"; projeto_id: string; audio: string; formato: string }
  /** Sem `palpite`, o guia parte do escopo detalhado. */
  | { acao: "guia"; projeto_id: string; palpite?: number }
  | { acao: "ajuda"; projeto_id: string; etapa_id: string };

export interface Avanco {
  percentual: number;
  etapa: string;
}

type Evento = { avanco: Avanco } | { fim: { dados: unknown; status: number } };

const SEM_RESPOSTA = "A conexão com a IA caiu. O que você escreveu continua aqui. Tente de novo.";

/** Chama a função de IA do guia. O progresso chega em partes, e o resultado vem no fim. */
export async function chamarGuia<T = unknown>(
  pedido: PedidoGuia,
  aoAvancar?: (avanco: Avanco) => void
): Promise<T> {
  const { data, error } = await supabase.functions.invoke("guia-projeto", { body: pedido });
  if (error) {
    const corpo = error.context instanceof Response ? await error.context.json().catch(() => null) : null;
    throw new Error(corpo?.error || SEM_RESPOSTA);
  }
  const leitor = data instanceof Response ? data.body?.getReader() : undefined;
  if (!leitor) throw new Error(SEM_RESPOSTA);
  const decodificador = new TextDecoder();
  let resto = "";
  while (true) {
    const { done, value } = await leitor.read().catch(() => {
      throw new Error(SEM_RESPOSTA);
    });
    if (done) throw new Error(SEM_RESPOSTA);
    resto += decodificador.decode(value, { stream: true });
    const eventos = resto.split("\n\n");
    resto = eventos.pop() ?? "";
    for (const e of eventos) {
      const evento = JSON.parse(e.replace(/^data: /, "")) as Evento;
      if ("avanco" in evento) {
        aoAvancar?.(evento.avanco);
        continue;
      }
      const { dados, status } = evento.fim;
      if (status !== 200) throw new Error((dados as { error?: string }).error || SEM_RESPOSTA);
      return dados as T;
    }
  }
}
