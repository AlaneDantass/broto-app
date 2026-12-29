import { useCallback, useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import type { EstadoProjeto, IdeiaFutura, Projeto } from "../types/database";
import { useAuth } from "../contexts/AuthContext";
import {
  dedupFetch,
  getCachedData,
  invalidateCachePrefix,
  subscribeCacheKey,
  subscribeSharedRealtime,
} from "../utils/hookCache";
import { motivoBloqueio } from "../utils/filaProjetos";

/** Postgres 23505: outra aba ou aparelho ocupou a vaga primeiro. */
const traduzirErro = (err: { code?: string; message: string }) =>
  err.code === "23505"
    ? new Error("Essa vaga já foi ocupada. Atualize a página para ver como está agora.")
    : new Error(err.message);

export const useProjetos = () => {
  const { user } = useAuth();
  const usuarioId = user?.id;
  const cacheKey = usuarioId ? `projetos:${usuarioId}` : null;

  const [projetos, setProjetos] = useState<Projeto[]>(() =>
    cacheKey ? getCachedData<Projeto[]>(cacheKey) ?? [] : []
  );
  const [loading, setLoading] = useState<boolean>(() =>
    cacheKey ? getCachedData<Projeto[]>(cacheKey) === undefined : false
  );
  const [error, setError] = useState<unknown>(null);

  const buscar = useCallback(
    async (force = false) => {
      if (!usuarioId || !cacheKey) return;
      try {
        setError(null);
        const data = await dedupFetch<Projeto[]>(
          cacheKey,
          async () => {
            const { data: rows, error: err } = await supabase
              .from("projetos")
              .select("*")
              .eq("usuario_id", usuarioId)
              .order("entrou_na_fila_em", { ascending: true });
            if (err) throw err;
            return (rows || []) as Projeto[];
          },
          { force }
        );
        setProjetos(data);
      } catch (err) {
        setError(err);
      } finally {
        setLoading(false);
      }
    },
    [usuarioId, cacheKey]
  );

  useEffect(() => {
    if (!usuarioId || !cacheKey) return;
    void buscar();
    const sairDoCache = subscribeCacheKey(cacheKey, () => {
      const atual = getCachedData<Projeto[]>(cacheKey);
      if (atual !== undefined) setProjetos(atual);
    });
    const sairDoRealtime = subscribeSharedRealtime("projetos", usuarioId, () => {
      void buscar(true);
    });
    return () => {
      sairDoCache();
      sairDoRealtime();
    };
  }, [usuarioId, cacheKey, buscar]);

  const recarregar = async () => {
    invalidateCachePrefix(`projetos:${usuarioId}`);
    await buscar(true);
  };

  const adicionarNaFila = async (ideia: IdeiaFutura, fixa: boolean) => {
    if (!usuarioId) throw new Error("Usuário não autenticado");
    const { error: err } = await supabase.from("projetos").insert({
      usuario_id: usuarioId,
      ideia_id: ideia.id,
      titulo: ideia.titulo.slice(0, 300),
      descricao: ideia.descricao || "",
      fixa,
    });
    if (err) {
      throw err.code === "23505" ? new Error("Esta ideia já está em Projetos.") : new Error(err.message);
    }
    await recarregar();
  };

  const mudarEstado = async (projeto: Projeto, destino: EstadoProjeto) => {
    if (!usuarioId) throw new Error("Usuário não autenticado");
    const motivo = motivoBloqueio(projetos, projeto, destino);
    if (motivo) throw new Error(motivo);
    const { data, error: err } = await supabase
      .from("projetos")
      .update({ estado: destino, atualizado_em: new Date().toISOString() })
      .eq("id", projeto.id)
      .eq("usuario_id", usuarioId)
      .eq("estado", projeto.estado)
      .select("id");
    if (err) throw traduzirErro(err);
    await recarregar();
    if (!data?.length) throw new Error("Este projeto mudou em outra aba. A tela foi atualizada.");
  };

  const salvarRespostas = async (id: string, respostas: Projeto["respostas"]) => {
    if (!usuarioId) throw new Error("Usuário não autenticado");
    const { error: err } = await supabase
      .from("projetos")
      .update({ respostas, atualizado_em: new Date().toISOString() })
      .eq("id", id)
      .eq("usuario_id", usuarioId);
    if (err) throw traduzirErro(err);
    await recarregar();
  };

  const salvarDescoberta = async (id: string, descoberta: Projeto["descoberta"]) => {
    if (!usuarioId) throw new Error("Usuário não autenticado");
    const { error: err } = await supabase
      .from("projetos")
      .update({ descoberta, atualizado_em: new Date().toISOString() })
      .eq("id", id)
      .eq("usuario_id", usuarioId);
    if (err) throw traduzirErro(err);
    await recarregar();
  };

  /** Tira da fila. A ideia continua em Ideias. */
  const removerDaFila = async (id: string) => {
    if (!usuarioId) throw new Error("Usuário não autenticado");
    const { error: err } = await supabase
      .from("projetos")
      .delete()
      .eq("id", id)
      .eq("usuario_id", usuarioId)
      .eq("estado", "fila");
    if (err) throw traduzirErro(err);
    await recarregar();
  };

  return {
    projetos,
    loading,
    error,
    adicionarNaFila,
    mudarEstado,
    salvarRespostas,
    salvarDescoberta,
    removerDaFila,
    refetch: () => buscar(true),
  };
};
