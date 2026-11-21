import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import {
  pullFromGoogle,
  syncCreateToGoogle,
  syncDeleteToGoogle,
  syncUpdateToGoogle,
  type EventoBroto,
} from "../_shared/googleCalendar.ts";

/**
 * Edge Function: google-calendar-sync
 *
 * Ponto central de integração com a API do Google Calendar.
 * Autenticação: JWT do usuário no header Authorization (validado pelo Supabase Auth).
 */
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, {
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        "Access-Control-Allow-Headers": "Authorization, Content-Type",
      },
    });
  }

  const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
  const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const GOOGLE_CLIENT_ID = Deno.env.get("GOOGLE_CLIENT_ID")!;

  const authHeader = req.headers.get("Authorization");
  if (!authHeader) {
    return new Response(JSON.stringify({ error: "Authorization header ausente" }), {
      status: 401,
      headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" },
    });
  }

  const supabaseAnon = createClient(SUPABASE_URL, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: authHeader } },
  });
  const {
    data: { user },
    error: authError,
  } = await supabaseAnon.auth.getUser();
  if (authError || !user) {
    return new Response(JSON.stringify({ error: "Token inválido" }), {
      status: 401,
      headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" },
    });
  }

  const usuarioId = user.id;
  const supabaseService = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
  const body = await req.json().catch(() => ({}));
  const { action } = body;

  const jsonResponse = (data: unknown, status = 200) =>
    new Response(JSON.stringify(data), {
      status,
      headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" },
    });

  if (action === "get_oauth_url") {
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
    oauthUrl.searchParams.set("state", usuarioId);

    return jsonResponse({ url: oauthUrl.toString() });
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
    const status = msg.includes("ausente")
      ? 400
      : msg.includes("Google")
      ? 502
      : 400;
    return jsonResponse({ error: msg }, status);
  }
});
