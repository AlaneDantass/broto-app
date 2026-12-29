import type { SupabaseClient } from "jsr:@supabase/supabase-js@2";

export class AuthError extends Error {
  status: number;
  constructor(message: string, status = 401) {
    super(message);
    this.status = status;
  }
}

export async function sha256Hex(raw: string): Promise<string> {
  const bytes = new TextEncoder().encode(raw);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function extractRawToken(req: Request): string | null {
  const authHeader = req.headers.get("Authorization");
  if (authHeader?.toLowerCase().startsWith("bearer ")) {
    const token = authHeader.slice(7).trim();
    if (token) return token;
  }

  const headerToken = req.headers.get("x-broto-token")?.trim();
  if (headerToken) return headerToken;

  return null;
}

export async function authenticateBrotoToken(
  supabase: SupabaseClient,
  req: Request
): Promise<{ usuarioId: string; tokenId: string; escopo: string; nome: string }> {
  const rawToken = extractRawToken(req);
  if (!rawToken || !rawToken.startsWith("brt_")) {
    throw new AuthError(
      "Token pessoal do Broto ausente ou inválido. Gere um token em Configurações > Acesso por IA (MCP)."
    );
  }

  const tokenHash = await sha256Hex(rawToken);
  const { data, error } = await supabase
    .from("broto_api_tokens")
    .select("id, usuario_id, nome, escopo, revogado_em, expira_em")
    .eq("token_hash", tokenHash)
    .is("revogado_em", null)
    .maybeSingle();

  if (error || !data) {
    throw new AuthError("Token do Broto inválido ou revogado.");
  }

  if (data.expira_em && new Date(data.expira_em as string).getTime() <= Date.now()) {
    throw new AuthError("Token do Broto expirado. Gere um novo token em Configurações.");
  }

  // Atualiza último uso de forma não bloqueante
  supabase
    .from("broto_api_tokens")
    .update({ ultimo_uso_em: new Date().toISOString() })
    .eq("id", data.id)
    .then(() => {})
    .catch((err) => console.error("Falha ao atualizar ultimo_uso_em:", err));

  return {
    usuarioId: data.usuario_id as string,
    tokenId: data.id as string,
    escopo: data.escopo as string,
    nome: data.nome as string,
  };
}
