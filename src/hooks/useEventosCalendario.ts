import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "../lib/supabase";
import type { EventoCalendario } from "../types/database";
import { useAuth } from "../contexts/AuthContext";
import { useGoogleAgenda } from "./useGoogleAgenda";
import {
  dedupFetch,
  getCachedData,
  invalidateCachePrefix,
  subscribeCacheKey,
  subscribeSharedRealtime,
} from "../utils/hookCache";

/** Intervalo de polling Google → Broto (5 minutos) */
const PULL_INTERVAL_MS = 5 * 60 * 1000;

export const useEventosCalendario = () => {
  const { user } = useAuth();
  const cacheKey = user ? `eventosCalendario:${user.id}` : null;

  const [eventos, setEventos] = useState<EventoCalendario[]>(() =>
    cacheKey ? getCachedData<EventoCalendario[]>(cacheKey) ?? [] : []
  );
  const [loading, setLoading] = useState<boolean>(() =>
    cacheKey ? getCachedData<EventoCalendario[]>(cacheKey) === undefined : false
  );
  const [error, setError] = useState<string | null>(null);
  const pullIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const { integrado, callSync } = useGoogleAgenda();

  const fetchEventos = useCallback(
    async (force = false) => {
      if (!user || !cacheKey) return;
      try {
        if (getCachedData<EventoCalendario[]>(cacheKey) === undefined) {
          setLoading(true);
        }
        setError(null);

        const data = await dedupFetch<EventoCalendario[]>(
          cacheKey,
          async () => {
            const { data: rows, error: err } = await supabase
              .from("eventos_calendario")
              .select("*")
              .eq("usuario_id", user.id)
              .order("data", { ascending: true });

            if (err) throw err;
            return (rows || []) as EventoCalendario[];
          },
          { force, staleTimeMs: 15_000 }
        );

        setEventos(data);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Erro ao carregar eventos"
        );
      } finally {
        setLoading(false);
      }
    },
    [user, cacheKey]
  );

  const pullFromGoogle = useCallback(async () => {
    if (!integrado) return;
    try {
      const res = await callSync({ action: "pull" });
      if (res.ok) {
        const { importados } = await res.json();
        if (importados > 0) {
          await fetchEventos(true);
        }
      }
    } catch (err) {
      console.error("pullFromGoogle: erro", err);
    }
  }, [integrado, callSync, fetchEventos]);

  useEffect(() => {
    if (!user || !cacheKey) {
      setEventos([]);
      setLoading(false);
      return;
    }

    const cached = getCachedData<EventoCalendario[]>(cacheKey);
    if (cached !== undefined) {
      setEventos(cached);
      setLoading(false);
    }

    fetchEventos();

    const unsubCache = subscribeCacheKey(cacheKey, () => {
      const updated = getCachedData<EventoCalendario[]>(cacheKey);
      if (updated !== undefined) setEventos(updated);
    });

    const unsubRealtime = subscribeSharedRealtime(
      "eventos_calendario",
      user.id,
      () => {
        void fetchEventos(true);
      }
    );

    return () => {
      unsubCache();
      unsubRealtime();
    };
  }, [user, cacheKey, fetchEventos]);

  useEffect(() => {
    if (pullIntervalRef.current) {
      clearInterval(pullIntervalRef.current);
      pullIntervalRef.current = null;
    }

    if (integrado) {
      pullFromGoogle();
      pullIntervalRef.current = setInterval(pullFromGoogle, PULL_INTERVAL_MS);
    }

    return () => {
      if (pullIntervalRef.current) {
        clearInterval(pullIntervalRef.current);
        pullIntervalRef.current = null;
      }
    };
  }, [integrado, pullFromGoogle]);

  const createEvento = async (
    evento: Omit<EventoCalendario, "id" | "usuario_id" | "criado_em">,
    options?: { skipGoogleSync?: boolean }
  ): Promise<EventoCalendario | null> => {
    if (!user) throw new Error("Usuário não autenticado");

    const eventoComOrigem = { ...evento, origem: "manual" as const };

    const { data: created, error: err } = await supabase
      .from("eventos_calendario")
      .insert({ ...eventoComOrigem, usuario_id: user.id })
      .select()
      .single();

    if (err) throw err;

    invalidateCachePrefix(`eventosCalendario:${user.id}`);
    await fetchEventos(true);

    if (integrado && created && !options?.skipGoogleSync) {
      callSync({ action: "create", evento: created }).catch((syncErr) =>
        console.error("createEvento: erro ao sincronizar com Google", syncErr)
      );
    }

    return (created as EventoCalendario) ?? null;
  };

  const updateEvento = async (
    id: string,
    updates: Partial<Omit<EventoCalendario, "id" | "usuario_id" | "criado_em">>
  ) => {
    if (!user) throw new Error("Usuário não autenticado");
    const { error: err } = await supabase
      .from("eventos_calendario")
      .update(updates)
      .eq("id", id)
      .eq("usuario_id", user.id);

    if (err) throw err;

    invalidateCachePrefix(`eventosCalendario:${user.id}`);
    await fetchEventos(true);

    if (integrado) {
      const eventoAtualizado = eventos.find((e) => e.id === id);
      if (
        eventoAtualizado?.origem === "manual" &&
        eventoAtualizado?.google_event_id
      ) {
        const eventoMerged = { ...eventoAtualizado, ...updates };
        callSync({ action: "update", evento: eventoMerged }).catch((syncErr) =>
          console.error("updateEvento: erro ao sincronizar com Google", syncErr)
        );
      }
    }
  };

  const deleteEvento = async (id: string) => {
    if (!user) throw new Error("Usuário não autenticado");
    const eventoParaDeletar = eventos.find((e) => e.id === id);

    const { error: err } = await supabase
      .from("eventos_calendario")
      .delete()
      .eq("id", id)
      .eq("usuario_id", user.id);

    if (err) throw err;

    invalidateCachePrefix(`eventosCalendario:${user.id}`);
    await fetchEventos(true);

    if (
      integrado &&
      eventoParaDeletar?.origem === "manual" &&
      eventoParaDeletar?.google_event_id
    ) {
      callSync({
        action: "delete",
        google_event_id: eventoParaDeletar.google_event_id,
      }).catch((syncErr) =>
        console.error("deleteEvento: erro ao sincronizar com Google", syncErr)
      );
    }
  };

  const getEventosDoMes = (ano: number, mes: number) => {
    return eventos.filter((e) => {
      const [year, month] = e.data.split("-").slice(0, 2);
      return parseInt(year) === ano && parseInt(month) === mes;
    });
  };

  const getEventosDoDia = (data: string) => {
    return eventos.filter((e) => e.data === data);
  };

  return {
    eventos,
    loading,
    error,
    createEvento,
    updateEvento,
    deleteEvento,
    getEventosDoMes,
    getEventosDoDia,
    pullFromGoogle,
    refetch: () => fetchEventos(true),
  };
};
