import type { Task } from "../types/database";

// Helper to organize tasks by priority
export const organizeByPriority = (taskList: Task[]) => {
  const urgent = taskList.filter((t) => t.prioridade === "urgente").sort((a, b) => (a.ordem || 0) - (b.ordem || 0));
  const blocking = taskList.filter((t) => t.prioridade === "bloqueadora").sort((a, b) => (a.ordem || 0) - (b.ordem || 0));
  const important = taskList.filter((t) => t.prioridade === "importante").sort((a, b) => (a.ordem || 0) - (b.ordem || 0));
  const noPriority = taskList.filter((t) => t.prioridade !== "urgente" && t.prioridade !== "bloqueadora" && t.prioridade !== "importante").sort((a, b) => (a.ordem || 0) - (b.ordem || 0));
  return { urgent, blocking, important, noPriority };
};
