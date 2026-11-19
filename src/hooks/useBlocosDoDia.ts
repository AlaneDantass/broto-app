import { useCallback, useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import type { BlocoDoDia } from "../types/database";
import { useAuth } from "../contexts/AuthContext";
import {
  dedupFetch,
  getCachedData,
  invalidateCachePrefix,
  setCachedData,
  subscribeCacheKey,
  subscribeSharedRealtime,
} from "../utils/hookCache";

const getToday = () => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};

export const useBlocosDoDia = () => {
  const { user } = useAuth();
  const today = getToday();
  const cacheKey = user ? `blocosDoDia:${user.id}:${today}` : null;

  const [blocosDoDia, setBlocosDoDia] = useState<BlocoDoDia[]>(() =>
    cacheKey ? getCachedData<BlocoDoDia[]>(cacheKey) ?? [] : []
  );
  const [loading, setLoading] = useState<boolean>(() =>
    cacheKey ? getCachedData<BlocoDoDia[]>(cacheKey) === undefined : true
  );
  const [error, setError] = useState<string | null>(null);

  const fetchBlocosDoDia = useCallback(
    async (force = false) => {
      if (!user || !cacheKey) return;
      try {
        if (getCachedData<BlocoDoDia[]>(cacheKey) === undefined) {
          setLoading(true);
        }
        setError(null);

        const data = await dedupFetch<BlocoDoDia[]>(
          cacheKey,
          async () => {
            const currentToday = getToday();
            const { data: rows, error: err } = await supabase
              .from("blocos_do_dia")
              .select("*")
              .eq("usuario_id", user.id)
              .eq("data", currentToday)
              .order("ordem");

            if (err) throw err;
            return (rows || []) as BlocoDoDia[];
          },
          { force, staleTimeMs: 12_000 }
        );

        setBlocosDoDia(data);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Erro ao carregar plano do dia");
      } finally {
        setLoading(false);
      }
    },
    [user, cacheKey]
  );

  useEffect(() => {
    if (!user || !cacheKey) {
      setBlocosDoDia([]);
      setLoading(false);
      return;
    }

    const cached = getCachedData<BlocoDoDia[]>(cacheKey);
    if (cached !== undefined) {
      setBlocosDoDia(cached);
      setLoading(false);
    }

    fetchBlocosDoDia();

    const unsubCache = subscribeCacheKey(cacheKey, () => {
      const updated = getCachedData<BlocoDoDia[]>(cacheKey);
      if (updated !== undefined) setBlocosDoDia(updated);
    });

    const unsubRealtime = subscribeSharedRealtime("blocos_do_dia", user.id, () => {
      void fetchBlocosDoDia(true);
    });

    return () => {
      unsubCache();
      unsubRealtime();
    };
  }, [user, cacheKey, fetchBlocosDoDia]);

  const addBlocoDoDia = async (blocoId: string, prioridade: BlocoDoDia["prioridade"] = null) => {
    if (!user) throw new Error("Usuário não autenticado");

    const currentToday = getToday();
    const samePriority = blocosDoDia.filter((b) => b.prioridade === prioridade);
    const nextOrder =
      samePriority.length > 0
        ? Math.max(...samePriority.map((b) => b.ordem || 0)) + 1
        : 0;

    const { error: err } = await supabase.from("blocos_do_dia").insert({
      usuario_id: user.id,
      bloco_id: blocoId,
      data: currentToday,
      prioridade,
      ordem: nextOrder,
    });

    if (err) throw err;
    invalidateCachePrefix(`blocosDoDia:${user.id}:`);
    await fetchBlocosDoDia(true);
  };

  const removeBlocoDoDia = async (id: string) => {
    if (!user) throw new Error("Usuário não autenticado");
    const { error: err } = await supabase
      .from("blocos_do_dia")
      .delete()
      .eq("id", id)
      .eq("usuario_id", user.id);

    if (err) throw err;
    invalidateCachePrefix(`blocosDoDia:${user.id}:`);
    await fetchBlocosDoDia(true);
  };

  const updateBlocoDoDia = async (
    id: string,
    updates: Partial<Omit<BlocoDoDia, "id" | "usuario_id" | "criado_em">>
  ) => {
    if (!user || !cacheKey) throw new Error("Usuário não autenticado");

    const optimistic = blocosDoDia.map((b) => (b.id === id ? { ...b, ...updates } : b));
    setBlocosDoDia(optimistic);
    setCachedData(cacheKey, optimistic);

    const { error: err } = await supabase
      .from("blocos_do_dia")
      .update(updates)
      .eq("id", id)
      .eq("usuario_id", user.id);

    if (err) {
      await fetchBlocosDoDia(true);
      throw err;
    }
  };

  const reorderBlocosDoDia = async (reorderedItems: { id: string; ordem: number }[]) => {
    if (!user) return;

    const updates = reorderedItems.map((item) =>
      supabase
        .from("blocos_do_dia")
        .update({ ordem: item.ordem })
        .eq("id", item.id)
        .eq("usuario_id", user.id)
    );

    await Promise.all(updates);
    invalidateCachePrefix(`blocosDoDia:${user.id}:`);
    await fetchBlocosDoDia(true);
  };

  const addMultipleBlocosDoDia = async (
    selections: { blocoId: string; prioridade: BlocoDoDia["prioridade"] }[]
  ) => {
    if (!user) throw new Error("Usuário não autenticado");

    const currentToday = getToday();
    const priorityCounters: Record<string, number> = {};
    const existingByPriority: Record<string, number> = {};

    for (const b of blocosDoDia) {
      const key = b.prioridade || "null";
      existingByPriority[key] = Math.max(existingByPriority[key] || 0, (b.ordem || 0) + 1);
    }

    const inserts = selections.map((sel) => {
      const key = sel.prioridade || "null";
      const baseOrder = existingByPriority[key] || 0;
      const offset = priorityCounters[key] || 0;
      priorityCounters[key] = offset + 1;

      return {
        usuario_id: user.id,
        bloco_id: sel.blocoId,
        data: currentToday,
        prioridade: sel.prioridade,
        ordem: baseOrder + offset,
      };
    });

    const { error: err } = await supabase.from("blocos_do_dia").insert(inserts);
    if (err) throw err;
    invalidateCachePrefix(`blocosDoDia:${user.id}:`);
    await fetchBlocosDoDia(true);
  };

  return {
    blocosDoDia,
    loading,
    error,
    addBlocoDoDia,
    addMultipleBlocosDoDia,
    removeBlocoDoDia,
    updateBlocoDoDia,
    reorderBlocosDoDia,
    refetch: () => fetchBlocosDoDia(true),
  };
};
