import { useCallback, useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import type { Task } from "../types/database";
import { useAuth } from "../contexts/AuthContext";
import { useConfiguracoes } from "./useConfiguracoes";
import { playRewardSound } from "../utils/rewardSound";
import {
  dedupFetch,
  getCachedData,
  invalidateCachePrefix,
  subscribeCacheKey,
  subscribeSharedRealtime,
} from "../utils/hookCache";
import { emitTaskCompleted, emitTaskDeleted, onTasksChanged } from "../utils/taskEvents";

async function getOrCreateHiddenSemBlocoId(userId: string): Promise<string> {
  const { data: existing } = await supabase
    .from("blocos")
    .select("id")
    .eq("usuario_id", userId)
    .eq("nome", "__sem_bloco__")
    .limit(1)
    .maybeSingle();

  if (existing?.id) return existing.id;

  const { data: created, error: createErr } = await supabase
    .from("blocos")
    .insert({
      usuario_id: userId,
      nome: "__sem_bloco__",
      descricao: "Bloco interno para tarefas sem bloco",
      categoria: "Personal",
      icone: "Sprout",
      meta_total: 1,
      meta_atual: 0,
      meta_label: "Tarefas",
      ordem: 9999,
      ativo: false,
    })
    .select("id")
    .single();

  if (createErr || !created?.id) {
    throw createErr || new Error("Não foi possível preparar tarefa sem bloco");
  }

  return created.id;
}

function isNullBlocoConstraintError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const code = "code" in err ? String((err as { code?: unknown }).code) : "";
  const msg =
    "message" in err ? String((err as { message?: unknown }).message).toLowerCase() : "";
  return (
    code === "23502" ||
    (msg.includes("bloco_id") && (msg.includes("null") || msg.includes("constraint")))
  );
}

export const useTasks = (blocoId?: string) => {
  const { user } = useAuth();
  const { config } = useConfiguracoes();
  const scope = blocoId ?? "all";
  const cacheKey = user ? `tasks:${user.id}:${scope}` : null;

  const [tasks, setTasks] = useState<Task[]>(() =>
    cacheKey ? getCachedData<Task[]>(cacheKey) ?? [] : []
  );
  const [loading, setLoading] = useState<boolean>(() =>
    cacheKey ? getCachedData<Task[]>(cacheKey) === undefined : false
  );
  const [error, setError] = useState<string | null>(null);

  const fetchTasks = useCallback(
    async (force = false) => {
      if (!user || !cacheKey) return;
      try {
        if (getCachedData<Task[]>(cacheKey) === undefined) {
          setLoading(true);
        }
        setError(null);

        const data = await dedupFetch<Task[]>(
          cacheKey,
          async () => {
            let query = supabase
              .from("tasks")
              .select("*")
              .eq("usuario_id", user.id);

            if (blocoId) {
              query = query.eq("bloco_id", blocoId);
            }

            const { data: rows, error: err } = await query.order("criado_em", {
              ascending: false,
            });

            if (err) throw err;
            return (rows || []) as Task[];
          },
          { force, staleTimeMs: 12_000 }
        );

        setTasks(data);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Erro ao carregar tasks");
      } finally {
        setLoading(false);
      }
    },
    [user, blocoId, cacheKey]
  );

  useEffect(() => {
    if (!user || !cacheKey) {
      setTasks([]);
      setLoading(false);
      return;
    }

    const cached = getCachedData<Task[]>(cacheKey);
    if (cached !== undefined) {
      setTasks(cached);
      setLoading(false);
    }

    fetchTasks();

    const unsubCache = subscribeCacheKey(cacheKey, () => {
      const updated = getCachedData<Task[]>(cacheKey);
      if (updated !== undefined) setTasks(updated);
    });

    const unsubRealtime = subscribeSharedRealtime(
      "tasks",
      user.id,
      () => {
        void fetchTasks(true);
      },
      scope
    );

    const unsubChanged = onTasksChanged(() => void fetchTasks(true));

    return () => {
      unsubChanged();
      unsubCache();
      unsubRealtime();
    };
  }, [user, cacheKey, scope, fetchTasks]);

  const createTask = async (
    task: Omit<Task, "id" | "usuario_id" | "criado_em" | "atualizado_em">
  ) => {
    if (!user) throw new Error("Usuário não autenticado");

    const normalizedBlocoId =
      !task.bloco_id ||
      task.bloco_id === "temp-id" ||
      task.bloco_id === "__sem_bloco__"
        ? null
        : task.bloco_id;

    const payload = {
      ...task,
      bloco_id: normalizedBlocoId,
      contexto: normalizedBlocoId ? task.contexto : task.contexto || "sem_bloco",
      usuario_id: user.id,
    };

    const { error: err } = await supabase.from("tasks").insert(payload);

    if (err) {
      if (normalizedBlocoId === null && isNullBlocoConstraintError(err)) {
        const fallbackId = await getOrCreateHiddenSemBlocoId(user.id);
        const { error: retryErr } = await supabase.from("tasks").insert({
          ...payload,
          bloco_id: fallbackId,
          contexto: payload.contexto === "feito_hoje" ? "feito_hoje" : "sem_bloco",
        });
        if (retryErr) throw retryErr;
      } else {
        throw err;
      }
    }

    invalidateCachePrefix(`tasks:${user.id}:`);
    await fetchTasks(true);
  };

  const updateTask = async (
    id: string,
    updates: Partial<Omit<Task, "id" | "usuario_id" | "criado_em" | "atualizado_em">>
  ) => {
    if (!user) throw new Error("Usuário não autenticado");

    const nextUpdates = { ...updates };
    const clearingBloco =
      "bloco_id" in nextUpdates &&
      (!nextUpdates.bloco_id ||
        nextUpdates.bloco_id === "temp-id" ||
        nextUpdates.bloco_id === "__sem_bloco__");

    if (clearingBloco) {
      nextUpdates.bloco_id = null;
      if (!nextUpdates.contexto) nextUpdates.contexto = "sem_bloco";
    } else if ("bloco_id" in nextUpdates && nextUpdates.bloco_id && nextUpdates.contexto === undefined) {
      nextUpdates.contexto = null;
    }

    const { error: err } = await supabase
      .from("tasks")
      .update(nextUpdates)
      .eq("id", id)
      .eq("usuario_id", user.id);

    if (err) {
      if (clearingBloco && isNullBlocoConstraintError(err)) {
        const fallbackId = await getOrCreateHiddenSemBlocoId(user.id);
        const { error: retryErr } = await supabase
          .from("tasks")
          .update({
            ...nextUpdates,
            bloco_id: fallbackId,
            contexto: nextUpdates.contexto === "feito_hoje" ? "feito_hoje" : "sem_bloco",
          })
          .eq("id", id)
          .eq("usuario_id", user.id);
        if (retryErr) throw retryErr;
      } else {
        throw err;
      }
    }

    // Só depois de gravar: encerra o Pomodoro da tarefa concluída.
    if (updates.status === "concluida") emitTaskCompleted(id);
    invalidateCachePrefix(`tasks:${user.id}:`);
    await fetchTasks(true);
  };

  const deleteTask = async (id: string) => {
    if (!user) throw new Error("Usuário não autenticado");
    const { error: err } = await supabase
      .from("tasks")
      .delete()
      .eq("id", id)
      .eq("usuario_id", user.id);

    if (err) throw err;

    emitTaskDeleted(id);
    invalidateCachePrefix(`tasks:${user.id}:`);
    await fetchTasks(true);
  };

  const toggleTask = async (id: string, status: Task["status"]) => {
    const newStatus = status === "concluida" ? "pendente" : "concluida";

    await updateTask(id, {
      status: newStatus,
      concluido_em:
        newStatus === "concluida" ? new Date().toISOString() : undefined,
    });

    // Toca som de recompensa ao concluir (ativado por padrão)
    if (newStatus === "concluida" && (config?.som_recompensa_ativo ?? true)) {
      playRewardSound();
    }
  };

  return {
    tasks,
    loading,
    error,
    createTask,
    updateTask,
    deleteTask,
    toggleTask,
    refetch: () => fetchTasks(true),
  };
};
