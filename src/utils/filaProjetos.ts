import type { EstadoProjeto, Projeto } from "../types/database";
import { etapaAtual, linkPublicado, modoDe } from "../../supabase/functions/_shared/guiaProjeto.ts";

export const projetoEm = (projetos: Projeto[], estado: EstadoProjeto) =>
  projetos.find((p) => p.estado === estado);

/** Fila FIFO: quem entrou primeiro sai primeiro. */
export const filaOrdenada = (projetos: Projeto[]) =>
  projetos
    .filter((p) => p.estado === "fila")
    .sort((a, b) => Date.parse(a.entrou_na_fila_em) - Date.parse(b.entrou_na_fila_em));

/**
 * Quem pode entrar em planejamento. `proximo` é o primeiro da fila.
 * `substituto` só existe quando o primeiro pode esperar (índice 0) e há
 * uma ideia que não pode (índice 1) mais atrás.
 */
export function candidatosAoPlanejamento(projetos: Projeto[]) {
  if (projetoEm(projetos, "planejamento")) return { proximo: null, substituto: null };
  const fila = filaOrdenada(projetos);
  const proximo = fila[0] ?? null;
  const substituto = proximo && !proximo.fixa ? fila.find((p) => p.fixa) ?? null : null;
  return { proximo, substituto };
}

/** Diz também como liberar a vaga. Só cabe um arquivado, então arquivar nem sempre dá. */
const execucaoOcupada = (projetos: Projeto[]) =>
  `Já existe um projeto em execução. Para liberar a vaga, ${
    projetoEm(projetos, "arquivado") ? "publique esse projeto ou encerre em" : "arquive esse projeto em"
  } Configurações, na parte Meus Projetos.`;

/** Motivo que impede a mudança, ou null quando ela é permitida. */
export function motivoBloqueio(
  projetos: Projeto[],
  projeto: Projeto,
  destino: EstadoProjeto
): string | null {
  const de = projeto.estado;
  const ocupado = (estado: EstadoProjeto) => projetoEm(projetos, estado);

  if (destino === "encerrado") {
    return ["fila", "publicado", "encerrado"].includes(de) ? "Este projeto não está em andamento." : null;
  }
  if (de === "fila" && destino === "planejamento") {
    const { proximo, substituto } = candidatosAoPlanejamento(projetos);
    if (ocupado("planejamento")) return "Já existe um projeto em planejamento.";
    return projeto.id === proximo?.id || projeto.id === substituto?.id
      ? null
      : "Ainda não é a vez desta ideia na fila.";
  }
  if (de === "planejamento" && (destino === "execucao" || destino === "hibernando")) {
    if (etapaAtual(projeto.respostas, "planejamento", projeto.descoberta)) return "Termine o planejamento primeiro.";
    if (ocupado(destino)) {
      return destino === "execucao"
        ? execucaoOcupada(projetos)
        : "Já existe um projeto hibernando.";
    }
    return null;
  }
  if ((de === "hibernando" || de === "arquivado") && destino === "execucao") {
    return ocupado("execucao") ? execucaoOcupada(projetos) : null;
  }
  if (de === "execucao" && destino === "arquivado") {
    return ocupado("arquivado") ? "Já existe um projeto arquivado." : null;
  }
  if (de === "execucao" && destino === "publicado") {
    if (etapaAtual(projeto.respostas, "execucao", projeto.descoberta)) return "Termine as etapas da execução primeiro.";
    return linkPublicado(projeto.respostas)
      ? null
      : "Falta o link do projeto. Abra a etapa Publicação e cole o endereço do site ou do repositório.";
  }
  return "Essa mudança não faz parte do fluxo.";
}

/** Como a pessoa trabalhou no projeto mais recente, para já vir marcado no próximo. */
export function trabalhoAnterior(projetos: Projeto[], projetoId: string) {
  const [ultimo] = projetos
    .filter((p) => {
      const t = p.descoberta?.trabalho;
      return p.id !== projetoId && t && (t.ferramenta === "nenhuma" || modoDe(t));
    })
    .sort((a, b) => Date.parse(b.atualizado_em) - Date.parse(a.atualizado_em));
  return ultimo && { titulo: ultimo.titulo, trabalho: ultimo.descoberta.trabalho! };
}
