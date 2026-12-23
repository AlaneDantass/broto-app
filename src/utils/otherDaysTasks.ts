import type { Task } from "../types/database";

/**
 * Tarefas avulsas não concluídas com data anterior a hoje.
 * `today` é a data local no formato yyyy-MM-dd (não usar toISOString, que é UTC).
 */
export const getOtherDaysTasks = (tasks: Task[], today: string) =>
  tasks.filter(
    (task) =>
      task.status !== "concluida" &&
      task.contexto !== "feito_hoje" &&
      (!task.bloco_id || task.contexto === "sem_bloco") &&
      /^\d{4}-\d{2}-\d{2}/.test(task.prazo_data ?? "") &&
      (task.prazo_data as string) < today
  );
