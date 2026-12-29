import type { SupabaseClient } from "jsr:@supabase/supabase-js@2";
import {
  hasActiveGoogleIntegration,
  pullFromGoogle,
  syncCreateToGoogle,
  syncDeleteToGoogle,
  syncUpdateToGoogle,
  type EventoBroto,
} from "../_shared/googleCalendar.ts";
import {
  modoDe,
  PREPARO,
  colunaDa,
  comRelatos,
  etapaAtual,
  etapasDoProjeto,
  montarPrompt,
  MAX_ETAPAS_PLANO,
  MAX_TAREFAS,
  tarefasAgora,
  temConteudo,
  trilhaComTarefas,
  trilhaPadrao,
  ultimoRelato,
  validarPlano,
  type Descoberta,
  type EtapaGuia,
  type FaseGuia,
  type Relato,
  type RespostasGuia,
} from "../_shared/guiaProjeto.ts";

export interface McpToolDefinition {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

type Args = Record<string, unknown>;
/** Vem do token. `escopo` "projetos" só enxerga o guia de projetos. */
export interface Acesso {
  escopo: string;
  nome: string;
}
type ToolHandler = (
  supabase: SupabaseClient,
  usuarioId: string,
  args: Args,
  acesso: Acesso
) => Promise<unknown>;

function str(val: unknown): string | undefined {
  return typeof val === "string" && val.trim() !== "" ? val.trim() : undefined;
}

function num(val: unknown): number | undefined {
  return typeof val === "number" && Number.isFinite(val) ? val : undefined;
}

function bool(val: unknown): boolean | undefined {
  return typeof val === "boolean" ? val : undefined;
}

function pickDefined(source: Args, allowedKeys: string[]): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of allowedKeys) {
    if (source[key] !== undefined) out[key] = source[key];
  }
  return out;
}

function requireId(args: Args, field = "id"): string {
  const val = str(args[field]);
  if (!val) throw new Error(`Campo obrigatório ausente: ${field}`);
  return val;
}

async function assertOwnership(
  supabase: SupabaseClient,
  table: "blocos" | "tasks",
  id: string,
  usuarioId: string,
  label: string
): Promise<void> {
  const { data, error } = await supabase
    .from(table)
    .select("id")
    .eq("id", id)
    .eq("usuario_id", usuarioId)
    .maybeSingle();

  if (error) {
    throw new Error(`Erro ao validar posse de ${label}: ${error.message}`);
  }
  if (!data?.id) {
    throw new Error(`${label} não encontrado ou não pertence ao usuário.`);
  }
}

function validateHttpUrl(rawUrl: string): string {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error("URL inválida. Use um endereço completo com http:// ou https://.");
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("Protocolo de URL não permitido. Use apenas http:// ou https://.");
  }
  return parsed.toString();
}

function todayDateLocal(): string {
  // America/Sao_Paulo / Fortaleza (-03:00) fallback when client omits date
  const now = new Date(Date.now() - 3 * 60 * 60 * 1000);
  return now.toISOString().slice(0, 10);
}

function hhmmToMinutes(hhmm: string): number {
  const match = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!match) throw new Error(`Horário inválido (${hhmm}). Use HH:MM.`);
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h < 0 || h > 23 || m < 0 || m > 59) throw new Error(`Horário fora do intervalo: ${hhmm}`);
  return h * 60 + m;
}

async function getOrCreateHiddenSemBlocoId(
  supabase: SupabaseClient,
  usuarioId: string
): Promise<string> {
  const { data: existing } = await supabase
    .from("blocos")
    .select("id")
    .eq("usuario_id", usuarioId)
    .eq("nome", "__sem_bloco__")
    .limit(1)
    .maybeSingle();

  if (existing?.id) return existing.id as string;

  const { data: created, error } = await supabase
    .from("blocos")
    .insert({
      usuario_id: usuarioId,
      nome: "__sem_bloco__",
      descricao: "Bloco interno para tarefas sem bloco",
      categoria: "Personal",
      icone: "Sprout",
      meta_total: 1,
      meta_atual: 0,
      meta_label: "Tarefas",
      ordem: 9999,
      ativo: false,
    })
    .select("id")
    .single();

  if (error || !created?.id) {
    throw new Error(error?.message || "Não foi possível preparar bloco padrão para tarefa avulsa.");
  }
  return created.id as string;
}

async function trySyncGoogle(
  fn: () => Promise<unknown>
): Promise<{ synced: boolean; google_event_id?: string; note?: string }> {
  try {
    const res = await fn();
    const googleId =
      res && typeof res === "object" && "google_event_id" in res
        ? String((res as { google_event_id: string }).google_event_id)
        : undefined;
    return { synced: true, google_event_id: googleId };
  } catch (err) {
    return {
      synced: false,
      note: err instanceof Error ? err.message : "Falha na sincronização Google",
    };
  }
}

const MAX_RELATOS = 600;

async function lerRelatos(supabase: SupabaseClient, usuarioId: string, projetoId: string): Promise<Relato[]> {
  const { data, error } = await supabase
    .from("projeto_relatos")
    .select("id, etapa_id, tarefa_id, situacao, resumo, teste, link, agente, criado_em")
    .eq("projeto_id", projetoId)
    .eq("usuario_id", usuarioId);
  if (error) throw new Error("Não consegui ler o andamento do projeto. Tente de novo.");
  return (data || []) as Relato[];
}

type NovoRelato = Pick<Relato, "etapa_id" | "situacao" | "resumo"> & Partial<Pick<Relato, "tarefa_id" | "teste" | "link">>;

async function gravarRelato(
  supabase: SupabaseClient,
  usuarioId: string,
  p: { id: string; relatos: Relato[] },
  acesso: Acesso,
  novo: NovoRelato
) {
  if (p.relatos.length >= MAX_RELATOS) throw new Error("Este projeto chegou ao limite de avisos. Fale com a pessoa.");
  const { error } = await supabase.from("projeto_relatos").insert({
    usuario_id: usuarioId,
    projeto_id: p.id,
    ...novo,
    // O nome do acesso é "Ferramenta: Projeto".
    agente: acesso.nome.split(":")[0].trim().slice(0, 50) || "IA",
  });
  if (error) throw new Error("Não consegui registrar o avanço. Tente de novo.");
}

interface ProjetoAberto {
  id: string;
  titulo: string;
  descricao: string;
  fase: FaseGuia;
  descoberta: Descoberta;
  /** O que a pessoa gravou, sem os avisos da IA. */
  minhas: RespostasGuia;
  respostas: RespostasGuia;
  relatos: Relato[];
}

/** Projeto em andamento, já com o que a IA marcou. */
async function abrirProjeto(supabase: SupabaseClient, usuarioId: string, projetoId: string): Promise<ProjetoAberto> {
  const { data, error } = await supabase
    .from("projetos")
    .select("id, titulo, descricao, estado, respostas, descoberta")
    .eq("id", projetoId)
    .eq("usuario_id", usuarioId)
    .maybeSingle();
  if (error) throw new Error("Não consegui ler o projeto. Confira o projeto_id em get_projeto_atual.");
  if (!data) throw new Error("Projeto não encontrado.");
  if (data.estado !== "planejamento" && data.estado !== "execucao") {
    throw new Error("Este projeto não está em andamento. A pessoa muda isso na tela do Broto.");
  }
  return montarAberto(data, await lerRelatos(supabase, usuarioId, projetoId));
}

const montarAberto = (p: Record<string, unknown>, relatos: Relato[]): ProjetoAberto => ({
  id: p.id as string,
  titulo: p.titulo as string,
  descricao: p.descricao as string,
  fase: p.estado as FaseGuia,
  descoberta: p.descoberta as Descoberta,
  minhas: p.respostas as RespostasGuia,
  respostas: comRelatos(p.respostas as RespostasGuia, relatos),
  relatos,
});

async function quemDefine(supabase: SupabaseClient, usuarioId: string): Promise<"broto" | "ia"> {
  const { data, error } = await supabase
    .from("configuracoes_usuario")
    .select("etapas_definidas_por")
    .eq("usuario_id", usuarioId)
    .maybeSingle();
  if (error) throw new Error("Não consegui ler as preferências da pessoa. Tente de novo.");
  return data?.etapas_definidas_por === "ia" ? "ia" : "broto";
}

const etapasDeTrabalho = (p: ProjetoAberto) => etapasDoProjeto(p.descoberta).filter((e) => !PREPARO.includes(e.id));

/** O que a IA faz agora, em uma frase. */
function proximoPasso(p: ProjetoAberto, define: "broto" | "ia"): string {
  const etapa = etapaAtual(p.respostas, p.fase, p.descoberta);
  if (!etapa) return "Esta fase terminou. Diga à pessoa para escolher o próximo passo na tela do Broto.";
  if (etapa.id === "etapas" && define === "ia") {
    return "Monte as etapas e as tarefas a partir da orientacao, mostre à pessoa e envie com enviar_plano.";
  }
  if (PREPARO.includes(etapa.id)) return `Espere: a pessoa ainda precisa terminar "${etapa.titulo}" na tela do Broto.`;
  if (etapa.id === "fechamento") {
    return "Ajude a colocar o projeto no ar. Ao terminar, use relatar_avanco com situacao aval. Quem cola o link e publica é a pessoa.";
  }
  const pedido = p.respostas[etapa.id]?.pedido;
  if (pedido) return `Em "${etapa.titulo}" (${etapa.id}), resolva primeiro o ajuste que a pessoa pediu: ${pedido}`;
  const tarefas = tarefasAgora(etapa, p.respostas, p.relatos);
  const tarefa = tarefas.find((t) => t.situacao === "fazendo") ?? tarefas.find((t) => t.situacao === "falta");
  if (tarefa) return `Etapa "${etapa.titulo}" (${etapa.id}), tarefa "${tarefa.titulo}" (${tarefa.id}).`;
  if (etapa.id === "construcao" && !tarefas.length) {
    return 'Divida a Construção em tarefas pequenas com definir_tarefas, etapa_id "construcao". Depois comece pela primeira.';
  }
  return `Etapa "${etapa.titulo}" (${etapa.id}). ${etapa.objetivo}`;
}

/** A IA pode mexer nesta etapa agora? */
function conferirEtapa(p: ProjetoAberto, etapaId: string): EtapaGuia {
  const etapas = etapasDeTrabalho(p);
  const etapa = etapas.find((e) => e.id === etapaId);
  if (!etapa) throw new Error(`Etapa não encontrada. Use um destes ids: ${etapas.map((e) => e.id).join(", ")}.`);
  if (p.fase !== etapa.fase) {
    throw new Error(`"${etapa.titulo}" não está aberta agora. O projeto está em ${p.fase === "planejamento" ? "planejamento" : "execução"}.`);
  }
  if (!modoDe(p.descoberta.trabalho)) {
    throw new Error('A pessoa ainda não escolheu como trabalhar. Peça para ela abrir "Como você vai trabalhar" no Broto.');
  }
  if (p.respostas[etapaId]?.situacao) throw new Error(`"${etapa.titulo}" já foi concluída. Só a pessoa pode reabrir.`);
  return etapa;
}

export const TOOL_DEFINITIONS: McpToolDefinition[] = [
  {
    name: "get_resumo_dia",
    description:
      "Retorna a visão completa do dia no Broto: tarefa em foco, tarefas pendentes/em andamento, eventos do calendário do dia, blocos do dia, datas importantes próximas, pensamentos não triados e blocos de rotina semanal.",
    inputSchema: {
      type: "object",
      properties: {
        data: {
          type: "string",
          description: "Data no formato YYYY-MM-DD (padrão: hoje).",
        },
      },
    },
  },
  {
    name: "list_blocos",
    description: "Lista os blocos (projetos/áreas) do usuário no Broto.",
    inputSchema: {
      type: "object",
      properties: {
        incluir_arquivados: {
          type: "boolean",
          description: "Se true, inclui blocos com ativo=false (padrão: true).",
        },
      },
    },
  },
  {
    name: "create_bloco",
    description: "Cria um novo bloco (projeto ou área de foco) no Broto.",
    inputSchema: {
      type: "object",
      required: ["nome"],
      properties: {
        nome: { type: "string" },
        descricao: { type: "string" },
        categoria: { type: "string", description: "Ex.: Learning, Career, Personal, Leisure." },
        icone: { type: "string", description: "Nome do ícone Lucide (ex.: Sprout, BookOpen)." },
        meta_label: { type: "string" },
        meta_atual: { type: "number" },
        meta_total: { type: "number" },
        ativo: { type: "boolean", description: "Padrão: true." },
      },
    },
  },
  {
    name: "update_bloco",
    description: "Atualiza ou arquiva/reativa um bloco existente.",
    inputSchema: {
      type: "object",
      required: ["id"],
      properties: {
        id: { type: "string" },
        nome: { type: "string" },
        descricao: { type: "string" },
        categoria: { type: "string" },
        icone: { type: "string" },
        meta_label: { type: "string" },
        meta_atual: { type: "number" },
        meta_total: { type: "number" },
        ativo: { type: "boolean" },
        ordem: { type: "number" },
      },
    },
  },
  {
    name: "delete_bloco",
    description: "Remove permanentemente um bloco (e suas tasks/anotações vinculadas). Confirme antes.",
    inputSchema: {
      type: "object",
      required: ["id"],
      properties: { id: { type: "string" } },
    },
  },
  {
    name: "manage_bloco_do_dia",
    description: "Gerencia os blocos planejados na tela Hoje (listar, adicionar, marcar concluído, mudar prioridade ou remover).",
    inputSchema: {
      type: "object",
      required: ["action"],
      properties: {
        action: { type: "string", enum: ["list", "add", "update", "remove"] },
        id: { type: "string", description: "ID do registro em blocos_do_dia (para update/remove)." },
        bloco_id: { type: "string", description: "ID do bloco (para add)." },
        data: { type: "string", description: "YYYY-MM-DD (padrão: hoje)." },
        prioridade: { type: ["string", "null"], enum: ["urgente", "bloqueadora", "importante", null] },
        concluido: { type: "boolean" },
        ordem: { type: "number" },
      },
    },
  },
  {
    name: "list_tasks",
    description: "Lista tarefas do usuário com filtros opcionais por bloco, status, foco ou data de prazo.",
    inputSchema: {
      type: "object",
      properties: {
        bloco_id: { type: "string" },
        status: { type: "string", enum: ["pendente", "em_andamento", "concluida"] },
        apenas_foco: { type: "boolean" },
        prazo_data: { type: "string", description: "YYYY-MM-DD" },
        limite: { type: "number", description: "Padrão: 50, máx: 200." },
      },
    },
  },
  {
    name: "create_task",
    description: "Cria uma nova tarefa no Broto (vinculada a um bloco ou avulsa).",
    inputSchema: {
      type: "object",
      required: ["titulo"],
      properties: {
        titulo: { type: "string" },
        bloco_id: { type: ["string", "null"] },
        descricao: { type: "string" },
        status: { type: "string", enum: ["pendente", "em_andamento", "concluida"] },
        prioridade: { type: ["string", "null"], enum: ["urgente", "bloqueadora", "importante", null] },
        energia_estimada: { type: "number", description: "1 a 5" },
        contexto: { type: "string" },
        pomodoros_estimados: { type: "number" },
        tempo_estimado_minutos: { type: "number" },
        prazo_data: { type: "string", description: "YYYY-MM-DD" },
        prazo_hora: { type: "string", description: "HH:MM" },
        prazo_local: { type: "string" },
        notas: { type: "string" },
        foco_atual: { type: "boolean" },
        is_programming: { type: "boolean" },
        branch_git: { type: "string" },
        commit_git: { type: "string" },
      },
    },
  },
  {
    name: "update_task",
    description: "Atualiza campos de uma tarefa (título, status, prazo, notas, prioridade, bloco, etc.).",
    inputSchema: {
      type: "object",
      required: ["id"],
      properties: {
        id: { type: "string" },
        bloco_id: { type: ["string", "null"] },
        titulo: { type: "string" },
        descricao: { type: "string" },
        status: { type: "string", enum: ["pendente", "em_andamento", "concluida"] },
        prioridade: { type: ["string", "null"], enum: ["urgente", "bloqueadora", "importante", null] },
        energia_estimada: { type: "number" },
        contexto: { type: "string" },
        pomodoros_estimados: { type: "number" },
        tempo_estimado_minutos: { type: "number" },
        prazo_data: { type: ["string", "null"] },
        prazo_hora: { type: ["string", "null"] },
        prazo_local: { type: ["string", "null"] },
        notas: { type: "string" },
        is_programming: { type: "boolean" },
        branch_git: { type: "string" },
        commit_git: { type: "string" },
      },
    },
  },
  {
    name: "delete_task",
    description: "Exclui permanentemente uma tarefa. Confirme antes com o usuário.",
    inputSchema: {
      type: "object",
      required: ["id"],
      properties: { id: { type: "string" } },
    },
  },
  {
    name: "definir_foco_task",
    description: "Define uma tarefa como foco atual único do usuário (desmarca as demais) ou remove o foco.",
    inputSchema: {
      type: "object",
      required: ["id"],
      properties: {
        id: { type: "string" },
        ativo: { type: "boolean", description: "Padrão: true. Use false para limpar o foco." },
      },
    },
  },
  {
    name: "registrar_tempo_task",
    description: "Adiciona minutos gastos e/ou pomodoros concluídos a uma tarefa.",
    inputSchema: {
      type: "object",
      required: ["id"],
      properties: {
        id: { type: "string" },
        minutos_adicionais: { type: "number", description: "Minutos a somar em tempo_gasto_minutos." },
        pomodoros_adicionais: { type: "number", description: "Pomodoros a somar em pomodoros_concluidos." },
        concluir: { type: "boolean", description: "Se true, marca status como 'concluida'." },
      },
    },
  },
  {
    name: "manage_checklist_item",
    description: "Lista, cria, alterna, edita ou exclui subitens (checklist) de uma tarefa.",
    inputSchema: {
      type: "object",
      required: ["action"],
      properties: {
        action: { type: "string", enum: ["list", "create", "update", "delete"] },
        task_id: { type: "string", description: "Obrigatório para list/create." },
        id: { type: "string", description: "Obrigatório para update/delete." },
        texto: { type: "string" },
        concluido: { type: "boolean" },
        ordem: { type: "number" },
      },
    },
  },
  {
    name: "list_eventos",
    description: "Lista eventos do calendário do Broto por intervalo de datas ou data única.",
    inputSchema: {
      type: "object",
      properties: {
        data: { type: "string", description: "YYYY-MM-DD (filtra dia exato)." },
        data_inicio: { type: "string", description: "YYYY-MM-DD" },
        data_fim: { type: "string", description: "YYYY-MM-DD" },
        limite: { type: "number", description: "Padrão: 50." },
      },
    },
  },
  {
    name: "create_evento",
    description:
      "Cria um evento no calendário do Broto e sincroniza automaticamente com o Google Calendar se a integração estiver ativa.",
    inputSchema: {
      type: "object",
      required: ["titulo", "data"],
      properties: {
        titulo: { type: "string" },
        data: { type: "string", description: "YYYY-MM-DD" },
        hora: { type: "string", description: "Hora inicial HH:MM (opcional para dia inteiro)." },
        duracao_minutos: {
          type: "number",
          description: "Duração em minutos usada ao sincronizar com Google Calendar (padrão: 60).",
        },
        tipo: {
          type: "string",
          enum: ["Work Blocks", "Personal Sanctuary", "Future Ideas"],
          description: "Padrão: 'Work Blocks'.",
        },
        cor: { type: "string", description: "Hex opcional (ex.: #457B9D para Estudos, #577E44 para Pessoal)." },
        bloco_id: { type: "string" },
        descricao: { type: "string", description: "Descrição opcional enviada ao Google Calendar." },
        sincronizar_google: { type: "boolean", description: "Padrão: true." },
      },
    },
  },
  {
    name: "update_evento",
    description: "Atualiza um evento do calendário do Broto e reflete no Google Calendar se vinculado.",
    inputSchema: {
      type: "object",
      required: ["id"],
      properties: {
        id: { type: "string" },
        titulo: { type: "string" },
        data: { type: "string", description: "YYYY-MM-DD" },
        hora: { type: ["string", "null"], description: "HH:MM ou null." },
        duracao_minutos: { type: "number" },
        tipo: { type: "string", enum: ["Work Blocks", "Personal Sanctuary", "Future Ideas"] },
        cor: { type: "string" },
        bloco_id: { type: ["string", "null"] },
      },
    },
  },
  {
    name: "delete_evento",
    description: "Remove um evento do calendário do Broto e do Google Calendar (se vinculado).",
    inputSchema: {
      type: "object",
      required: ["id"],
      properties: { id: { type: "string" } },
    },
  },
  {
    name: "sync_google_calendar",
    description: "Importa novos eventos do Google Calendar para o calendário do Broto (pull).",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "manage_rotina_semanal",
    description:
      "Gerencia blocos da Rotina Semanal (salvos em configuracoes_usuario.eventos_rotina_semanal), como blocos recorrentes de estudo ou trabalho com horário início/fim.",
    inputSchema: {
      type: "object",
      required: ["action"],
      properties: {
        action: { type: "string", enum: ["list", "upsert", "delete"] },
        id: { type: "string", description: "ID do bloco na rotina (gerado automaticamente no upsert se omitido)." },
        dia: { type: "number", description: "Dia da semana: 0=Domingo .. 6=Sábado." },
        hora_inicio: { type: "string", description: "HH:MM (ex.: 09:00)." },
        hora_fim: { type: "string", description: "HH:MM (ex.: 12:00)." },
        titulo: { type: "string" },
        cor: { type: "string", description: "Hex (ex.: #457B9D)." },
        semana_inicio: { type: "string", description: "YYYY-MM-DD opcional para bloco específico da semana." },
        descricao: { type: "string" },
      },
    },
  },
  {
    name: "manage_anotacao",
    description: "Lista, cria, atualiza ou exclui anotações vinculadas a um bloco.",
    inputSchema: {
      type: "object",
      required: ["action"],
      properties: {
        action: { type: "string", enum: ["list", "create", "update", "delete"] },
        id: { type: "string" },
        bloco_id: { type: "string" },
        titulo: { type: "string" },
        conteudo: { type: "string" },
      },
    },
  },
  {
    name: "manage_link_bloco",
    description: "Lista, cria ou remove links de referência de um bloco.",
    inputSchema: {
      type: "object",
      required: ["action"],
      properties: {
        action: { type: "string", enum: ["list", "create", "delete"] },
        id: { type: "string" },
        bloco_id: { type: "string" },
        titulo: { type: "string" },
        url: { type: "string" },
        ordem: { type: "number" },
      },
    },
  },
  {
    name: "manage_data_importante",
    description: "Lista, cria, atualiza (incluindo marcar como lida) ou exclui datas importantes de um bloco.",
    inputSchema: {
      type: "object",
      required: ["action"],
      properties: {
        action: { type: "string", enum: ["list", "create", "update", "delete"] },
        id: { type: "string" },
        bloco_id: { type: "string" },
        titulo: { type: "string" },
        descricao: { type: "string" },
        data: { type: "string", description: "YYYY-MM-DD" },
        lida: { type: "boolean" },
      },
    },
  },
  {
    name: "manage_pensamentos",
    description:
      "Captura pensamentos rápidos (Inbox), lista pensamentos pendentes ou faz triagem convertendo opcionalmente em task, ideia ou anotação.",
    inputSchema: {
      type: "object",
      required: ["action"],
      properties: {
        action: { type: "string", enum: ["list", "capturar", "triar", "delete"] },
        id: { type: "string", description: "ID do pensamento (para triar/delete)." },
        incluir_triados: { type: "boolean", description: "Para list (padrão: false)." },
        titulo: { type: "string" },
        detalhes: { type: "string" },
        categoria: { type: "string", enum: ["ideia", "tarefa", "nota"] },
        converter_para: {
          type: "string",
          enum: ["task", "ideia", "anotacao", "arquivar"],
          description: "Para triar: cria o item destino automaticamente ou apenas marca como triado.",
        },
        bloco_id: { type: "string", description: "Bloco destino ao converter para task ou anotacao." },
      },
    },
  },
  {
    name: "manage_desvios",
    description: "Lista, registra ou resolve/reabre itens no Quadro de Desvios.",
    inputSchema: {
      type: "object",
      required: ["action"],
      properties: {
        action: { type: "string", enum: ["list", "capturar", "resolver", "delete"] },
        id: { type: "string" },
        texto: { type: "string" },
        origem_texto: { type: "string" },
        origem_task_id: { type: "string" },
        tag: { type: "string" },
        concluido: { type: "boolean", description: "Para resolver (padrão: true) ou filtrar list." },
      },
    },
  },
  {
    name: "manage_ideias_futuras",
    description: "Lista, cria, atualiza ou exclui ideias futuras (Galeria de Ideias / Someday).",
    inputSchema: {
      type: "object",
      required: ["action"],
      properties: {
        action: { type: "string", enum: ["list", "create", "update", "delete"] },
        id: { type: "string" },
        titulo: { type: "string" },
        descricao: { type: "string" },
        tag: { type: "string" },
        imagem_url: { type: "string" },
      },
    },
  },
  {
    name: "get_projeto_atual",
    description:
      "Lê os projetos em planejamento e em execução no guia do Broto, com o modo de trabalho, as etapas, a atual, as decisões já tomadas e o que a IA pode ou não fazer. Consulte antes de ajudar num projeto e respeite os limites.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "enviar_plano",
    description:
      `Define as etapas e as tarefas do projeto no Broto. Só funciona quando a pessoa escolheu que a IA dela define as etapas e o projeto está em planejamento. Use a orientacao de get_projeto_atual e não crie funcionalidade que ela não pediu. No máximo ${MAX_ETAPAS_PLANO} etapas. O Broto põe Publicação no fim. Enviar de novo troca o plano e mantém o que já foi feito.`,
    inputSchema: {
      type: "object",
      properties: {
        projeto_id: { type: "string", description: "id devolvido por get_projeto_atual" },
        etapas: {
          type: "array",
          maxItems: MAX_ETAPAS_PLANO,
          description: "Em ordem: primeiro as de planejamento, depois as de execução",
          items: {
            type: "object",
            properties: {
              id: {
                type: "string",
                enum: ["referencias", "alinhamento", "visual", "arquitetura", "tarefas", "construcao", "revisao", "fechamento"],
                description: "Só para usar uma etapa pronta do Broto. Nesse caso, basta id, motivo e tarefas. alinhamento é o Escopo.",
              },
              titulo: { type: "string", maxLength: 60 },
              fase: { type: "string", enum: ["planejamento", "execucao"] },
              objetivo: { type: "string", maxLength: 300, description: "Para um iniciante: o que esta etapa resolve" },
              pronto_quando: { type: "string", maxLength: 300, description: "Algo que a pessoa consegue ver ou testar" },
              motivo: { type: "string", maxLength: 300, description: "Por que este projeto precisa desta etapa" },
              tarefas: {
                type: "array",
                maxItems: MAX_TAREFAS,
                items: { type: "string", maxLength: 160 },
                description: "Partes pequenas, em ordem. Cada uma deixa algo que dá para ver ou testar.",
              },
            },
          },
        },
      },
      required: ["projeto_id", "etapas"],
    },
  },
  {
    name: "definir_tarefas",
    description:
      "Divide uma etapa aberta em tarefas pequenas, ou refaz a divisão. As tarefas já feitas continuam. Cada tarefa deixa algo que a pessoa consegue ver ou testar.",
    inputSchema: {
      type: "object",
      properties: {
        projeto_id: { type: "string", description: "id devolvido por get_projeto_atual" },
        etapa_id: { type: "string", description: "id da etapa, devolvido por get_projeto_atual" },
        tarefas: { type: "array", minItems: 1, maxItems: MAX_TAREFAS, items: { type: "string", maxLength: 160 } },
      },
      required: ["projeto_id", "etapa_id", "tarefas"],
    },
  },
  {
    name: "relatar_avanco",
    description:
      "Marca no Broto onde o projeto está. Use fazendo ao começar e feito ao terminar cada tarefa. Quando todas as tarefas terminam, o Broto conclui a etapa e abre a próxima. Em etapa sem tarefas, marque a etapa inteira. Só marque feito o que você conferiu de verdade. Use aval quando só a pessoa pode decidir ou fazer. Publicação sempre fica com a pessoa.",
    inputSchema: {
      type: "object",
      properties: {
        projeto_id: { type: "string", description: "id devolvido por get_projeto_atual" },
        etapa_id: { type: "string", description: "id da etapa, devolvido por get_projeto_atual" },
        tarefa_id: { type: "string", description: "id da tarefa, devolvido por get_projeto_atual. Obrigatório em feito quando a etapa tem tarefas abertas." },
        situacao: { type: "string", enum: ["fazendo", "feito", "aval"] },
        resumo: {
          type: "string",
          maxLength: 600,
          description:
            "Em português simples, para um iniciante: o que vai fazer ou o que fez, e o que isso significa no projeto. Em aval, diga o que a pessoa precisa decidir ou fazer.",
        },
        como_testou: {
          type: "string",
          maxLength: 400,
          description: "Obrigatório em feito: o que você rodou ou abriu e o que viu. Em etapa de conversa, o que a pessoa decidiu.",
        },
        link: { type: "string", maxLength: 500, description: "Endereço ou caminho do arquivo gerado, se houver" },
      },
      required: ["projeto_id", "etapa_id", "situacao", "resumo"],
    },
  },
  {
    name: "get_configuracoes",
    description: "Lê configurações do usuário (Pomodoro, horários, acessibilidade sensorial) e perfil básico.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "update_configuracoes",
    description: "Atualiza preferências do usuário (Pomodoro, horários do dia, tema e acessibilidade).",
    inputSchema: {
      type: "object",
      properties: {
        horario_inicio_dia: { type: "string" },
        horario_fim_dia: { type: "string" },
        duracao_pomodoro_minutos: { type: "number" },
        duracao_pausa_curta_minutos: { type: "number" },
        duracao_pausa_longa_minutos: { type: "number" },
        pomodoros_ate_pausa_longa: { type: "number" },
        modo_continuo_ativo: { type: "boolean" },
        tema: { type: "string", enum: ["claro", "escuro", "alto_contraste", "noturno_ultra_suave"] },
        lembretes_transicao_ativo: { type: "boolean" },
        poucas_cores_pouco_texto_ativo: { type: "boolean" },
        reduzir_animacoes_ativo: { type: "boolean" },
        som_recompensa_ativo: { type: "boolean" },
        inicio_automatico_pausa_ativo: { type: "boolean" },
        modo_preto_branco_ativo: { type: "boolean" },
      },
    },
  },
];

const HANDLERS: Record<string, ToolHandler> = {
  async get_resumo_dia(supabase, usuarioId, args) {
    const data = str(args.data) || todayDateLocal();
    const [tasksRes, eventosRes, blocosDiaRes, datasRes, pensamentosRes, configRes] =
      await Promise.all([
        supabase
          .from("tasks")
          .select("id, titulo, status, foco_atual, prioridade, prazo_data, prazo_hora, bloco_id, pomodoros_concluidos, pomodoros_estimados")
          .eq("usuario_id", usuarioId)
          .neq("status", "concluida")
          .order("foco_atual", { ascending: false })
          .order("criado_em", { ascending: false })
          .limit(30),
        supabase
          .from("eventos_calendario")
          .select("*")
          .eq("usuario_id", usuarioId)
          .eq("data", data)
          .order("hora", { ascending: true }),
        supabase
          .from("blocos_do_dia")
          .select("*, blocos(nome, categoria, icone)")
          .eq("usuario_id", usuarioId)
          .eq("data", data)
          .order("ordem", { ascending: true }),
        supabase
          .from("datas_importantes")
          .select("*")
          .eq("usuario_id", usuarioId)
          .gte("data", data)
          .eq("lida", false)
          .order("data", { ascending: true })
          .limit(10),
        supabase
          .from("pensamentos")
          .select("id, titulo, categoria, criado_em")
          .eq("usuario_id", usuarioId)
          .eq("triado", false)
          .order("criado_em", { ascending: false })
          .limit(15),
        supabase
          .from("configuracoes_usuario")
          .select("horario_inicio_dia, horario_fim_dia, eventos_rotina_semanal, duracao_pomodoro_minutos")
          .eq("usuario_id", usuarioId)
          .maybeSingle(),
      ]);

    const dow = new Date(`${data}T12:00:00Z`).getUTCDay();
    const rotinaDia = Array.isArray(configRes.data?.eventos_rotina_semanal)
      ? configRes.data.eventos_rotina_semanal.filter(
          (item: { dia?: number }) => item.dia === dow
        )
      : [];

    return {
      data,
      tarefa_em_foco: (tasksRes.data || []).find((t) => t.foco_atual) || null,
      tarefas_abertas: tasksRes.data || [],
      eventos_do_dia: eventosRes.data || [],
      rotina_do_dia: rotinaDia,
      blocos_do_dia: blocosDiaRes.data || [],
      datas_importantes_proximas: datasRes.data || [],
      pensamentos_pendentes: pensamentosRes.data || [],
      pomodoro_minutos: configRes.data?.duracao_pomodoro_minutos ?? 25,
    };
  },

  async list_blocos(supabase, usuarioId, args) {
    const incluirArquivados = bool(args.incluir_arquivados) ?? true;
    let query = supabase
      .from("blocos")
      .select("*")
      .eq("usuario_id", usuarioId)
      .neq("nome", "__sem_bloco__")
      .order("ordem", { ascending: true });

    if (!incluirArquivados) query = query.eq("ativo", true);
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return data || [];
  },

  async create_bloco(supabase, usuarioId, args) {
    const nome = requireId(args, "nome");
    const payload = {
      usuario_id: usuarioId,
      nome,
      descricao: str(args.descricao) || "",
      categoria: str(args.categoria) || "Personal",
      icone: str(args.icone) || "Sprout",
      meta_label: str(args.meta_label) || "Tarefas",
      meta_atual: num(args.meta_atual) ?? 0,
      meta_total: num(args.meta_total) ?? 0,
      ativo: bool(args.ativo) ?? true,
    };
    const { data, error } = await supabase.from("blocos").insert(payload).select().single();
    if (error) throw new Error(error.message);
    return data;
  },

  async update_bloco(supabase, usuarioId, args) {
    const id = requireId(args);
    const updates = pickDefined(args, [
      "nome",
      "descricao",
      "categoria",
      "icone",
      "meta_label",
      "meta_atual",
      "meta_total",
      "ativo",
      "ordem",
    ]);
    updates.atualizado_em = new Date().toISOString();
    const { data, error } = await supabase
      .from("blocos")
      .update(updates)
      .eq("id", id)
      .eq("usuario_id", usuarioId)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return data;
  },

  async delete_bloco(supabase, usuarioId, args) {
    const id = requireId(args);
    const { error } = await supabase
      .from("blocos")
      .delete()
      .eq("id", id)
      .eq("usuario_id", usuarioId);
    if (error) throw new Error(error.message);
    return { deleted: true, id };
  },

  async manage_bloco_do_dia(supabase, usuarioId, args) {
    const action = requireId(args, "action");
    const dataStr = str(args.data) || todayDateLocal();

    if (action === "list") {
      const { data, error } = await supabase
        .from("blocos_do_dia")
        .select("*, blocos(nome, categoria, icone)")
        .eq("usuario_id", usuarioId)
        .eq("data", dataStr)
        .order("ordem", { ascending: true });
      if (error) throw new Error(error.message);
      return data || [];
    }

    if (action === "add") {
      const blocoId = requireId(args, "bloco_id");
      await assertOwnership(supabase, "blocos", blocoId, usuarioId, "Bloco");
      const { data, error } = await supabase
        .from("blocos_do_dia")
        .upsert(
          {
            usuario_id: usuarioId,
            bloco_id: blocoId,
            data: dataStr,
            prioridade: args.prioridade ?? null,
            ordem: num(args.ordem) ?? 0,
          },
          { onConflict: "usuario_id,bloco_id,data" }
        )
        .select()
        .single();
      if (error) throw new Error(error.message);
      return data;
    }

    if (action === "update") {
      const id = requireId(args);
      const updates = pickDefined(args, ["prioridade", "concluido", "ordem"]);
      const { data, error } = await supabase
        .from("blocos_do_dia")
        .update(updates)
        .eq("id", id)
        .eq("usuario_id", usuarioId)
        .select()
        .single();
      if (error) throw new Error(error.message);
      return data;
    }

    if (action === "remove") {
      const id = requireId(args);
      const { error } = await supabase
        .from("blocos_do_dia")
        .delete()
        .eq("id", id)
        .eq("usuario_id", usuarioId);
      if (error) throw new Error(error.message);
      return { removed: true, id };
    }

    throw new Error(`Action inválida: ${action}`);
  },

  async list_tasks(supabase, usuarioId, args) {
    const limite = Math.min(num(args.limite) ?? 50, 200);
    let query = supabase
      .from("tasks")
      .select("*")
      .eq("usuario_id", usuarioId)
      .order("foco_atual", { ascending: false })
      .order("criado_em", { ascending: false })
      .limit(limite);

    const filterBlocoId = str(args.bloco_id);
    if (filterBlocoId) {
      await assertOwnership(supabase, "blocos", filterBlocoId, usuarioId, "Bloco");
      query = query.eq("bloco_id", filterBlocoId);
    }
    if (str(args.status)) query = query.eq("status", str(args.status));
    if (bool(args.apenas_foco) === true) query = query.eq("foco_atual", true);
    if (str(args.prazo_data)) query = query.eq("prazo_data", str(args.prazo_data));

    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return data || [];
  },

  async create_task(supabase, usuarioId, args) {
    const titulo = requireId(args, "titulo");
    const targetBlocoId = str(args.bloco_id);
    if (targetBlocoId) {
      await assertOwnership(supabase, "blocos", targetBlocoId, usuarioId, "Bloco");
    }
    if (bool(args.foco_atual) === true) {
      await supabase
        .from("tasks")
        .update({ foco_atual: false })
        .eq("usuario_id", usuarioId)
        .eq("foco_atual", true);
    }

    const basePayload: Record<string, unknown> = {
      usuario_id: usuarioId,
      titulo,
      status: str(args.status) || "pendente",
      foco_atual: bool(args.foco_atual) ?? false,
      is_programming: bool(args.is_programming) ?? false,
      ...pickDefined(args, [
        "bloco_id",
        "descricao",
        "prioridade",
        "energia_estimada",
        "contexto",
        "pomodoros_estimados",
        "tempo_estimado_minutos",
        "prazo_data",
        "prazo_hora",
        "prazo_local",
        "notas",
        "branch_git",
        "commit_git",
      ]),
    };

    let { data, error } = await supabase.from("tasks").insert(basePayload).select().single();
    if (error && (error.code === "23502" || error.message.toLowerCase().includes("bloco_id"))) {
      const hiddenBlocoId = await getOrCreateHiddenSemBlocoId(supabase, usuarioId);
      const retry = await supabase
        .from("tasks")
        .insert({ ...basePayload, bloco_id: hiddenBlocoId })
        .select()
        .single();
      data = retry.data;
      error = retry.error;
    }

    if (error) throw new Error(error.message);
    return data;
  },

  async update_task(supabase, usuarioId, args) {
    const id = requireId(args);
    const targetBlocoId = str(args.bloco_id);
    if (targetBlocoId) {
      await assertOwnership(supabase, "blocos", targetBlocoId, usuarioId, "Bloco");
    }
    const updates = pickDefined(args, [
      "bloco_id",
      "titulo",
      "descricao",
      "status",
      "prioridade",
      "energia_estimada",
      "contexto",
      "pomodoros_estimados",
      "tempo_estimado_minutos",
      "prazo_data",
      "prazo_hora",
      "prazo_local",
      "notas",
      "is_programming",
      "branch_git",
      "commit_git",
    ]);

    if (updates.status === "concluida") {
      updates.concluido_em = new Date().toISOString();
      updates.foco_atual = false;
    } else if (updates.status === "em_andamento") {
      updates.iniciado_em = new Date().toISOString();
    }
    updates.atualizado_em = new Date().toISOString();

    const { data, error } = await supabase
      .from("tasks")
      .update(updates)
      .eq("id", id)
      .eq("usuario_id", usuarioId)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return data;
  },

  async delete_task(supabase, usuarioId, args) {
    const id = requireId(args);
    const { error } = await supabase
      .from("tasks")
      .delete()
      .eq("id", id)
      .eq("usuario_id", usuarioId);
    if (error) throw new Error(error.message);
    return { deleted: true, id };
  },

  async definir_foco_task(supabase, usuarioId, args) {
    const id = requireId(args);
    const ativo = bool(args.ativo) ?? true;

    if (ativo) {
      await supabase
        .from("tasks")
        .update({ foco_atual: false })
        .eq("usuario_id", usuarioId)
        .eq("foco_atual", true);
    }

    const { data: existing, error: fetchErr } = await supabase
      .from("tasks")
      .select("id, status, iniciado_em")
      .eq("id", id)
      .eq("usuario_id", usuarioId)
      .single();
    if (fetchErr || !existing) throw new Error("Tarefa não encontrada.");

    const updates: Record<string, unknown> = {
      foco_atual: ativo,
      atualizado_em: new Date().toISOString(),
    };
    if (ativo && existing.status === "pendente") {
      updates.status = "em_andamento";
      if (!existing.iniciado_em) updates.iniciado_em = new Date().toISOString();
    }

    const { data, error } = await supabase
      .from("tasks")
      .update(updates)
      .eq("id", id)
      .eq("usuario_id", usuarioId)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return data;
  },

  async registrar_tempo_task(supabase, usuarioId, args) {
    const id = requireId(args);
    const minAdd = num(args.minutos_adicionais) ?? 0;
    const pomAdd = num(args.pomodoros_adicionais) ?? 0;
    const concluir = bool(args.concluir) ?? false;

    const { data: current, error: fetchErr } = await supabase
      .from("tasks")
      .select("tempo_gasto_minutos, pomodoros_concluidos, status")
      .eq("id", id)
      .eq("usuario_id", usuarioId)
      .single();
    if (fetchErr || !current) throw new Error("Tarefa não encontrada.");

    const updates: Record<string, unknown> = {
      tempo_gasto_minutos: (current.tempo_gasto_minutos || 0) + minAdd,
      pomodoros_concluidos: (current.pomodoros_concluidos || 0) + pomAdd,
      atualizado_em: new Date().toISOString(),
    };
    if (concluir) {
      updates.status = "concluida";
      updates.concluido_em = new Date().toISOString();
      updates.foco_atual = false;
    }

    const { data, error } = await supabase
      .from("tasks")
      .update(updates)
      .eq("id", id)
      .eq("usuario_id", usuarioId)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return data;
  },

  async manage_checklist_item(supabase, usuarioId, args) {
    const action = requireId(args, "action");
    if (action === "list") {
      const taskId = requireId(args, "task_id");
      await assertOwnership(supabase, "tasks", taskId, usuarioId, "Tarefa");
      const { data, error } = await supabase
        .from("checklist_items")
        .select("*")
        .eq("usuario_id", usuarioId)
        .eq("task_id", taskId)
        .order("ordem", { ascending: true });
      if (error) throw new Error(error.message);
      return data || [];
    }
    if (action === "create") {
      const taskId = requireId(args, "task_id");
      await assertOwnership(supabase, "tasks", taskId, usuarioId, "Tarefa");
      const texto = requireId(args, "texto");
      const { data, error } = await supabase
        .from("checklist_items")
        .insert({
          usuario_id: usuarioId,
          task_id: taskId,
          texto,
          concluido: bool(args.concluido) ?? false,
          ordem: num(args.ordem) ?? 0,
        })
        .select()
        .single();
      if (error) throw new Error(error.message);
      return data;
    }
    if (action === "update") {
      const id = requireId(args);
      const updates = pickDefined(args, ["texto", "concluido", "ordem"]);
      const { data, error } = await supabase
        .from("checklist_items")
        .update(updates)
        .eq("id", id)
        .eq("usuario_id", usuarioId)
        .select()
        .single();
      if (error) throw new Error(error.message);
      return data;
    }
    if (action === "delete") {
      const id = requireId(args);
      const { error } = await supabase
        .from("checklist_items")
        .delete()
        .eq("id", id)
        .eq("usuario_id", usuarioId);
      if (error) throw new Error(error.message);
      return { deleted: true, id };
    }
    throw new Error(`Action inválida: ${action}`);
  },

  async list_eventos(supabase, usuarioId, args) {
    const limite = Math.min(num(args.limite) ?? 50, 200);
    let query = supabase
      .from("eventos_calendario")
      .select("*")
      .eq("usuario_id", usuarioId)
      .order("data", { ascending: true })
      .order("hora", { ascending: true })
      .limit(limite);

    if (str(args.data)) query = query.eq("data", str(args.data));
    if (str(args.data_inicio)) query = query.gte("data", str(args.data_inicio));
    if (str(args.data_fim)) query = query.lte("data", str(args.data_fim));

    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return data || [];
  },

  async create_evento(supabase, usuarioId, args) {
    const titulo = requireId(args, "titulo");
    const dataStr = requireId(args, "data");
    const hora = str(args.hora) || null;
    const tipo = str(args.tipo) || "Work Blocks";
    const cor = str(args.cor) || "#457B9D";
    const duracaoMin = num(args.duracao_minutos);
    const descricao = str(args.descricao);
    const shouldSyncGoogle = bool(args.sincronizar_google) ?? true;
    const eventoBlocoId = str(args.bloco_id) || null;
    if (eventoBlocoId) {
      await assertOwnership(supabase, "blocos", eventoBlocoId, usuarioId, "Bloco");
    }

    const { data: created, error } = await supabase
      .from("eventos_calendario")
      .insert({
        usuario_id: usuarioId,
        bloco_id: eventoBlocoId,
        titulo,
        data: dataStr,
        hora,
        tipo,
        cor,
        origem: "manual",
      })
      .select()
      .single();

    if (error || !created) throw new Error(error?.message || "Erro ao criar evento.");

    let googleSync: { synced: boolean; google_event_id?: string; note?: string } = {
      synced: false,
      note: "Google Agenda não conectado",
    };

    if (shouldSyncGoogle && (await hasActiveGoogleIntegration(supabase, usuarioId))) {
      const eventoParaGoogle: EventoBroto = {
        id: created.id,
        titulo: created.titulo,
        data: created.data,
        hora: created.hora,
        cor: created.cor,
        duracao_minutos: duracaoMin,
        descricao,
      };
      googleSync = await trySyncGoogle(() =>
        syncCreateToGoogle(supabase, usuarioId, eventoParaGoogle)
      );
    }

    return { evento: created, google_sync: googleSync };
  },

  async update_evento(supabase, usuarioId, args) {
    const id = requireId(args);
    const eventoBlocoId = str(args.bloco_id);
    if (eventoBlocoId) {
      await assertOwnership(supabase, "blocos", eventoBlocoId, usuarioId, "Bloco");
    }
    const updates = pickDefined(args, ["titulo", "data", "hora", "tipo", "cor", "bloco_id"]);

    const { data: updated, error } = await supabase
      .from("eventos_calendario")
      .update(updates)
      .eq("id", id)
      .eq("usuario_id", usuarioId)
      .select()
      .single();
    if (error || !updated) throw new Error(error?.message || "Evento não encontrado.");

    let googleSync: { synced: boolean; note?: string } = { synced: false };
    if (
      updated.origem === "manual" &&
      updated.google_event_id &&
      (await hasActiveGoogleIntegration(supabase, usuarioId))
    ) {
      googleSync = await trySyncGoogle(() =>
        syncUpdateToGoogle(supabase, usuarioId, {
          ...(updated as EventoBroto),
          duracao_minutos: num(args.duracao_minutos),
        })
      );
    }

    return { evento: updated, google_sync: googleSync };
  },

  async delete_evento(supabase, usuarioId, args) {
    const id = requireId(args);
    const { data: existing } = await supabase
      .from("eventos_calendario")
      .select("id, origem, google_event_id")
      .eq("id", id)
      .eq("usuario_id", usuarioId)
      .maybeSingle();

    if (!existing) throw new Error("Evento não encontrado.");

    const { error } = await supabase
      .from("eventos_calendario")
      .delete()
      .eq("id", id)
      .eq("usuario_id", usuarioId);
    if (error) throw new Error(error.message);

    let googleSync: { synced: boolean; note?: string } = { synced: false };
    if (
      existing.origem === "manual" &&
      existing.google_event_id &&
      (await hasActiveGoogleIntegration(supabase, usuarioId))
    ) {
      googleSync = await trySyncGoogle(() =>
        syncDeleteToGoogle(supabase, usuarioId, String(existing.google_event_id))
      );
    }

    return { deleted: true, id, google_sync: googleSync };
  },

  async sync_google_calendar(supabase, usuarioId) {
    return await pullFromGoogle(supabase, usuarioId);
  },

  async manage_rotina_semanal(supabase, usuarioId, args) {
    const action = requireId(args, "action");
    const { data: cfg, error: fetchErr } = await supabase
      .from("configuracoes_usuario")
      .select("eventos_rotina_semanal")
      .eq("usuario_id", usuarioId)
      .single();

    if (fetchErr) throw new Error(fetchErr.message);
    const lista: Array<Record<string, unknown>> = Array.isArray(cfg?.eventos_rotina_semanal)
      ? [...cfg.eventos_rotina_semanal]
      : [];

    if (action === "list") return lista;

    if (action === "upsert") {
      const id = str(args.id) || crypto.randomUUID();
      const titulo = requireId(args, "titulo");
      const dia = num(args.dia);
      if (dia === undefined || dia < 0 || dia > 6) {
        throw new Error("Informe dia entre 0 (Domingo) e 6 (Sábado).");
      }
      const inicioMin = hhmmToMinutes(requireId(args, "hora_inicio"));
      const fimMin = hhmmToMinutes(requireId(args, "hora_fim"));
      if (fimMin <= inicioMin) {
        throw new Error("hora_fim deve ser maior que hora_inicio.");
      }

      const item: Record<string, unknown> = {
        id,
        dia,
        inicio_minutos: inicioMin,
        fim_minutos: fimMin,
        titulo,
        cor: str(args.cor) || "#457B9D",
        origem: "manual",
      };
      if (str(args.semana_inicio)) item.semana_inicio = str(args.semana_inicio);
      if (str(args.descricao)) item.descricao = str(args.descricao);

      const idx = lista.findIndex((e) => e.id === id);
      if (idx >= 0) lista[idx] = { ...lista[idx], ...item };
      else lista.push(item);

      const { error: updErr } = await supabase
        .from("configuracoes_usuario")
        .update({ eventos_rotina_semanal: lista, atualizado_em: new Date().toISOString() })
        .eq("usuario_id", usuarioId);
      if (updErr) throw new Error(updErr.message);
      return item;
    }

    if (action === "delete") {
      const id = requireId(args);
      const next = lista.filter((e) => e.id !== id);
      const { error: updErr } = await supabase
        .from("configuracoes_usuario")
        .update({ eventos_rotina_semanal: next, atualizado_em: new Date().toISOString() })
        .eq("usuario_id", usuarioId);
      if (updErr) throw new Error(updErr.message);
      return { deleted: true, id };
    }

    throw new Error(`Action inválida: ${action}`);
  },

  async manage_anotacao(supabase, usuarioId, args) {
    const action = requireId(args, "action");
    if (action === "list") {
      const filterBlocoId = str(args.bloco_id);
      if (filterBlocoId) {
        await assertOwnership(supabase, "blocos", filterBlocoId, usuarioId, "Bloco");
      }
      let q = supabase
        .from("anotacoes")
        .select("*")
        .eq("usuario_id", usuarioId)
        .order("atualizado_em", { ascending: false });
      if (filterBlocoId) q = q.eq("bloco_id", filterBlocoId);
      const { data, error } = await q;
      if (error) throw new Error(error.message);
      return data || [];
    }
    if (action === "create") {
      const blocoId = requireId(args, "bloco_id");
      await assertOwnership(supabase, "blocos", blocoId, usuarioId, "Bloco");
      const titulo = requireId(args, "titulo");
      const { data, error } = await supabase
        .from("anotacoes")
        .insert({
          usuario_id: usuarioId,
          bloco_id: blocoId,
          titulo,
          conteudo: str(args.conteudo) || "",
        })
        .select()
        .single();
      if (error) throw new Error(error.message);
      return data;
    }
    if (action === "update") {
      const id = requireId(args);
      const updates = pickDefined(args, ["titulo", "conteudo"]);
      updates.atualizado_em = new Date().toISOString();
      const { data, error } = await supabase
        .from("anotacoes")
        .update(updates)
        .eq("id", id)
        .eq("usuario_id", usuarioId)
        .select()
        .single();
      if (error) throw new Error(error.message);
      return data;
    }
    if (action === "delete") {
      const id = requireId(args);
      const { error } = await supabase
        .from("anotacoes")
        .delete()
        .eq("id", id)
        .eq("usuario_id", usuarioId);
      if (error) throw new Error(error.message);
      return { deleted: true, id };
    }
    throw new Error(`Action inválida: ${action}`);
  },

  async manage_link_bloco(supabase, usuarioId, args) {
    const action = requireId(args, "action");
    if (action === "list") {
      const blocoId = requireId(args, "bloco_id");
      await assertOwnership(supabase, "blocos", blocoId, usuarioId, "Bloco");
      const { data, error } = await supabase
        .from("links_bloco")
        .select("*")
        .eq("usuario_id", usuarioId)
        .eq("bloco_id", blocoId)
        .order("ordem", { ascending: true });
      if (error) throw new Error(error.message);
      return data || [];
    }
    if (action === "create") {
      const blocoId = requireId(args, "bloco_id");
      await assertOwnership(supabase, "blocos", blocoId, usuarioId, "Bloco");
      const titulo = requireId(args, "titulo");
      const url = validateHttpUrl(requireId(args, "url"));
      const { data, error } = await supabase
        .from("links_bloco")
        .insert({
          usuario_id: usuarioId,
          bloco_id: blocoId,
          titulo,
          url,
          ordem: num(args.ordem) ?? 0,
        })
        .select()
        .single();
      if (error) throw new Error(error.message);
      return data;
    }
    if (action === "delete") {
      const id = requireId(args);
      const { error } = await supabase
        .from("links_bloco")
        .delete()
        .eq("id", id)
        .eq("usuario_id", usuarioId);
      if (error) throw new Error(error.message);
      return { deleted: true, id };
    }
    throw new Error(`Action inválida: ${action}`);
  },

  async manage_data_importante(supabase, usuarioId, args) {
    const action = requireId(args, "action");
    if (action === "list") {
      const filterBlocoId = str(args.bloco_id);
      if (filterBlocoId) {
        await assertOwnership(supabase, "blocos", filterBlocoId, usuarioId, "Bloco");
      }
      let q = supabase
        .from("datas_importantes")
        .select("*")
        .eq("usuario_id", usuarioId)
        .order("data", { ascending: true });
      if (filterBlocoId) q = q.eq("bloco_id", filterBlocoId);
      const { data, error } = await q;
      if (error) throw new Error(error.message);
      return data || [];
    }
    if (action === "create") {
      const blocoId = requireId(args, "bloco_id");
      await assertOwnership(supabase, "blocos", blocoId, usuarioId, "Bloco");
      const titulo = requireId(args, "titulo");
      const dataStr = requireId(args, "data");
      const { data, error } = await supabase
        .from("datas_importantes")
        .insert({
          usuario_id: usuarioId,
          bloco_id: blocoId,
          titulo,
          data: dataStr,
          descricao: str(args.descricao) || "",
          lida: bool(args.lida) ?? false,
        })
        .select()
        .single();
      if (error) throw new Error(error.message);
      return data;
    }
    if (action === "update") {
      const id = requireId(args);
      const updates = pickDefined(args, ["titulo", "descricao", "data", "lida"]);
      const { data, error } = await supabase
        .from("datas_importantes")
        .update(updates)
        .eq("id", id)
        .eq("usuario_id", usuarioId)
        .select()
        .single();
      if (error) throw new Error(error.message);
      return data;
    }
    if (action === "delete") {
      const id = requireId(args);
      const { error } = await supabase
        .from("datas_importantes")
        .delete()
        .eq("id", id)
        .eq("usuario_id", usuarioId);
      if (error) throw new Error(error.message);
      return { deleted: true, id };
    }
    throw new Error(`Action inválida: ${action}`);
  },

  async manage_pensamentos(supabase, usuarioId, args, acesso) {
    const action = requireId(args, "action");
    if (action === "list") {
      let q = supabase
        .from("pensamentos")
        .select("*")
        .eq("usuario_id", usuarioId)
        .order("criado_em", { ascending: false });
      if (bool(args.incluir_triados) !== true) q = q.eq("triado", false);
      const { data, error } = await q;
      if (error) throw new Error(error.message);
      return data || [];
    }
    if (action === "capturar") {
      const titulo = requireId(args, "titulo");
      const { data, error } = await supabase
        .from("pensamentos")
        .insert({
          usuario_id: usuarioId,
          titulo,
          detalhes: str(args.detalhes) || "",
          categoria: str(args.categoria) || "ideia",
          triado: false,
        })
        .select()
        .single();
      if (error) throw new Error(error.message);
      return data;
    }
    if (action === "triar") {
      const id = requireId(args);
      const converterPara = str(args.converter_para) || "arquivar";

      const { data: pensamento, error: pErr } = await supabase
        .from("pensamentos")
        .select("*")
        .eq("id", id)
        .eq("usuario_id", usuarioId)
        .single();
      if (pErr || !pensamento) throw new Error("Pensamento não encontrado.");

      let destinoTipo: string | null = null;
      let destinoId: string | null = null;
      let criadoDestino: unknown = null;

      if (converterPara === "task") {
        const createdTask = await HANDLERS.create_task(supabase, usuarioId, {
          titulo: pensamento.titulo,
          descricao: pensamento.detalhes || "",
          bloco_id: args.bloco_id ?? null,
        }, acesso);
        destinoTipo = "task";
        destinoId = (createdTask as { id: string }).id;
        criadoDestino = createdTask;
      } else if (converterPara === "ideia") {
        const createdIdeia = await HANDLERS.manage_ideias_futuras(supabase, usuarioId, {
          action: "create",
          titulo: pensamento.titulo,
          descricao: pensamento.detalhes || "",
        }, acesso);
        destinoTipo = "ideia";
        destinoId = (createdIdeia as { id: string }).id;
        criadoDestino = createdIdeia;
      } else if (converterPara === "anotacao") {
        const blocoId = requireId(args, "bloco_id");
        const createdNota = await HANDLERS.manage_anotacao(supabase, usuarioId, {
          action: "create",
          bloco_id: blocoId,
          titulo: pensamento.titulo,
          conteudo: pensamento.detalhes || "",
        }, acesso);
        destinoTipo = "anotacao";
        destinoId = (createdNota as { id: string }).id;
        criadoDestino = createdNota;
      }

      const { data: updated, error: updErr } = await supabase
        .from("pensamentos")
        .update({
          triado: true,
          destino_tipo: destinoTipo,
          destino_id: destinoId,
        })
        .eq("id", id)
        .eq("usuario_id", usuarioId)
        .select()
        .single();
      if (updErr) throw new Error(updErr.message);

      return { pensamento: updated, destino: criadoDestino };
    }
    if (action === "delete") {
      const id = requireId(args);
      const { error } = await supabase
        .from("pensamentos")
        .delete()
        .eq("id", id)
        .eq("usuario_id", usuarioId);
      if (error) throw new Error(error.message);
      return { deleted: true, id };
    }
    throw new Error(`Action inválida: ${action}`);
  },

  async manage_desvios(supabase, usuarioId, args) {
    const action = requireId(args, "action");
    if (action === "list") {
      let q = supabase
        .from("desvios")
        .select("*")
        .eq("usuario_id", usuarioId)
        .order("criado_em", { ascending: false });
      if (bool(args.concluido) !== undefined) q = q.eq("concluido", bool(args.concluido));
      const { data, error } = await q;
      if (error) throw new Error(error.message);
      return data || [];
    }
    if (action === "capturar") {
      const texto = requireId(args, "texto");
      const origemTaskId = str(args.origem_task_id);
      if (origemTaskId) {
        await assertOwnership(supabase, "tasks", origemTaskId, usuarioId, "Tarefa de origem");
      }
      const { data, error } = await supabase
        .from("desvios")
        .insert({
          usuario_id: usuarioId,
          texto,
          origem_texto: str(args.origem_texto),
          origem_task_id: origemTaskId,
          tag: str(args.tag) || "UNRELATED",
          concluido: false,
        })
        .select()
        .single();
      if (error) throw new Error(error.message);
      return data;
    }
    if (action === "resolver") {
      const id = requireId(args);
      const { data, error } = await supabase
        .from("desvios")
        .update({ concluido: bool(args.concluido) ?? true })
        .eq("id", id)
        .eq("usuario_id", usuarioId)
        .select()
        .single();
      if (error) throw new Error(error.message);
      return data;
    }
    if (action === "delete") {
      const id = requireId(args);
      const { error } = await supabase
        .from("desvios")
        .delete()
        .eq("id", id)
        .eq("usuario_id", usuarioId);
      if (error) throw new Error(error.message);
      return { deleted: true, id };
    }
    throw new Error(`Action inválida: ${action}`);
  },

  async manage_ideias_futuras(supabase, usuarioId, args) {
    const action = requireId(args, "action");
    if (action === "list") {
      const { data, error } = await supabase
        .from("ideias_futuras")
        .select("*")
        .eq("usuario_id", usuarioId)
        .order("criado_em", { ascending: false });
      if (error) throw new Error(error.message);
      return data || [];
    }
    if (action === "create") {
      const titulo = requireId(args, "titulo");
      const { data, error } = await supabase
        .from("ideias_futuras")
        .insert({
          usuario_id: usuarioId,
          titulo,
          descricao: str(args.descricao) || "",
          tag: str(args.tag) || "Someday",
          imagem_url: str(args.imagem_url),
        })
        .select()
        .single();
      if (error) throw new Error(error.message);
      return data;
    }
    if (action === "update") {
      const id = requireId(args);
      const updates = pickDefined(args, ["titulo", "descricao", "tag", "imagem_url"]);
      const { data, error } = await supabase
        .from("ideias_futuras")
        .update(updates)
        .eq("id", id)
        .eq("usuario_id", usuarioId)
        .select()
        .single();
      if (error) throw new Error(error.message);
      return data;
    }
    if (action === "delete") {
      const id = requireId(args);
      const { error } = await supabase
        .from("ideias_futuras")
        .delete()
        .eq("id", id)
        .eq("usuario_id", usuarioId);
      if (error) throw new Error(error.message);
      return { deleted: true, id };
    }
    throw new Error(`Action inválida: ${action}`);
  },

  async get_projeto_atual(supabase, usuarioId) {
    const { data, error } = await supabase
      .from("projetos")
      .select("id, titulo, descricao, estado, respostas, descoberta")
      .eq("usuario_id", usuarioId)
      .in("estado", ["planejamento", "execucao"]);
    if (error) throw new Error(error.message);
    const define = await quemDefine(supabase, usuarioId);
    return await Promise.all(
      (data || []).map(async (linha) => {
        const p = montarAberto(linha, await lerRelatos(supabase, usuarioId, linha.id as string));
        const { descoberta, respostas, relatos } = p;
        const etapa = etapaAtual(respostas, p.fase, descoberta);
        const modo = modoDe(descoberta.trabalho);
        const etapas = etapasDeTrabalho(p);
        return {
          id: p.id,
          titulo: p.titulo,
          fase: p.fase,
          proximo_passo: proximoPasso(p, define),
          modo_de_trabalho: modo ? `${modo.nome}. ${modo.regra}` : "A pessoa ainda não escolheu. Pergunte antes de fazer algo.",
          quem_define_as_etapas: define === "ia" ? "Você, com enviar_plano" : "O Broto",
          etapa_atual: etapa?.titulo ?? null,
          etapa_atual_id: etapa?.id ?? null,
          ajuste_pedido: (etapa && respostas[etapa.id]?.pedido) || null,
          etapas: etapas.map((e) => ({
            id: e.id,
            titulo: e.titulo,
            fase: e.fase,
            situacao: colunaDa(respostas[e.id]),
            tarefas: tarefasAgora(e, respostas, relatos).map(({ id, titulo, situacao }) => ({ id, titulo, situacao })),
          })),
          // As decisões que ficaram nos avisos, e não nas respostas da pessoa.
          feito_ate_agora: etapas.flatMap((e) => {
            const r = ultimoRelato(relatos, e.id);
            return respostas[e.id]?.situacao && r && !r.tarefa_id ? [{ etapa: e.titulo, resumo: r.resumo }] : [];
          }),
          guia_do_iniciante: descoberta.guia ?? null,
          orientacao: etapa
            ? montarPrompt({ titulo: p.titulo, descricao: p.descricao, respostas, descoberta }, etapa)
            : "Todas as etapas desta fase terminaram. A pessoa decide o próximo passo no Broto.",
        };
      })
    );
  },

  async enviar_plano(supabase, usuarioId, args, acesso) {
    const p = await abrirProjeto(supabase, usuarioId, requireId(args, "projeto_id"));
    if ((await quemDefine(supabase, usuarioId)) !== "ia") {
      throw new Error("A pessoa prefere que o Broto monte as etapas. Ela muda isso em Configurações, em Meus Projetos.");
    }
    if (p.fase !== "planejamento") {
      throw new Error("O projeto já está em execução. Para mudar as tarefas de uma etapa, use definir_tarefas.");
    }
    const falta = PREPARO.find((id) => id !== "etapas" && !p.respostas[id]?.situacao);
    if (falta || !modoDe(p.descoberta.trabalho)) throw new Error(proximoPasso(p, "broto"));

    const manter = (p.descoberta.trilha?.itens ?? []).filter(
      (i) => i.extra?.origem === "pessoa" || temConteudo(p.respostas[i.id]) || p.relatos.some((r) => r.etapa_id === i.id)
    );
    const trilha = validarPlano(args.etapas, p.descoberta.trilha, manter);
    const { data: salvo, error } = await supabase
      .from("projetos")
      .update({ descoberta: { ...p.descoberta, trilha }, atualizado_em: new Date().toISOString() })
      .eq("id", p.id)
      .eq("usuario_id", usuarioId)
      .eq("estado", "planejamento")
      .select("id");
    if (error || !salvo?.length) throw new Error("Não consegui salvar o plano. Tente de novo.");

    const tarefas = trilha.itens.reduce((n, i) => n + (i.tarefas?.length ?? 0), 0);
    await gravarRelato(supabase, usuarioId, p, acesso, {
      etapa_id: "etapas",
      situacao: "feito",
      resumo: `Montei ${trilha.itens.length} etapas e ${tarefas} tarefas.`,
      teste: "O Broto conferiu o formato do plano.",
    });
    const agora = await abrirProjeto(supabase, usuarioId, p.id);
    return {
      etapas: etapasDeTrabalho(agora).map((e) => ({ id: e.id, titulo: e.titulo, fase: e.fase, tarefas: e.tarefas ?? [] })),
      proximo_passo: proximoPasso(agora, "ia"),
    };
  },

  async definir_tarefas(supabase, usuarioId, args) {
    const p = await abrirProjeto(supabase, usuarioId, requireId(args, "projeto_id"));
    const etapa = conferirEtapa(p, requireId(args, "etapa_id"));
    const feitas = tarefasAgora(etapa, p.respostas, p.relatos).filter((t) => t.situacao === "feita");
    const trilha = trilhaComTarefas(
      p.descoberta.trilha ?? trilhaPadrao(),
      etapa.id,
      args.tarefas,
      feitas.map(({ id, titulo }) => ({ id, titulo }))
    );
    const { data: salvo, error } = await supabase
      .from("projetos")
      .update({ descoberta: { ...p.descoberta, trilha }, atualizado_em: new Date().toISOString() })
      .eq("id", p.id)
      .eq("usuario_id", usuarioId)
      .eq("estado", p.fase)
      .select("id");
    if (error || !salvo?.length) throw new Error("Não consegui salvar as tarefas. Tente de novo.");
    const agora = await abrirProjeto(supabase, usuarioId, p.id);
    const nova = etapasDeTrabalho(agora).find((e) => e.id === etapa.id)!;
    return {
      etapa: etapa.titulo,
      tarefas: tarefasAgora(nova, agora.respostas, agora.relatos).map(({ id, titulo, situacao }) => ({ id, titulo, situacao })),
      proximo_passo: proximoPasso(agora, "broto"),
    };
  },

  async relatar_avanco(supabase, usuarioId, args, acesso) {
    const projetoId = requireId(args, "projeto_id");
    const etapaId = requireId(args, "etapa_id");
    const tarefaId = str(args.tarefa_id) || null;
    const situacao = args.situacao;
    if (situacao !== "fazendo" && situacao !== "aval" && situacao !== "feito") {
      throw new Error('situacao deve ser "fazendo", "feito" ou "aval".');
    }
    const resumo = requireId(args, "resumo").slice(0, 600);
    const teste = str(args.como_testou)?.trim().slice(0, 400) || null;
    const link = str(args.link)?.slice(0, 500) ?? null;

    const p = await abrirProjeto(supabase, usuarioId, projetoId);
    const etapa = conferirEtapa(p, etapaId);
    const preparo = PREPARO.find((id) => !p.respostas[id]?.situacao);
    if (preparo) throw new Error(proximoPasso(p, await quemDefine(supabase, usuarioId)));

    const tarefas = tarefasAgora(etapa, p.respostas, p.relatos);
    const tarefa = tarefas.find((t) => t.id === tarefaId);
    if (tarefaId && !tarefa) {
      throw new Error(
        tarefas.length
          ? `Tarefa não encontrada em "${etapa.titulo}". Use um destes ids: ${tarefas.map((t) => `${t.id} (${t.titulo})`).join(", ")}.`
          : `"${etapa.titulo}" não tem tarefas. Relate sem tarefa_id ou crie com definir_tarefas.`
      );
    }
    if (situacao === "aval" && tarefa) throw new Error("aval vale para a etapa inteira. Envie sem tarefa_id.");
    if (situacao === "feito") {
      if (!teste) throw new Error("Falta como_testou. Diga o que você rodou ou abriu e o que viu. Se não testou, teste antes de marcar.");
      if (etapaId === "fechamento" && !tarefa) {
        throw new Error("Só a pessoa publica: ela cola o link na tela do Broto. Use situacao aval e diga o que falta ela fazer.");
      }
      const abertas = tarefas.filter((t) => t.situacao !== "feita");
      if (!tarefa && abertas.length) {
        throw new Error(`Faltam tarefas em "${etapa.titulo}": ${abertas.map((t) => `${t.id} (${t.titulo})`).join(", ")}. Marque uma por vez, com tarefa_id.`);
      }
    }

    // Repetir o mesmo aviso não duplica, a não ser que a pessoa tenha mexido depois dele.
    const anterior = ultimoRelato(p.relatos, etapaId);
    const visto = tarefa ? p.minhas[etapaId]?.tarefas?.[tarefa.id]?.visto : p.minhas[etapaId]?.relato_visto;
    const repetido =
      anterior?.situacao === situacao &&
      (anterior.tarefa_id ?? null) === tarefaId &&
      anterior.resumo === resumo &&
      anterior.link === link &&
      visto !== anterior.id;
    if (!repetido) {
      await gravarRelato(supabase, usuarioId, p, acesso, { etapa_id: etapaId, tarefa_id: tarefaId, situacao, resumo, teste, link });
    }

    let agora = await abrirProjeto(supabase, usuarioId, projetoId);
    const contar = () => {
      const t = tarefasAgora(etapa, agora.respostas, agora.relatos);
      return { total: t.length, feitas: t.filter((x) => x.situacao === "feita").length };
    };
    const { total, feitas } = contar();
    if (tarefa && situacao === "feito" && feitas === total) {
      const publicar = etapaId === "fechamento";
      await gravarRelato(supabase, usuarioId, agora, acesso, {
        etapa_id: etapaId,
        situacao: publicar ? "aval" : "feito",
        resumo: publicar ? "As tarefas terminaram. Falta você colar o link e publicar." : "Todas as tarefas desta etapa terminaram.",
        teste: publicar ? null : "Cada tarefa foi conferida quando terminou.",
      });
      agora = await abrirProjeto(supabase, usuarioId, projetoId);
    }

    // Planejamento completo: a execução começa sozinha, se a vaga estiver livre.
    let aviso: string | undefined;
    if (agora.fase === "planejamento" && !etapaAtual(agora.respostas, "planejamento", agora.descoberta)) {
      const { data: mudou, error } = await supabase
        .from("projetos")
        .update({ estado: "execucao", atualizado_em: new Date().toISOString() })
        .eq("id", projetoId)
        .eq("usuario_id", usuarioId)
        .eq("estado", "planejamento")
        .select("id");
      if (error || !mudou?.length) {
        aviso = "O planejamento terminou, mas a execução não começou. Se já houver outro projeto em execução, a pessoa precisa liberar a vaga no Broto. Pare aqui e avise.";
      } else agora = await abrirProjeto(supabase, usuarioId, projetoId);
    }

    return {
      etapa: etapa.titulo,
      ...(tarefa ? { tarefa: tarefa.titulo } : {}),
      situacao,
      ...(total ? { progresso: `${feitas} de ${total} tarefas` } : {}),
      etapa_concluida: Boolean(agora.respostas[etapaId]?.situacao),
      fase: agora.fase,
      agora:
        aviso ??
        (situacao === "aval"
          ? "Diga à pessoa o que ela precisa decidir ou fazer e espere a resposta dela."
          : situacao === "fazendo"
            ? "Faça só isto, no modo de trabalho escolhido. Teste e relate com situacao feito."
            : proximoPasso(agora, "broto")),
    };
  },

  async get_configuracoes(supabase, usuarioId) {
    const [configRes, perfilRes, googleRes] = await Promise.all([
      supabase
        .from("configuracoes_usuario")
        .select("*")
        .eq("usuario_id", usuarioId)
        .maybeSingle(),
      supabase
        .from("perfis_usuario")
        .select("*")
        .eq("id", usuarioId)
        .maybeSingle(),
      supabase
        .from("integracoes_google_agenda")
        .select("email_google, conectado_em, ativo")
        .eq("usuario_id", usuarioId)
        .eq("ativo", true)
        .maybeSingle(),
    ]);

    return {
      configuracoes: configRes.data || null,
      perfil: perfilRes.data || null,
      google_agenda: googleRes.data || null,
    };
  },

  async update_configuracoes(supabase, usuarioId, args) {
    const updates = pickDefined(args, [
      "horario_inicio_dia",
      "horario_fim_dia",
      "duracao_pomodoro_minutos",
      "duracao_pausa_curta_minutos",
      "duracao_pausa_longa_minutos",
      "pomodoros_ate_pausa_longa",
      "modo_continuo_ativo",
      "tema",
      "lembretes_transicao_ativo",
      "poucas_cores_pouco_texto_ativo",
      "reduzir_animacoes_ativo",
      "som_recompensa_ativo",
      "inicio_automatico_pausa_ativo",
      "modo_preto_branco_ativo",
    ]);
    updates.atualizado_em = new Date().toISOString();

    const { data, error } = await supabase
      .from("configuracoes_usuario")
      .update(updates)
      .eq("usuario_id", usuarioId)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return data;
  },
};

/** Tudo o que um token de projetos pode usar. */
const FERRAMENTAS_DE_PROJETO = ["get_projeto_atual", "enviar_plano", "definir_tarefas", "relatar_avanco"];
const podeUsar = (acesso: Acesso, nome: string) =>
  acesso.escopo === "tudo" || (acesso.escopo === "projetos" && FERRAMENTAS_DE_PROJETO.includes(nome));

export const ferramentasPara = (acesso: Acesso) => TOOL_DEFINITIONS.filter((t) => podeUsar(acesso, t.name));

export async function executeTool(
  supabase: SupabaseClient,
  usuarioId: string,
  name: string,
  args: Args,
  acesso: Acesso
): Promise<unknown> {
  if (!podeUsar(acesso, name)) {
    throw new Error("Este token só dá acesso ao guia de projetos.");
  }
  const handler = HANDLERS[name];
  if (!handler) {
    throw new Error(`Ferramenta desconhecida: ${name}`);
  }
  return await handler(supabase, usuarioId, args || {}, acesso);
}
