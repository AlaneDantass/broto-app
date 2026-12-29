import { useCallback, useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { useAuth } from "../contexts/AuthContext";

export interface BrotoApiToken {
  id: string;
  nome: string;
  token_prefixo: string;
  ultimo_uso_em: string | null;
  escopo: "tudo" | "projetos";
  expira_em: string | null;
  criado_em: string;
}

async function sha256Hex(raw: string): Promise<string> {
  const bytes = new TextEncoder().encode(raw);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function generateRawToken(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  return `brt_${hex}`;
}

export const useApiTokens = () => {
  const { user } = useAuth();
  const [tokens, setTokens] = useState<BrotoApiToken[]>([]);
  const [loading, setLoading] = useState(Boolean(user));
  const [creating, setCreating] = useState(false);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadTokens = useCallback(async (userId: string) => {
    const { data, error: err } = await supabase
      .from("broto_api_tokens")
      .select("id, nome, escopo, token_prefixo, ultimo_uso_em, expira_em, criado_em")
      .eq("usuario_id", userId)
      .is("revogado_em", null)
      .order("criado_em", { ascending: false });

    if (err) throw err;
    return (data as BrotoApiToken[]) || [];
  }, []);

  const fetchTokens = useCallback(async () => {
    if (!user) {
      setTokens([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const rows = await loadTokens(user.id);
      setTokens(rows);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao carregar tokens.");
    } finally {
      setLoading(false);
    }
  }, [user, loadTokens]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    loadTokens(user.id)
      .then((rows) => {
        if (active) setTokens(rows);
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : "Erro ao carregar tokens.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user, loadTokens]);

  const createToken = async (
    nome: string,
    escopo: "tudo" | "projetos" = "tudo"
  ): Promise<{ id: string; token: string }> => {
    if (!user) throw new Error("Usuário não autenticado.");
    setCreating(true);
    setError(null);
    try {
      const rawToken = generateRawToken();
      const tokenHash = await sha256Hex(rawToken);
      const tokenPrefixo = `${rawToken.slice(0, 12)}...`;

      const { data, error: err } = await supabase
        .from("broto_api_tokens")
        .insert({
          usuario_id: user.id,
          nome: (nome.trim() || "Antigravity").slice(0, 50),
          token_hash: tokenHash,
          token_prefixo: tokenPrefixo,
          escopo,
        })
        .select("id")
        .single();

      if (err) throw err;
      await fetchTokens();
      return { id: data.id as string, token: rawToken };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Erro ao gerar token.";
      setError(msg);
      throw err;
    } finally {
      setCreating(false);
    }
  };

  const revokeToken = async (id: string): Promise<boolean> => {
    if (!user) return false;
    setRevokingId(id);
    setError(null);
    try {
      const { error: err } = await supabase.rpc("revoke_broto_api_token", {
        p_token_id: id,
      });

      if (err) throw err;
      setTokens((prev) => prev.filter((t) => t.id !== id));
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao revogar token.");
      return false;
    } finally {
      setRevokingId(null);
    }
  };

  return {
    tokens: user ? tokens : [],
    loading: user ? loading : false,
    creating,
    revokingId,
    error,
    createToken,
    revokeToken,
    refetch: fetchTokens,
  };
};
