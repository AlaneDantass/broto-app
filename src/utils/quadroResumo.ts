import type { Projeto } from "../types/database";
import {
  PREPARO,
  colunaDa,
  comRelatos,
  etapaAtual,
  etapasDoProjeto,
  tarefasAgora,
  type Relato,
} from "../../supabase/functions/_shared/guiaProjeto.ts";

export interface CartaoResumo {
  id: string;
  titulo: string;
  /** Vazio quando não há nada a dizer além do título. */
  detalhe: string;
}

export interface QuadroResumo {
  agora: CartaoResumo[];
  fazer: CartaoResumo[];
  /** Da mais recente para a mais antiga na ordem da trilha. */
  feito: CartaoResumo[];
  prontas: number;
  total: number;
  /** As etapas do projeto ainda não foram montadas: o total não quer dizer nada. */
  preparando: boolean;
}

/** O andamento do projeto em três colunas, pelas mesmas regras do guia. */
export function quadroResumo(projeto: Projeto, relatos: Relato[]): QuadroResumo {
  const { descoberta } = projeto;
  const fase = projeto.estado === "execucao" ? "execucao" : "planejamento";
  const respostas = comRelatos(projeto.respostas, relatos);
  const preparando = fase === "planejamento" && !PREPARO.every((id) => respostas[id]?.situacao);
  const etapas = etapasDoProjeto(descoberta).filter((e) => PREPARO.includes(e.id) === preparando);
  const atual = etapaAtual(respostas, fase, descoberta)?.id;
  const quadro: QuadroResumo = { agora: [], fazer: [], feito: [], prontas: 0, total: etapas.length, preparando };

  for (const etapa of etapas) {
    const resposta = respostas[etapa.id];
    const coluna = colunaDa(resposta);
    const cartao = { id: etapa.id, titulo: etapa.titulo, detalhe: "" };
    if (coluna === "feito") {
      quadro.feito.unshift({ ...cartao, detalhe: resposta?.situacao === "pulada" ? "Pulada" : "" });
      continue;
    }
    const tarefas = tarefasAgora(etapa, respostas, relatos);
    const feitas = tarefas.filter((t) => t.situacao === "feita").length;
    const contagem = tarefas.length ? `${feitas} de ${tarefas.length} ${tarefas.length === 1 ? "tarefa" : "tarefas"}` : "";
    if (coluna === "aval") {
      quadro.agora.push({ ...cartao, detalhe: "Esperando seu aval" });
    } else if (coluna === "fazendo" || etapa.id === atual) {
      const fazendo = tarefas.find((t) => t.situacao === "fazendo");
      const proxima = tarefas.find((t) => t.situacao === "falta");
      const vez = fazendo ? `Fazendo: ${fazendo.titulo}` : proxima ? `Próxima: ${proxima.titulo}` : "";
      quadro.agora.push({ ...cartao, detalhe: [contagem, vez].filter(Boolean).join(". ") });
    } else {
      quadro.fazer.push({ ...cartao, detalhe: contagem });
    }
  }
  quadro.prontas = quadro.feito.length;
  return quadro;
}
