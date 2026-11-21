import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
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

  const html = `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${safeTitle} — Broto</title>
  <style>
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
    <button onclick="window.close()">Fechar esta aba</button>
  </div>
  <script>
    try {
      const iframe = document.createElement("iframe");
      iframe.style.display = "none";
      iframe.src = ${safeDeepLink};
      document.body.appendChild(iframe);
    } catch (_) {}
  </script>
</body>
</html>`;

  return new Response(html, {
    status: options.ok ? 200 : 400,
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}

/**
 * Edge Function: google-oauth-callback
 *
 * Recebe o authorization code do Google OAuth 2.0, troca pelo par de tokens
 * (access_token + refresh_token), salva na tabela integracoes_google_agenda
 * e retorna confirmação para Web (Vercel) e deep link broto:// para Tauri.
 */
Deno.serve(async (req: Request) => {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state"); // contém o usuario_id
  const error = url.searchParams.get("error");

  if (error || !code || !state) {
    const errMsg = error || "missing_code_or_state";
    return renderCallbackPage({
      ok: false,
      title: "Não foi possível conectar",
      message: `Autorização não concluída (${errMsg}). Volte ao Broto e tente novamente.`,
      deepLink: `broto://oauth-error?error=${encodeURIComponent(errMsg)}`,
    });
  }

  const GOOGLE_CLIENT_ID = Deno.env.get("GOOGLE_CLIENT_ID")!;
  const GOOGLE_CLIENT_SECRET = Deno.env.get("GOOGLE_CLIENT_SECRET")!;
  const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
  const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

  const REDIRECT_URI = `${SUPABASE_URL}/functions/v1/google-oauth-callback`;

  try {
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
        deepLink: `broto://oauth-error?error=${encodeURIComponent("token_exchange_failed")}`,
      });
    }

    const tokenData = await tokenRes.json();
    const { access_token, refresh_token, expires_in } = tokenData;

    const userInfoRes = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
      headers: { Authorization: `Bearer ${access_token}` },
    });
    const userInfo = await userInfoRes.json();
    const emailGoogle = userInfo.email || null;

    const tokenExpiraEm = new Date(Date.now() + expires_in * 1000).toISOString();
    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    const { error: dbError } = await supabase
      .from("integracoes_google_agenda")
      .upsert(
        {
          usuario_id: state,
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
        deepLink: `broto://oauth-error?error=${encodeURIComponent("db_error")}`,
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
      deepLink: `broto://oauth-error?error=${encodeURIComponent("unexpected_error")}`,
    });
  }
});
