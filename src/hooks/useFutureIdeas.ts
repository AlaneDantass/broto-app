import { useCallback, useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import type { IdeiaFutura } from "../types/database";
import { useAuth } from "../contexts/AuthContext";
import {
  dedupFetch,
  getCachedData,
  invalidateCachePrefix,
  subscribeCacheKey,
  subscribeSharedRealtime,
} from "../utils/hookCache";

export const useFutureIdeas = () => {
  const { user } = useAuth();
  const cacheKey = user ? `ideiasFuturas:${user.id}` : null;

  const [ideias, setIdeias] = useState<IdeiaFutura[]>(() =>
    cacheKey ? getCachedData<IdeiaFutura[]>(cacheKey) ?? [] : []
  );
  const [loading, setLoading] = useState<boolean>(() =>
    cacheKey ? getCachedData<IdeiaFutura[]>(cacheKey) === undefined : false
  );
  const [error, setError] = useState<string | null>(null);

  const fetchIdeias = useCallback(
    async (force = false) => {
      if (!user || !cacheKey) return;
      try {
        if (getCachedData<IdeiaFutura[]>(cacheKey) === undefined) {
          setLoading(true);
        }
        setError(null);

        const data = await dedupFetch<IdeiaFutura[]>(
          cacheKey,
          async () => {
            const { data: rows, error: err } = await supabase
              .from("ideias_futuras")
              .select("*")
              .eq("usuario_id", user.id)
              .order("criado_em", { ascending: false });

            if (err) throw err;
            return (rows || []) as IdeiaFutura[];
          },
          { force, staleTimeMs: 15_000 }
        );

        setIdeias(data);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Erro ao carregar ideias"
        );
      } finally {
        setLoading(false);
      }
    },
    [user, cacheKey]
  );

  useEffect(() => {
    if (!user || !cacheKey) {
      setIdeias([]);
      setLoading(false);
      return;
    }

    const cached = getCachedData<IdeiaFutura[]>(cacheKey);
    if (cached !== undefined) {
      setIdeias(cached);
      setLoading(false);
    }

    fetchIdeias();

    const unsubCache = subscribeCacheKey(cacheKey, () => {
      const updated = getCachedData<IdeiaFutura[]>(cacheKey);
      if (updated !== undefined) setIdeias(updated);
    });

    const unsubRealtime = subscribeSharedRealtime("ideias_futuras", user.id, () => {
      void fetchIdeias(true);
    });

    return () => {
      unsubCache();
      unsubRealtime();
    };
  }, [user, cacheKey, fetchIdeias]);

  const createIdeia = async (
    ideia: Omit<IdeiaFutura, "id" | "usuario_id" | "criado_em">
  ) => {
    if (!user) throw new Error("Usuário não autenticado");

    const { error: err } = await supabase.from("ideias_futuras").insert({
      ...ideia,
      usuario_id: user.id,
    });

    if (err) throw err;

    invalidateCachePrefix(`ideiasFuturas:${user.id}`);
    await fetchIdeias(true);
  };

  const updateIdeia = async (
    id: string,
    updates: Partial<Omit<IdeiaFutura, "id" | "usuario_id" | "criado_em">>
  ) => {
    if (!user) throw new Error("Usuário não autenticado");
    const { error: err } = await supabase
      .from("ideias_futuras")
      .update(updates)
      .eq("id", id)
      .eq("usuario_id", user.id);

    if (err) throw err;

    invalidateCachePrefix(`ideiasFuturas:${user.id}`);
    await fetchIdeias(true);
  };

  const deleteIdeia = async (id: string) => {
    if (!user) throw new Error("Usuário não autenticado");
    const { error: err } = await supabase
      .from("ideias_futuras")
      .delete()
      .eq("id", id)
      .eq("usuario_id", user.id);

    if (err) throw err;

    invalidateCachePrefix(`ideiasFuturas:${user.id}`);
    await fetchIdeias(true);
  };

  return {
    ideias,
    loading,
    error,
    createIdeia,
    updateIdeia,
    deleteIdeia,
    refetch: () => fetchIdeias(true),
  };
};
