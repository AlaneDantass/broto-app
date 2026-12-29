import { useCallback, useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { useAuth } from "../contexts/AuthContext";
import { subscribeSharedRealtime } from "../utils/hookCache";
import type { Relato } from "../utils/guiaProjeto";

const INTERVALO = 10_000;

/** Avisos da IA conectada. Com `acompanhar`, confere também de tempos em tempos, caso o tempo real caia. */
export const useRelatos = (projetoId: string, acompanhar: boolean) => {
  const { user } = useAuth();
  const usuarioId = user?.id;
  const [relatos, setRelatos] = useState<Relato[]>([]);

  const buscar = useCallback(async () => {
    if (!usuarioId) return;
    const { data, error } = await supabase
      .from("projeto_relatos")
      .select("id, etapa_id, tarefa_id, situacao, resumo, teste, link, agente, criado_em")
      .eq("projeto_id", projetoId)
      .eq("usuario_id", usuarioId)
      .order("criado_em", { ascending: false });
    // Falha de rede: fica o que já estava na tela, e a próxima conferida tenta de novo.
    if (error) console.error("Erro ao ler os avisos da IA:", error.message);
    else setRelatos((atuais) => (data.length === atuais.length ? atuais : (data as Relato[])));
  }, [projetoId, usuarioId]);

  useEffect(() => {
    if (!usuarioId) return;
    const conferir = () => {
      if (document.visibilityState === "visible") void buscar();
    };
    conferir();
    const sair = subscribeSharedRealtime("projeto_relatos", usuarioId, conferir);
    document.addEventListener("visibilitychange", conferir);
    const relogio = acompanhar ? setInterval(conferir, INTERVALO) : undefined;
    return () => {
      sair();
      document.removeEventListener("visibilitychange", conferir);
      clearInterval(relogio);
    };
  }, [usuarioId, acompanhar, buscar]);

  return relatos;
};
