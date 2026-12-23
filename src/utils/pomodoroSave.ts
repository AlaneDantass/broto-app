import { supabase } from "../lib/supabase";

/**
 * Grava a contagem sem nunca diminuir (aba duplicada antiga, edição em outro lugar).
 * Devolve o valor que ficou no banco, ou null se a tarefa não existe mais.
 */
export async function savePomodoroCount(
  userId: string,
  taskId: string,
  count: number
): Promise<number | null> {
  const { data: rows, error: readError } = await supabase
    .from("tasks")
    .select("pomodoros_concluidos")
    .eq("id", taskId)
    .eq("usuario_id", userId)
    .limit(1);
  if (readError) throw readError;
  if (!rows?.length) return null;

  const current = rows[0].pomodoros_concluidos as number | null;
  if (current !== null && current >= count) return current;

  const update = supabase
    .from("tasks")
    .update({ pomodoros_concluidos: count })
    .eq("id", taskId)
    .eq("usuario_id", userId);
  // A condição vai junto na escrita: outra aba pode ter gravado depois da leitura.
  const { data: updated, error } = await (current === null
    ? update.is("pomodoros_concluidos", null)
    : update.lt("pomodoros_concluidos", count)
  ).select("id");
  if (error) throw error;
  if (!updated?.length) throw new Error("A tarefa mudou durante a gravação do Pomodoro");
  return count;
}
