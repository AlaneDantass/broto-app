import { useCallback, useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import type { Bloco } from "../types/database";
import { useAuth } from "../contexts/AuthContext";
import {
  dedupFetch,
  getCachedData,
  invalidateCachePrefix,
  subscribeCacheKey,
  subscribeSharedRealtime,
} from "../utils/hookCache";

export const useBlocos = () => {
  const { user } = useAuth();
  const cacheKey = user ? `blocos:${user.id}` : null;

  const [blocos, setBlocos] = useState<Bloco[]>(() =>
    cacheKey ? getCachedData<Bloco[]>(cacheKey) ?? [] : []
  );
  const [loading, setLoading] = useState<boolean>(() =>
    cacheKey ? getCachedData<Bloco[]>(cacheKey) === undefined : true
  );
  const [error, setError] = useState<string | null>(null);

  const fetchBlocos = useCallback(
    async (force = false) => {
      if (!user || !cacheKey) return;
      try {
        if (getCachedData<Bloco[]>(cacheKey) === undefined) {
          setLoading(true);
        }
        setError(null);

        const data = await dedupFetch<Bloco[]>(
          cacheKey,
          async () => {
            const { data: rows, error: err } = await supabase
              .from("blocos")
              .select("*")
              .eq("usuario_id", user.id)
              .eq("ativo", true)
              .neq("nome", "__sem_bloco__")
              .order("ordem");

            if (err) throw err;
            return (rows || []) as Bloco[];
          },
          { force, staleTimeMs: 15_000 }
        );

        setBlocos(data);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Erro ao carregar blocos");
      } finally {
        setLoading(false);
      }
    },
    [user, cacheKey]
  );

  useEffect(() => {
    if (!user || !cacheKey) {
      setBlocos([]);
      setLoading(false);
      return;
    }

    const cached = getCachedData<Bloco[]>(cacheKey);
    if (cached !== undefined) {
      setBlocos(cached);
      setLoading(false);
    }

    fetchBlocos();

    const unsubCache = subscribeCacheKey(cacheKey, () => {
      const updated = getCachedData<Bloco[]>(cacheKey);
      if (updated !== undefined) setBlocos(updated);
    });

    const unsubRealtime = subscribeSharedRealtime("blocos", user.id, () => {
      void fetchBlocos(true);
    });

    return () => {
      unsubCache();
      unsubRealtime();
    };
  }, [user, cacheKey, fetchBlocos]);

  const createBloco = async (
    bloco: Omit<Bloco, "id" | "usuario_id" | "criado_em" | "atualizado_em">
  ) => {
    if (!user) throw new Error("Usuário não autenticado");

    const { error: err } = await supabase.from("blocos").insert({
      ...bloco,
      usuario_id: user.id,
    });

    if (err) throw err;
    invalidateCachePrefix(`blocos:${user.id}`);
    await fetchBlocos(true);
  };

  const updateBloco = async (
    id: string,
    updates: Partial<Omit<Bloco, "id" | "usuario_id" | "criado_em" | "atualizado_em">>
  ) => {
    if (!user) throw new Error("Usuário não autenticado");
    const { error: err } = await supabase
      .from("blocos")
      .update(updates)
      .eq("id", id)
      .eq("usuario_id", user.id);

    if (err) throw err;
    invalidateCachePrefix(`blocos:${user.id}`);
    await fetchBlocos(true);
  };

  const deleteBloco = async (id: string) => {
    if (!user) throw new Error("Usuário não autenticado");
    const { error: err } = await supabase
      .from("blocos")
      .update({ ativo: false })
      .eq("id", id)
      .eq("usuario_id", user.id);

    if (err) throw err;
    invalidateCachePrefix(`blocos:${user.id}`);
    invalidateCachePrefix(`blocos-arquivados:${user.id}`);
    await fetchBlocos(true);
  };

  return {
    blocos,
    loading,
    error,
    createBloco,
    updateBloco,
    deleteBloco,
    refetch: () => fetchBlocos(true),
  };
};
