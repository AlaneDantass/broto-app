import { useCallback, useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import type { Pensamento } from "../types/database";
import { useAuth } from "../contexts/AuthContext";
import {
  dedupFetch,
  getCachedData,
  invalidateCachePrefix,
  subscribeCacheKey,
  subscribeSharedRealtime,
} from "../utils/hookCache";

export const usePensamentos = () => {
  const { user } = useAuth();
  const cacheKey = user ? `pensamentos:${user.id}` : null;

  const [pensamentos, setPensamentos] = useState<Pensamento[]>(() =>
    cacheKey ? getCachedData<Pensamento[]>(cacheKey) ?? [] : []
  );
  const [loading, setLoading] = useState<boolean>(() =>
    cacheKey ? getCachedData<Pensamento[]>(cacheKey) === undefined : false
  );
  const [error, setError] = useState<string | null>(null);

  const fetchPensamentos = useCallback(
    async (force = false) => {
      if (!user || !cacheKey) return;
      try {
        if (getCachedData<Pensamento[]>(cacheKey) === undefined) {
          setLoading(true);
        }
        setError(null);

        const data = await dedupFetch<Pensamento[]>(
          cacheKey,
          async () => {
            const { data: rows, error: err } = await supabase
              .from("pensamentos")
              .select("*")
              .eq("usuario_id", user.id)
              .eq("triado", false)
              .order("criado_em", { ascending: false });

            if (err) throw err;
            return (rows || []) as Pensamento[];
          },
          { force, staleTimeMs: 12_000 }
        );

        setPensamentos(data);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Erro ao carregar pensamentos"
        );
      } finally {
        setLoading(false);
      }
    },
    [user, cacheKey]
  );

  useEffect(() => {
    if (!user || !cacheKey) {
      setPensamentos([]);
      setLoading(false);
      return;
    }

    const cached = getCachedData<Pensamento[]>(cacheKey);
    if (cached !== undefined) {
      setPensamentos(cached);
      setLoading(false);
    }

    fetchPensamentos();

    const unsubCache = subscribeCacheKey(cacheKey, () => {
      const updated = getCachedData<Pensamento[]>(cacheKey);
      if (updated !== undefined) setPensamentos(updated);
    });

    const unsubRealtime = subscribeSharedRealtime("pensamentos", user.id, () => {
      void fetchPensamentos(true);
    });

    return () => {
      unsubCache();
      unsubRealtime();
    };
  }, [user, cacheKey, fetchPensamentos]);

  const createPensamento = async (
    pensamento: Omit<Pensamento, "id" | "usuario_id" | "criado_em">
  ) => {
    if (!user) throw new Error("Usuário não autenticado");

    const { error: err } = await supabase.from("pensamentos").insert({
      ...pensamento,
      usuario_id: user.id,
      triado: false,
    });

    if (err) throw err;

    invalidateCachePrefix(`pensamentos:${user.id}`);
    await fetchPensamentos(true);
  };

  const triagePensamento = async (
    id: string,
    updates: {
      triado: boolean;
      destino_tipo?: string | null;
      destino_id?: string | null;
    }
  ) => {
    if (!user) throw new Error("Usuário não autenticado");
    const { error: err } = await supabase
      .from("pensamentos")
      .update(updates)
      .eq("id", id)
      .eq("usuario_id", user.id);

    if (err) throw err;

    invalidateCachePrefix(`pensamentos:${user.id}`);
    await fetchPensamentos(true);
  };

  const deletePensamento = async (id: string) => {
    if (!user) throw new Error("Usuário não autenticado");
    const { error: err } = await supabase
      .from("pensamentos")
      .delete()
      .eq("id", id)
      .eq("usuario_id", user.id);

    if (err) throw err;

    invalidateCachePrefix(`pensamentos:${user.id}`);
    await fetchPensamentos(true);
  };

  return {
    pensamentos,
    loading,
    error,
    createPensamento,
    triagePensamento,
    deletePensamento,
    refetch: () => fetchPensamentos(true),
  };
};
