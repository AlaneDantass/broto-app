import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const STATE_NONCE_REGEX = /^[a-f0-9]{64}$/;

const ALLOWED_OAUTH_ERRORS: Record<string, string> = {
  access_denied: "Acesso negado na conta Google.",
  invalid_request: "Solicitação de autorização inválida.",
  unauthorized_client: "Cliente OAuth não autorizado.",
  server_error: "O Google encontrou um erro temporário.",
  temporarily_unavailable: "Serviço do Google temporariamente indisponível.",
};

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function generateCspNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function renderCallbackPage(options: {
  ok: boolean;
  title: string;
  message: string;
  deepLink: string;
}): Response {
  const safeTitle = escapeHtml(options.title);
  const safeMsg = escapeHtml(options.message);
  const safeDeepLink = JSON.stringify(options.deepLink);
  const cspNonce = generateCspNonce();

  const html = `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${safeTitle} | Broto</title>
  <style nonce="${cspNonce}">
    body {
      margin: 0;
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      background: #fcfae2;
      color: #1c1c0e;
      font-family: system-ui, -apple-system, sans-serif;
      padding: 24px;
    }
    .card {
      max-width: 440px;
      width: 100%;
      background: #f7f5dc;
      border: 1px solid #c4c8bf;
      border-radius: 16px;
      padding: 28px;
      text-align: center;
      line-height: 1.6;
    }
    h1 {
      margin: 0 0 12px;
      font-size: 22px;
      color: ${options.ok ? "#375B32" : "#ba1a1a"};
    }
    p { margin: 0 0 20px; color: #434842; font-size: 15px; }
    button {
      background: #536347;
      color: #ffffff;
      border: none;
      border-radius: 8px;
      padding: 10px 18px;
      font-size: 14px;
      font-weight: 500;
      cursor: pointer;
    }
  </style>
</head>
<body>
  <div class="card">
    <h1>${safeTitle}</h1>
    <p>${safeMsg}</p>
    <button id="close-tab-btn" type="button">Fechar esta aba</button>
  </div>
  <script nonce="${cspNonce}">
    const closeBtn = document.getElementById("close-tab-btn");
    if (closeBtn) {
      closeBtn.addEventListener("click", () => window.close());
    }
    try {
      const iframe = document.createElement("iframe");
      iframe.style.display = "none";
      iframe.src = ${safeDeepLink};
      document.body.appendChild(iframe);
    } catch (err) {
      console.error("Falha ao disparar deep link OAuth:", err);
    }
  </script>
</body>
</html>`;

  return new Response(html, {
    status: options.ok ? 200 : 400,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      Pragma: "no-cache",
      "Referrer-Policy": "no-referrer",
      "X-Frame-Options": "DENY",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": `default-src 'none'; style-src 'nonce-${cspNonce}'; script-src 'nonce-${cspNonce}'; frame-src broto:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
    },
  });
}

/**
 * Edge Function: google-oauth-callback
 *
 * Consome o state nonce em oauth_states, troca o authorization code por tokens
 * do Google OAuth 2.0, salva na tabela integracoes_google_agenda e retorna
 * confirmação para Web e deep link broto:// para Tauri.
 */
Deno.serve(async (req: Request) => {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const rawError = url.searchParams.get("error");

  if (rawError) {
    const safeErrorCode = rawError in ALLOWED_OAUTH_ERRORS ? rawError : "oauth_error";
    const safeMessage =
      ALLOWED_OAUTH_ERRORS[rawError] || "Autorização não concluída pelo Google.";
    return renderCallbackPage({
      ok: false,
      title: "Não foi possível conectar",
      message: `${safeMessage} Volte ao Broto e tente novamente.`,
      deepLink: `broto://oauth-error?error=${encodeURIComponent(safeErrorCode)}`,
    });
  }

  if (!code || !state || !STATE_NONCE_REGEX.test(state)) {
    return renderCallbackPage({
      ok: false,
      title: "Solicitação inválida",
      message: "Parâmetros de autorização inválidos ou ausentes. Volte ao Broto e tente novamente.",
      deepLink: "broto://oauth-error?error=invalid_state",
    });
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
      return renderCallbackPage({
        ok: false,
        title: "Sessão de autorização expirada",
        message: "Este link de autorização já foi usado ou expirou. Volte ao Broto e tente conectar novamente.",
        deepLink: "broto://oauth-error?error=expired_or_invalid_state",
      });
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
      return renderCallbackPage({
        ok: false,
        title: "Falha na autorização",
        message: "Não foi possível validar o código do Google. Tente conectar novamente pelo Broto.",
        deepLink: "broto://oauth-error?error=token_exchange_failed",
      });
    }

    const tokenData = await tokenRes.json();
    const { access_token, refresh_token, expires_in } = tokenData;

    if (!access_token || !refresh_token) {
      console.error("Resposta OAuth do Google sem access_token/refresh_token");
      return renderCallbackPage({
        ok: false,
        title: "Falha na autorização",
        message: "O Google não retornou os tokens necessários. Tente conectar novamente pelo Broto.",
        deepLink: "broto://oauth-error?error=missing_tokens",
      });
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
      return renderCallbackPage({
        ok: false,
        title: "Erro ao salvar conexão",
        message: "Não foi possível salvar os dados no banco. Tente novamente pelo Broto.",
        deepLink: "broto://oauth-error?error=db_error",
      });
    }

    return renderCallbackPage({
      ok: true,
      title: "Google Agenda conectado",
      message: `Conta ${emailGoogle || "Google"} conectada ao Broto. Você já pode fechar esta aba e voltar para o app.`,
      deepLink: `broto://oauth-success?email=${encodeURIComponent(emailGoogle || "")}`,
    });
  } catch (err) {
    console.error("Erro inesperado no callback:", err);
    return renderCallbackPage({
      ok: false,
      title: "Erro inesperado",
      message: "Ocorreu um erro ao conectar o Google Agenda. Volte ao Broto e tente novamente.",
      deepLink: "broto://oauth-error?error=unexpected_error",
    });
  }
});
