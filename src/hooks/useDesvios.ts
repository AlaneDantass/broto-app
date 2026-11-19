import { useCallback, useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import type { Desvio } from "../types/database";
import { useAuth } from "../contexts/AuthContext";
import {
  dedupFetch,
  getCachedData,
  invalidateCachePrefix,
  subscribeCacheKey,
  subscribeSharedRealtime,
} from "../utils/hookCache";

export const useDesvios = () => {
  const { user } = useAuth();
  const cacheKey = user ? `desvios:${user.id}` : null;

  const [desvios, setDesvios] = useState<Desvio[]>(() =>
    cacheKey ? getCachedData<Desvio[]>(cacheKey) ?? [] : []
  );
  const [loading, setLoading] = useState<boolean>(() =>
    cacheKey ? getCachedData<Desvio[]>(cacheKey) === undefined : false
  );
  const [error, setError] = useState<string | null>(null);

  const fetchDesvios = useCallback(
    async (force = false) => {
      if (!user || !cacheKey) return;
      try {
        if (getCachedData<Desvio[]>(cacheKey) === undefined) {
          setLoading(true);
        }
        setError(null);

        const data = await dedupFetch<Desvio[]>(
          cacheKey,
          async () => {
            const { data: rows, error: err } = await supabase
              .from("desvios")
              .select("*")
              .eq("usuario_id", user.id)
              .order("criado_em", { ascending: false });

            if (err) throw err;
            return (rows || []) as Desvio[];
          },
          { force, staleTimeMs: 12_000 }
        );

        setDesvios(data);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Erro ao carregar desvios"
        );
      } finally {
        setLoading(false);
      }
    },
    [user, cacheKey]
  );

  useEffect(() => {
    if (!user || !cacheKey) {
      setDesvios([]);
      setLoading(false);
      return;
    }

    const cached = getCachedData<Desvio[]>(cacheKey);
    if (cached !== undefined) {
      setDesvios(cached);
      setLoading(false);
    }

    fetchDesvios();

    const unsubCache = subscribeCacheKey(cacheKey, () => {
      const updated = getCachedData<Desvio[]>(cacheKey);
      if (updated !== undefined) setDesvios(updated);
    });

    const unsubRealtime = subscribeSharedRealtime("desvios", user.id, () => {
      void fetchDesvios(true);
    });

    return () => {
      unsubCache();
      unsubRealtime();
    };
  }, [user, cacheKey, fetchDesvios]);

  const createDesvio = async (
    desvio: Omit<Desvio, "id" | "usuario_id" | "criado_em">
  ) => {
    if (!user) throw new Error("Usuário não autenticado");

    const { error: err } = await supabase.from("desvios").insert({
      ...desvio,
      usuario_id: user.id,
    });

    if (err) throw err;

    invalidateCachePrefix(`desvios:${user.id}`);
    await fetchDesvios(true);
  };

  const updateDesvio = async (
    id: string,
    updates: Partial<Omit<Desvio, "id" | "usuario_id" | "criado_em">>
  ) => {
    if (!user) throw new Error("Usuário não autenticado");
    const { error: err } = await supabase
      .from("desvios")
      .update(updates)
      .eq("id", id)
      .eq("usuario_id", user.id);

    if (err) throw err;

    invalidateCachePrefix(`desvios:${user.id}`);
    await fetchDesvios(true);
  };

  const deleteDesvio = async (id: string) => {
    if (!user) throw new Error("Usuário não autenticado");
    const { error: err } = await supabase
      .from("desvios")
      .delete()
      .eq("id", id)
      .eq("usuario_id", user.id);

    if (err) throw err;

    invalidateCachePrefix(`desvios:${user.id}`);
    await fetchDesvios(true);
  };

  const toggleDesvio = async (id: string) => {
    const desvio = desvios.find((d) => d.id === id);
    if (!desvio) return;

    await updateDesvio(id, {
      concluido: !desvio.concluido,
    });
  };

  return {
    desvios,
    loading,
    error,
    createDesvio,
    updateDesvio,
    deleteDesvio,
    toggleDesvio,
    refetch: () => fetchDesvios(true),
  };
};
