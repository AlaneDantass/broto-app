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

export const useBlocosArquivados = () => {
  const { user } = useAuth();
  const cacheKey = user ? `blocos-arquivados:${user.id}` : null;

  const [blocos, setBlocos] = useState<Bloco[]>(() =>
    cacheKey ? getCachedData<Bloco[]>(cacheKey) ?? [] : []
  );
  const [loading, setLoading] = useState<boolean>(() =>
    cacheKey ? getCachedData<Bloco[]>(cacheKey) === undefined : true
  );
  const [error, setError] = useState<string | null>(null);

  const fetchBlocosArquivados = useCallback(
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
              .eq("ativo", false)
              .neq("nome", "__sem_bloco__")
              .order("atualizado_em", { ascending: false });

            if (err) throw err;
            return (rows || []) as Bloco[];
          },
          { force, staleTimeMs: 15_000 }
        );

        setBlocos(data);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Erro ao carregar blocos arquivados"
        );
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

    fetchBlocosArquivados();

    const unsubCache = subscribeCacheKey(cacheKey, () => {
      const updated = getCachedData<Bloco[]>(cacheKey);
      if (updated !== undefined) setBlocos(updated);
    });

    const unsubRealtime = subscribeSharedRealtime(
      "blocos",
      user.id,
      () => {
        void fetchBlocosArquivados(true);
      },
      "archived"
    );

    return () => {
      unsubCache();
      unsubRealtime();
    };
  }, [user, cacheKey, fetchBlocosArquivados]);

  const restaurarBloco = async (id: string) => {
    if (!user) throw new Error("Usuário não autenticado");
    const { error: err } = await supabase
      .from("blocos")
      .update({ ativo: true })
      .eq("id", id)
      .eq("usuario_id", user.id);

    if (err) throw err;

    invalidateCachePrefix(`blocos:${user.id}`);
    invalidateCachePrefix(`blocos-arquivados:${user.id}`);
    await fetchBlocosArquivados(true);
  };

  const deletarPermanentemente = async (id: string) => {
    if (!user) throw new Error("Usuário não autenticado");
    const { error: err } = await supabase
      .from("blocos")
      .delete()
      .eq("id", id)
      .eq("usuario_id", user.id);

    if (err) throw err;

    invalidateCachePrefix(`blocos:${user.id}`);
    invalidateCachePrefix(`blocos-arquivados:${user.id}`);
    invalidateCachePrefix(`tasks:${user.id}:`);
    await fetchBlocosArquivados(true);
  };

  return {
    blocos,
    loading,
    error,
    restaurarBloco,
    deletarPermanentemente,
    refetch: () => fetchBlocosArquivados(true),
  };
};
