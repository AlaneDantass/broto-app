import type { Task } from "../types/database";

/** Item registrado direto no quadro pelo "+". Só estes o quadro pode apagar. */
export const isQuickDone = (task: Task) => task.contexto === "feito_hoje";

/** Tarefas concluídas na data local de `now` (de qualquer origem). */
export const getDoneTodayTasks = (tasks: Task[], now = new Date()) =>
  tasks.filter(
    (task) =>
      task.status === "concluida" &&
      !!task.concluido_em &&
      new Date(task.concluido_em).toDateString() === now.toDateString()
  );
