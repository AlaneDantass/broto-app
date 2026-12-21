import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import {
  pullFromGoogle,
  syncCreateToGoogle,
  syncDeleteToGoogle,
  syncUpdateToGoogle,
  type EventoBroto,
} from "../_shared/googleCalendar.ts";

const TAURI_ORIGINS = [
  "tauri://localhost",
  "http://tauri.localhost",
  "https://tauri.localhost",
];

const DEV_LOCALHOST_REGEX = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;
const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;

function parseAllowedOrigins(): Set<string> {
  const configured = (Deno.env.get("ALLOWED_ORIGINS") || "")
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean);
  return new Set([...TAURI_ORIGINS, ...configured]);
}

function isOriginAllowed(origin: string, allowedOrigins: Set<string>): boolean {
  return allowedOrigins.has(origin) || DEV_LOCALHOST_REGEX.test(origin);
}

function buildCorsHeaders(origin: string | null, allowed: boolean): Record<string, string> {
  const headers: Record<string, string> = {
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
    Vary: "Origin",
  };
  if (origin && allowed) {
    headers["Access-Control-Allow-Origin"] = origin;
  }
  return headers;
}

function generateStateNonce(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/**
 * Edge Function: google-calendar-sync
 *
 * Ponto central de integração com a API do Google Calendar.
 * Autenticação: JWT do usuário no header Authorization (validado pelo Supabase Auth).
 */
Deno.serve(async (req: Request) => {
  const origin = req.headers.get("Origin");
  const allowedOrigins = parseAllowedOrigins();
  const originAllowed = !origin || isOriginAllowed(origin, allowedOrigins);
  const corsHeaders = buildCorsHeaders(origin, originAllowed);

  if (req.method === "OPTIONS") {
    if (!originAllowed) {
      return new Response(null, { status: 403, headers: { Vary: "Origin" } });
    }
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  if (!originAllowed) {
    return new Response(JSON.stringify({ error: "Origem não autorizada" }), {
      status: 403,
      headers: { "Content-Type": "application/json", Vary: "Origin" },
    });
  }

  const jsonResponse = (data: unknown, status = 200) =>
    new Response(JSON.stringify(data), {
      status,
      headers: { "Content-Type": "application/json", ...corsHeaders },
    });

  const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
  const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const GOOGLE_CLIENT_ID = Deno.env.get("GOOGLE_CLIENT_ID")!;

  const authHeader = req.headers.get("Authorization");
  if (!authHeader) {
    return jsonResponse({ error: "Authorization header ausente" }, 401);
  }

  const supabaseAnon = createClient(SUPABASE_URL, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: authHeader } },
  });
  const {
    data: { user },
    error: authError,
  } = await supabaseAnon.auth.getUser();
  if (authError || !user) {
    return jsonResponse({ error: "Token inválido" }, 401);
  }

  const usuarioId = user.id;
  const supabaseService = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

  let body: Record<string, unknown>;
  try {
    const parsed = await req.json();
    body = parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : {};
  } catch {
    return jsonResponse({ error: "Corpo JSON inválido" }, 400);
  }
  const { action } = body;

  if (action === "get_oauth_url") {
    const nonce = generateStateNonce();
    const nowIso = new Date().toISOString();
    const expiresAtIso = new Date(Date.now() + OAUTH_STATE_TTL_MS).toISOString();

    const { error: cleanupError } = await supabaseService
      .from("oauth_states")
      .delete()
      .lt("expires_at", nowIso);
    if (cleanupError) {
      console.error("Falha ao limpar oauth_states expirados:", cleanupError);
    }

    const { error: insertStateError } = await supabaseService
      .from("oauth_states")
      .insert({
        nonce,
        usuario_id: usuarioId,
        expires_at: expiresAtIso,
      });

    if (insertStateError) {
      console.error("Erro ao registrar state OAuth:", insertStateError);
      return jsonResponse({ error: "Não foi possível iniciar autorização OAuth" }, 500);
    }

    const REDIRECT_URI = `${SUPABASE_URL}/functions/v1/google-oauth-callback`;
    const oauthUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    oauthUrl.searchParams.set("client_id", GOOGLE_CLIENT_ID);
    oauthUrl.searchParams.set("redirect_uri", REDIRECT_URI);
    oauthUrl.searchParams.set("response_type", "code");
    oauthUrl.searchParams.set(
      "scope",
      "https://www.googleapis.com/auth/calendar.events openid email profile"
    );
    oauthUrl.searchParams.set("access_type", "offline");
    oauthUrl.searchParams.set("prompt", "consent");
    oauthUrl.searchParams.set("state", nonce);

    return jsonResponse({ url: oauthUrl.toString() });
  }

  if (action === "disconnect") {
    const { data: integracao, error: fetchErr } = await supabaseService
      .from("integracoes_google_agenda")
      .select("access_token, refresh_token")
      .eq("usuario_id", usuarioId)
      .maybeSingle();

    if (fetchErr) {
      console.error("Erro ao buscar integração para desconectar:", fetchErr);
      return jsonResponse({ error: "Erro ao consultar integração" }, 500);
    }

    const tokenToRevoke = integracao?.refresh_token || integracao?.access_token;
    if (tokenToRevoke) {
      try {
        const revokeRes = await fetch("https://oauth2.googleapis.com/revoke", {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({ token: tokenToRevoke }),
        });
        if (!revokeRes.ok) {
          const revokeBody = await revokeRes.text();
          console.warn("Revogação no Google retornou erro não bloqueante:", revokeRes.status, revokeBody);
        }
      } catch (revokeErr) {
        console.warn("Falha não bloqueante ao revogar token no Google:", revokeErr);
      }
    }

    const { error: deleteErr } = await supabaseService
      .from("integracoes_google_agenda")
      .delete()
      .eq("usuario_id", usuarioId);

    if (deleteErr) {
      console.error("Erro ao remover integração Google Agenda:", deleteErr);
      return jsonResponse({ error: "Erro ao desconectar Google Agenda" }, 500);
    }

    return jsonResponse({ ok: true });
  }

  try {
    if (action === "create") {
      const result = await syncCreateToGoogle(
        supabaseService,
        usuarioId,
        body.evento as EventoBroto
      );
      return jsonResponse(result);
    }

    if (action === "update") {
      await syncUpdateToGoogle(supabaseService, usuarioId, body.evento as EventoBroto);
      return jsonResponse({ ok: true });
    }

    if (action === "delete") {
      await syncDeleteToGoogle(supabaseService, usuarioId, String(body.google_event_id || ""));
      return jsonResponse({ ok: true });
    }

    if (action === "pull") {
      const result = await pullFromGoogle(supabaseService, usuarioId);
      return jsonResponse(result);
    }

    return jsonResponse({ error: "Action desconhecida" }, 400);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Erro interno na sincronização";
    const status =
      msg.includes("ausente") || msg.includes("inválido")
        ? 400
        : msg.includes("Google")
        ? 502
        : 400;
    return jsonResponse({ error: msg }, status);
  }
});
