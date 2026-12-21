import { useCallback, useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { useAuth } from "../contexts/AuthContext";
import type { IntegracaoGoogleAgenda } from "../types/database";
import {
  dedupFetch,
  getCachedData,
  setCachedData,
  subscribeCacheKey,
} from "../utils/hookCache";

const SYNC_FUNCTION_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/google-calendar-sync`;
const isTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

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
 * Os tokens ficam isolados no servidor Supabase e nunca chegam ao cliente.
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
            const { data, error } = await supabase.rpc("get_my_google_agenda_status");
            if (error) throw error;
            const row = Array.isArray(data) ? data[0] : data;
            return (row as IntegracaoGoogleAgenda | null) ?? null;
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

    const handleWindowFocus = () => {
      void fetchIntegracao(true);
    };
    window.addEventListener("focus", handleWindowFocus);

    let cancelled = false;
    let unlistenFn: (() => void) | undefined;

    const setupDeepLinkListener = async () => {
      if (!isTauri) return;
      try {
        const { onOpenUrl } = await import("@tauri-apps/plugin-deep-link");
        const unlisten = await onOpenUrl((urls: string[]) => {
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
        if (cancelled) {
          unlisten();
        } else {
          unlistenFn = unlisten;
        }
      } catch (err) {
        console.error("useGoogleAgenda: falha ao registrar deep link OAuth", err);
      }
    };

    void setupDeepLinkListener();

    return () => {
      cancelled = true;
      unsubCache();
      window.removeEventListener("focus", handleWindowFocus);
      if (unlistenFn) unlistenFn();
    };
  }, [user, cacheKey, fetchIntegracao]);

  const conectar = useCallback(async () => {
    if (!user) return;
    setConectando(true);
    try {
      const res = await callSync({ action: "get_oauth_url" });
      if (!res.ok) throw new Error("Erro ao obter URL OAuth");
      const { url } = await res.json();

      if (isTauri) {
        const { openUrl } = await import("@tauri-apps/plugin-opener");
        await openUrl(url);
      } else {
        window.open(url, "_blank", "noopener,noreferrer");
      }
    } catch (err) {
      console.error("useGoogleAgenda: erro ao conectar", err);
      setConectando(false);
    }
  }, [user, callSync]);

  const desconectar = useCallback(async () => {
    if (!user || !cacheKey) return;
    setDesconectando(true);
    try {
      const res = await callSync({ action: "disconnect" });
      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(
          typeof errBody?.error === "string"
            ? errBody.error
            : "Erro ao desconectar Google Agenda"
        );
      }
      setCachedData(cacheKey, null);
      setIntegracao(null);
    } catch (err) {
      console.error("useGoogleAgenda: erro ao desconectar", err);
    } finally {
      setDesconectando(false);
    }
  }, [user, cacheKey, callSync]);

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
