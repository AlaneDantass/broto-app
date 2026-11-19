import { useCallback, useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import type { ConfiguracaoUsuario } from "../types/database";
import { useAuth } from "../contexts/AuthContext";
import {
  dedupFetch,
  getCachedData,
  setCachedData,
  subscribeCacheKey,
  subscribeSharedRealtime,
} from "../utils/hookCache";

export const useConfiguracoes = () => {
  const { user } = useAuth();
  const cacheKey = user ? `config:${user.id}` : null;

  const [config, setConfig] = useState<ConfiguracaoUsuario | null>(() =>
    cacheKey ? getCachedData<ConfiguracaoUsuario>(cacheKey) ?? null : null
  );
  const [loading, setLoading] = useState<boolean>(() =>
    cacheKey ? getCachedData<ConfiguracaoUsuario>(cacheKey) === undefined : false
  );
  const [error, setError] = useState<string | null>(null);

  const fetchConfig = useCallback(
    async (force = false) => {
      if (!user || !cacheKey) return;
      try {
        if (getCachedData<ConfiguracaoUsuario>(cacheKey) === undefined) {
          setLoading(true);
        }
        setError(null);

        const data = await dedupFetch<ConfiguracaoUsuario>(
          cacheKey,
          async () => {
            const { data: row, error: err } = await supabase
              .from("configuracoes_usuario")
              .select("*")
              .eq("usuario_id", user.id)
              .single();

            if (err) {
              if (err.code === "PGRST116") {
                const { data: newConfig, error: createErr } = await supabase
                  .from("configuracoes_usuario")
                  .insert({
                    usuario_id: user.id,
                    limiar_hiperfoco_percentual: 150,
                    horario_fim_dia: "18:00",
                    estimativa_ia_ativa: false,
                    campo_energia_estimada_visivel: false,
                    campo_contexto_visivel: false,
                    campo_prioridade_numerica_visivel: false,
                    modulo_diario_visual_ativo: false,
                    modulo_rastreador_habitos_ativo: false,
                    tema: "claro",
                    lembretes_transicao_ativo: false,
                    poucas_cores_pouco_texto_ativo: false,
                    reduzir_animacoes_ativo: false,
                    som_recompensa_ativo: true,
                    inicio_automatico_pausa_ativo: true,
                  })
                  .select()
                  .single();
                if (createErr) throw createErr;
                localStorage.setItem(`broto_pomodoro_auto_v1_${user.id}`, "done");
                return newConfig as ConfiguracaoUsuario;
              }
              throw err;
            }

            let resolved = row as ConfiguracaoUsuario;

            // Migração única (Feature 10): garante som ao finalizar Pomodoro e pausa automática ativados por padrão
            const migrationKey = `broto_pomodoro_auto_v1_${user.id}`;
            if (!localStorage.getItem(migrationKey)) {
              localStorage.setItem(migrationKey, "done");
              if (!resolved.som_recompensa_ativo || !resolved.inicio_automatico_pausa_ativo) {
                const { data: migrated, error: migErr } = await supabase
                  .from("configuracoes_usuario")
                  .update({
                    som_recompensa_ativo: true,
                    inicio_automatico_pausa_ativo: true,
                    atualizado_em: new Date().toISOString(),
                  })
                  .eq("usuario_id", user.id)
                  .select()
                  .single();
                if (!migErr && migrated) {
                  resolved = migrated as ConfiguracaoUsuario;
                }
              }
            }

            return resolved;
          },
          { force, staleTimeMs: 30_000 }
        );

        setConfig(data);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Erro ao carregar configurações"
        );
      } finally {
        setLoading(false);
      }
    },
    [user, cacheKey]
  );

  useEffect(() => {
    if (!user || !cacheKey) {
      setConfig(null);
      setLoading(false);
      return;
    }

    const cached = getCachedData<ConfiguracaoUsuario>(cacheKey);
    if (cached) {
      setConfig(cached);
      setLoading(false);
    }

    fetchConfig();

    const unsubCache = subscribeCacheKey(cacheKey, () => {
      const updated = getCachedData<ConfiguracaoUsuario>(cacheKey);
      if (updated) setConfig(updated);
    });

    const unsubRealtime = subscribeSharedRealtime("configuracoes_usuario", user.id, () => {
      void fetchConfig(true);
    });

    return () => {
      unsubCache();
      unsubRealtime();
    };
  }, [user, cacheKey, fetchConfig]);

  const updateConfig = async (
    updates: Partial<Omit<ConfiguracaoUsuario, "usuario_id" | "atualizado_em">>
  ) => {
    if (!user || !cacheKey) throw new Error("Usuário não autenticado");

    if (config) {
      setCachedData(cacheKey, { ...config, ...updates } as ConfiguracaoUsuario);
    }

    const { error: err } = await supabase
      .from("configuracoes_usuario")
      .update({
        ...updates,
        atualizado_em: new Date().toISOString(),
      })
      .eq("usuario_id", user.id);

    if (err) {
      await fetchConfig(true);
      throw err;
    }

    await fetchConfig(true);
  };

  return {
    config,
    loading,
    error,
    updateConfig,
    refetch: () => fetchConfig(true),
  };
};
