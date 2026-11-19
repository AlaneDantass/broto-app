import { useCallback, useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { useAuth } from "../contexts/AuthContext";
import type { IntegracaoGoogleAgenda } from "../types/database";
import {
  dedupFetch,
  getCachedData,
  setCachedData,
  subscribeCacheKey,
  subscribeSharedRealtime,
} from "../utils/hookCache";

const SYNC_FUNCTION_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/google-calendar-sync`;

interface UseGoogleAgendaReturn {
  integrado: boolean;
  emailGoogle: string | null;
  conectadoEm: string | null;
  carregando: boolean;
  conectando: boolean;
  desconectando: boolean;
  conectar: () => Promise<void>;
  desconectar: () => Promise<void>;
  callSync: (body: Record<string, unknown>) => Promise<Response>;
}

/**
 * Hook responsável pelo estado da integração com Google Agenda.
 * Os tokens nunca chegam ao cliente — ficam apenas no servidor Supabase.
 */
export const useGoogleAgenda = (): UseGoogleAgendaReturn => {
  const { user } = useAuth();
  const cacheKey = user ? `googleAgenda:${user.id}` : null;

  const [integracao, setIntegracao] = useState<IntegracaoGoogleAgenda | null>(() =>
    cacheKey ? getCachedData<IntegracaoGoogleAgenda | null>(cacheKey) ?? null : null
  );
  const [carregando, setCarregando] = useState<boolean>(() =>
    cacheKey ? getCachedData<IntegracaoGoogleAgenda | null>(cacheKey) === undefined : false
  );
  const [conectando, setConectando] = useState(false);
  const [desconectando, setDesconectando] = useState(false);

  const fetchIntegracao = useCallback(
    async (force = false) => {
      if (!user || !cacheKey) {
        setCarregando(false);
        return;
      }
      try {
        const result = await dedupFetch<IntegracaoGoogleAgenda | null>(
          cacheKey,
          async () => {
            const { data } = await supabase
              .from("integracoes_google_agenda")
              .select("id, usuario_id, email_google, calendario_google_id, conectado_em, ativo")
              .eq("usuario_id", user.id)
              .eq("ativo", true)
              .maybeSingle();

            return (data as IntegracaoGoogleAgenda | null) ?? null;
          },
          { force, staleTimeMs: 30_000 }
        );

        setIntegracao(result);
        if (result) {
          setConectando(false);
        }
      } catch (err) {
        console.error("useGoogleAgenda: erro ao carregar integração", err);
      } finally {
        setCarregando(false);
      }
    },
    [user, cacheKey]
  );

  useEffect(() => {
    fetchIntegracao();

    if (!user || !cacheKey) return;

    const unsubCache = subscribeCacheKey(cacheKey, () => {
      const updated = getCachedData<IntegracaoGoogleAgenda | null>(cacheKey);
      if (updated !== undefined) setIntegracao(updated);
    });

    const unsubRealtime = subscribeSharedRealtime(
      "integracoes_google_agenda",
      user.id,
      () => {
        void fetchIntegracao(true);
      }
    );

    const handleWindowFocus = () => {
      void fetchIntegracao(true);
    };
    window.addEventListener("focus", handleWindowFocus);

    let unlistenFn: (() => void) | undefined;

    const setupDeepLinkListener = async () => {
      try {
        const { onOpenUrl } = await import("@tauri-apps/plugin-deep-link");
        unlistenFn = await onOpenUrl((urls: string[]) => {
          for (const url of urls) {
            if (url.startsWith("broto://oauth-success")) {
              setConectando(false);
              void fetchIntegracao(true);
            }
            if (url.startsWith("broto://oauth-error")) {
              const errParam = new URL(url).searchParams.get("error");
              console.error("OAuth Google falhou:", errParam);
              setConectando(false);
            }
          }
        });
      } catch {
        // Fora do Tauri (dev browser) — ignorar silenciosamente
      }
    };

    setupDeepLinkListener();

    return () => {
      unsubCache();
      unsubRealtime();
      window.removeEventListener("focus", handleWindowFocus);
      if (unlistenFn) unlistenFn();
    };
  }, [user, cacheKey, fetchIntegracao]);

  const conectar = useCallback(async () => {
    if (!user) return;
    setConectando(true);
    try {
      const session = await supabase.auth.getSession();
      const accessToken = session.data.session?.access_token;
      if (!accessToken) throw new Error("Sessão inválida");

      const res = await fetch(SYNC_FUNCTION_URL, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ action: "get_oauth_url" }),
      });

      if (!res.ok) throw new Error("Erro ao obter URL OAuth");
      const { url } = await res.json();

      try {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const opener = await import("@tauri-apps/plugin-opener" as any);
        await opener.open(url);
      } catch {
        window.open(url, "_blank");
      }
    } catch (err) {
      console.error("useGoogleAgenda: erro ao conectar", err);
      setConectando(false);
    }
  }, [user]);

  const desconectar = useCallback(async () => {
    if (!user || !cacheKey) return;
    setDesconectando(true);
    try {
      await supabase
        .from("integracoes_google_agenda")
        .delete()
        .eq("usuario_id", user.id);
      setCachedData(cacheKey, null);
      setIntegracao(null);
    } catch (err) {
      console.error("useGoogleAgenda: erro ao desconectar", err);
    } finally {
      setDesconectando(false);
    }
  }, [user, cacheKey]);

  const callSync = useCallback(
    async (body: Record<string, unknown>): Promise<Response> => {
      const session = await supabase.auth.getSession();
      const accessToken = session.data.session?.access_token;
      if (!accessToken) throw new Error("Sessão inválida");

      return fetch(SYNC_FUNCTION_URL, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      });
    },
    []
  );

  return {
    integrado: !!integracao,
    emailGoogle: integracao?.email_google ?? null,
    conectadoEm: integracao?.conectado_em ?? null,
    carregando,
    conectando,
    desconectando,
    conectar,
    desconectar,
    callSync,
  };
};
