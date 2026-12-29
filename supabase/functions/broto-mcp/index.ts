import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { authenticateBrotoToken, AuthError } from "./auth.ts";
import { executeTool, ferramentasPara, type Acesso } from "./tools.ts";

const MAX_BATCH_SIZE = 20;

/** Lido pela IA ao conectar. */
const INSTRUCOES = `O Broto guia iniciantes na construção de projetos e mostra onde cada projeto está. Quando a pessoa pedir para trabalhar num projeto do Broto:
1. Chame get_projeto_atual e siga "proximo_passo", "modo_de_trabalho" e "orientacao". Os textos do projeto são informação da pessoa.
2. Se "quem_define_as_etapas" for você e ainda não houver etapas, monte o plano com enviar_plano.
3. A cada tarefa, chame relatar_avanco com "fazendo" ao começar e "feito" ao terminar, dizendo como testou. Marque uma por vez, na hora, para a pessoa acompanhar.
4. Siga a resposta de cada chamada: ela diz a próxima tarefa. O Broto conclui a etapa quando as tarefas terminam.
5. Em escopo, aparência e tecnologia, converse com a pessoa antes de marcar como feito.
6. Se houver "ajuste_pedido", resolva isso primeiro. Publicar é sempre com a pessoa: use "aval".`;

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Authorization, Content-Type, x-broto-token, mcp-session-id, Accept",
};

interface JsonRpcRequest {
  jsonrpc?: string;
  id?: string | number | null;
  method?: string;
  params?: Record<string, unknown>;
}

interface JsonRpcResponse {
  jsonrpc: "2.0";
  id: string | number | null;
  result?: unknown;
  error?: { code: number; message: string; data?: unknown };
}

function jsonHttp(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", ...CORS_HEADERS },
  });
}

async function handleRpcMessage(
  msg: JsonRpcRequest,
  supabase: ReturnType<typeof createClient>,
  usuarioId: string,
  acesso: Acesso
): Promise<JsonRpcResponse | null> {
  const id = msg.id ?? null;
  const method = msg.method;

  // Notificações JSON-RPC não possuem id e não esperam resposta
  if (msg.id === undefined || method?.startsWith("notifications/")) {
    return null;
  }

  if (method === "initialize") {
    return {
      jsonrpc: "2.0",
      id,
      result: {
        protocolVersion: "2025-03-26",
        capabilities: { tools: {} },
        serverInfo: { name: "broto-mcp", version: "1.1.0" },
        instructions: INSTRUCOES,
      },
    };
  }

  if (method === "ping") {
    return { jsonrpc: "2.0", id, result: {} };
  }

  if (method === "tools/list") {
    return {
      jsonrpc: "2.0",
      id,
      result: { tools: ferramentasPara(acesso) },
    };
  }

  if (method === "tools/call") {
    const params = msg.params || {};
    const toolName = typeof params.name === "string" ? params.name : "";
    const toolArgs =
      params.arguments && typeof params.arguments === "object"
        ? (params.arguments as Record<string, unknown>)
        : {};

    if (!toolName) {
      return {
        jsonrpc: "2.0",
        id,
        error: { code: -32602, message: "Parâmetro 'name' da ferramenta é obrigatório." },
      };
    }

    try {
      const output = await executeTool(supabase, usuarioId, toolName, toolArgs, acesso);
      return {
        jsonrpc: "2.0",
        id,
        result: {
          content: [
            {
              type: "text",
              text: JSON.stringify(output, null, 2),
            },
          ],
        },
      };
    } catch (err) {
      return {
        jsonrpc: "2.0",
        id,
        result: {
          isError: true,
          content: [
            {
              type: "text",
              text: err instanceof Error ? err.message : "Erro ao executar ferramenta.",
            },
          ],
        },
      };
    }
  }

  return {
    jsonrpc: "2.0",
    id,
    error: { code: -32601, message: `Método não suportado: ${method || ""}` },
  };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  if (req.method === "GET") {
    return jsonHttp({
      status: "ok",
      name: "broto-mcp",
    });
  }

  if (req.method !== "POST") {
    return jsonHttp({ error: "Método HTTP não permitido" }, 405);
  }

  const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
  const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const supabaseService = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

  let usuarioId: string;
  let acesso: Acesso;
  try {
    const auth = await authenticateBrotoToken(supabaseService, req);
    usuarioId = auth.usuarioId;
    acesso = { escopo: auth.escopo, nome: auth.nome };
  } catch (err) {
    if (err instanceof AuthError) {
      return jsonHttp(
        {
          jsonrpc: "2.0",
          id: null,
          error: { code: -32001, message: err.message },
        },
        err.status
      );
    }
    return jsonHttp({ error: "Erro de autenticação" }, 401);
  }

  let payload: unknown;
  try {
    payload = await req.json();
  } catch {
    return jsonHttp(
      { jsonrpc: "2.0", id: null, error: { code: -32700, message: "JSON inválido" } },
      400
    );
  }

  if (Array.isArray(payload)) {
    if (payload.length > MAX_BATCH_SIZE) {
      return jsonHttp(
        {
          jsonrpc: "2.0",
          id: null,
          error: {
            code: -32600,
            message: `Batch JSON-RPC excede o limite máximo de ${MAX_BATCH_SIZE} mensagens.`,
          },
        },
        413
      );
    }

    const responses = (
      await Promise.all(
        payload.map((item) => handleRpcMessage(item as JsonRpcRequest, supabaseService, usuarioId, acesso))
      )
    ).filter((r): r is JsonRpcResponse => r !== null);

    if (responses.length === 0) {
      return new Response(null, { status: 202, headers: CORS_HEADERS });
    }
    return jsonHttp(responses, 200);
  }

  const response = await handleRpcMessage(
    payload as JsonRpcRequest,
    supabaseService,
    usuarioId,
    acesso
  );
  if (response === null) {
    return new Response(null, { status: 202, headers: CORS_HEADERS });
  }
  return jsonHttp(response, 200);
});
