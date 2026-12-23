import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const STATE_NONCE_REGEX = /^[a-f0-9]{64}$/;

// Códigos que o Google pode devolver em ?error=. Qualquer outro vira "oauth_error".
const GOOGLE_OAUTH_ERRORS = new Set([
  "access_denied",
  "invalid_request",
  "unauthorized_client",
  "server_error",
  "temporarily_unavailable",
]);

// Manter em sincronia com a allowlist de textos em public/oauth-google.html.
const TAURI_HOSTNAME = "tauri.localhost";

// Destino vem só da configuração do servidor, nunca da requisição (evita open redirect).
function getAppOrigin(): string | null {
  for (const entry of (Deno.env.get("ALLOWED_ORIGINS") || "").split(",")) {
    const value = entry.trim();
    if (!URL.canParse(value)) continue;
    const url = new URL(value);
    if (url.protocol === "https:" && url.hostname !== TAURI_HOSTNAME) return url.origin;
  }
  return null;
}

/**
 * O Supabase entrega HTML de Edge Functions como text/plain com CSP sandbox,
 * então o resultado é exibido por uma página estática do app.
 * A URL leva apenas o status e um código de erro da allowlist.
 */
function redirectToResultPage(errorCode: string | null): Response {
  const headers: Record<string, string> = {
    "Cache-Control": "no-store",
    Pragma: "no-cache",
    "Referrer-Policy": "no-referrer",
    "X-Content-Type-Options": "nosniff",
  };

  const appOrigin = getAppOrigin();
  if (!appOrigin) {
    console.error("ALLOWED_ORIGINS sem origem https: não há página de retorno para redirecionar.");
    return new Response(
      errorCode
        ? `Não foi possível conectar o Google Agenda (${errorCode}). Volte ao Broto e tente novamente.`
        : "Google Agenda conectado. Você já pode fechar esta aba e voltar ao Broto.",
      {
        status: errorCode ? 400 : 200,
        headers: { ...headers, "Content-Type": "text/plain; charset=utf-8" },
      }
    );
  }

  const target = new URL("/oauth-google.html", appOrigin);
  target.searchParams.set("status", errorCode ? "error" : "success");
  if (errorCode) target.searchParams.set("error", errorCode);

  return new Response(null, {
    status: 303,
    headers: { ...headers, Location: target.toString() },
  });
}

/**
 * Edge Function: google-oauth-callback
 *
 * Consome o state nonce em oauth_states, troca o authorization code por tokens
 * do Google OAuth 2.0, salva na tabela integracoes_google_agenda e redireciona
 * (303) para /oauth-google.html, que confirma na Web e dispara o deep link broto://.
 */
Deno.serve(async (req: Request) => {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const rawError = url.searchParams.get("error");

  if (rawError) {
    return redirectToResultPage(GOOGLE_OAUTH_ERRORS.has(rawError) ? rawError : "oauth_error");
  }

  if (!code || !state || !STATE_NONCE_REGEX.test(state)) {
    return redirectToResultPage("invalid_state");
  }

  const GOOGLE_CLIENT_ID = Deno.env.get("GOOGLE_CLIENT_ID")!;
  const GOOGLE_CLIENT_SECRET = Deno.env.get("GOOGLE_CLIENT_SECRET")!;
  const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
  const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

  const REDIRECT_URI = `${SUPABASE_URL}/functions/v1/google-oauth-callback`;
  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

  try {
    // Consome o state atomicamente antes de chamar o Google
    const { data: consumedState, error: stateError } = await supabase
      .from("oauth_states")
      .delete()
      .eq("nonce", state)
      .gt("expires_at", new Date().toISOString())
      .select("usuario_id")
      .maybeSingle();

    if (stateError || !consumedState?.usuario_id) {
      if (stateError) {
        console.error("Erro ao validar oauth_states:", stateError);
      }
      return redirectToResultPage("expired_or_invalid_state");
    }

    const usuarioId = consumedState.usuario_id as string;

    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: GOOGLE_CLIENT_ID,
        client_secret: GOOGLE_CLIENT_SECRET,
        redirect_uri: REDIRECT_URI,
        grant_type: "authorization_code",
      }),
    });

    if (!tokenRes.ok) {
      const errBody = await tokenRes.text();
      console.error("Erro ao trocar code por tokens:", errBody);
      return redirectToResultPage("token_exchange_failed");
    }

    const tokenData = await tokenRes.json();
    const { access_token, refresh_token, expires_in } = tokenData;

    if (!access_token || !refresh_token) {
      console.error("Resposta OAuth do Google sem access_token/refresh_token");
      return redirectToResultPage("missing_tokens");
    }

    const userInfoRes = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
      headers: { Authorization: `Bearer ${access_token}` },
    });
    const userInfo = userInfoRes.ok ? await userInfoRes.json() : {};
    const emailGoogle = typeof userInfo.email === "string" ? userInfo.email : null;

    const expiresSeconds = typeof expires_in === "number" && expires_in > 0 ? expires_in : 3600;
    const tokenExpiraEm = new Date(Date.now() + expiresSeconds * 1000).toISOString();

    const { error: dbError } = await supabase
      .from("integracoes_google_agenda")
      .upsert(
        {
          usuario_id: usuarioId,
          access_token,
          refresh_token,
          token_expira_em: tokenExpiraEm,
          email_google: emailGoogle,
          conectado_em: new Date().toISOString(),
          ativo: true,
        },
        { onConflict: "usuario_id" }
      );

    if (dbError) {
      console.error("Erro ao salvar tokens:", dbError);
      return redirectToResultPage("db_error");
    }

    return redirectToResultPage(null);
  } catch (err) {
    console.error("Erro inesperado no callback:", err);
    return redirectToResultPage("unexpected_error");
  }
});
