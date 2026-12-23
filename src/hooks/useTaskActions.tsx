import { useState } from "react";
import { TaskFocus } from "../components/TaskFocus";
import { usePomodoro } from "./usePomodoro";
import type { useTasks } from "./useTasks";
import type { Task } from "../types/database";

type UpdateTask = ReturnType<typeof useTasks>["updateTask"];

/** Modo Foco, Pomodoro e estimativa para as listas de Início e Hoje. */
export const useTaskActions = (tasks: Task[], updateTask: UpdateTask) => {
  const pomodoro = usePomodoro();
  const [focusTask, setFocusTask] = useState<Task | null>(null);

  return {
    taskActions: {
      onFocus: setFocusTask,
      onStartPomodoro: (taskId: string) => {
        const task = tasks.find((item) => item.id === taskId);
        if (task) pomodoro.start(task);
      },
      onPomodoroUpdate: async (taskId: string, pomodoros: number | null) => {
        try {
          await updateTask(taskId, { pomodoros_estimados: pomodoros });
        } catch (err) {
          console.error("Erro ao atualizar pomodoros:", err);
        }
      },
    },
    focusMode: focusTask && (
      <TaskFocus task={focusTask} updateTask={updateTask} onClose={() => setFocusTask(null)} />
    ),
  };
};
