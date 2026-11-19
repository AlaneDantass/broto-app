import { useCallback, useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import type { DataImportante } from "../types/database";
import { useAuth } from "../contexts/AuthContext";
import {
  dedupFetch,
  getCachedData,
  invalidateCachePrefix,
  subscribeCacheKey,
  subscribeSharedRealtime,
} from "../utils/hookCache";

export const useDatasImportantes = (blocoId?: string) => {
  const { user } = useAuth();
  const scope = blocoId ?? "all";
  const cacheKey = user ? `datasImportantes:${user.id}:${scope}` : null;

  const [datas, setDatas] = useState<DataImportante[]>(() =>
    cacheKey ? getCachedData<DataImportante[]>(cacheKey) ?? [] : []
  );
  const [loading, setLoading] = useState<boolean>(() =>
    cacheKey ? getCachedData<DataImportante[]>(cacheKey) === undefined : false
  );
  const [error, setError] = useState<string | null>(null);

  const fetchDatas = useCallback(
    async (force = false) => {
      if (!user || !cacheKey) return;
      try {
        if (getCachedData<DataImportante[]>(cacheKey) === undefined) {
          setLoading(true);
        }
        setError(null);

        const data = await dedupFetch<DataImportante[]>(
          cacheKey,
          async () => {
            let query = supabase
              .from("datas_importantes")
              .select("*")
              .eq("usuario_id", user.id)
              .order("data", { ascending: true });

            if (blocoId) {
              query = query.eq("bloco_id", blocoId);
            }

            const { data: rows, error: err } = await query;
            if (err) throw err;
            return (rows || []) as DataImportante[];
          },
          { force, staleTimeMs: 15_000 }
        );

        setDatas(data);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Erro ao carregar datas importantes"
        );
      } finally {
        setLoading(false);
      }
    },
    [user, blocoId, cacheKey]
  );

  useEffect(() => {
    if (!user || !cacheKey) {
      setDatas([]);
      setLoading(false);
      return;
    }

    const cached = getCachedData<DataImportante[]>(cacheKey);
    if (cached !== undefined) {
      setDatas(cached);
      setLoading(false);
    }

    fetchDatas();

    const unsubCache = subscribeCacheKey(cacheKey, () => {
      const updated = getCachedData<DataImportante[]>(cacheKey);
      if (updated !== undefined) setDatas(updated);
    });

    const unsubRealtime = subscribeSharedRealtime(
      "datas_importantes",
      user.id,
      () => {
        void fetchDatas(true);
      },
      scope
    );

    return () => {
      unsubCache();
      unsubRealtime();
    };
  }, [user, cacheKey, scope, fetchDatas]);

  const addData = async (
    novaData: Omit<DataImportante, "id" | "usuario_id" | "criado_em" | "lida">
  ) => {
    if (!user) throw new Error("Usuário não autenticado");
    const { error: err } = await supabase.from("datas_importantes").insert({
      ...novaData,
      usuario_id: user.id,
      lida: false,
    });
    if (err) throw err;
    invalidateCachePrefix(`datasImportantes:${user.id}:`);
    await fetchDatas(true);
  };

  const deleteData = async (id: string) => {
    if (!user) throw new Error("Usuário não autenticado");
    const { error: err } = await supabase
      .from("datas_importantes")
      .delete()
      .eq("id", id)
      .eq("usuario_id", user.id);
    if (err) throw err;
    invalidateCachePrefix(`datasImportantes:${user.id}:`);
    await fetchDatas(true);
  };

  const markAsRead = async (id: string) => {
    if (!user) throw new Error("Usuário não autenticado");
    const { error: err } = await supabase
      .from("datas_importantes")
      .update({ lida: true })
      .eq("id", id)
      .eq("usuario_id", user.id);
    if (err) throw err;
    invalidateCachePrefix(`datasImportantes:${user.id}:`);
    await fetchDatas(true);
  };

  const markAllAsRead = async () => {
    if (!user) return;
    const { error: err } = await supabase
      .from("datas_importantes")
      .update({ lida: true })
      .eq("usuario_id", user.id)
      .eq("lida", false);
    if (err) throw err;
    invalidateCachePrefix(`datasImportantes:${user.id}:`);
    await fetchDatas(true);
  };

  return {
    datas,
    loading,
    error,
    addData,
    deleteData,
    markAsRead,
    markAllAsRead,
    refetch: () => fetchDatas(true),
  };
};
