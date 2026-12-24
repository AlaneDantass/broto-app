// Avisos entre telas: o Pomodoro global grava tarefas fora do useTasks de cada página.
const CHANGED = "broto:tasks-changed";

export const emitTasksChanged = () => window.dispatchEvent(new Event(CHANGED));

export const onTasksChanged = (listener: () => void) => {
  window.addEventListener(CHANGED, listener);
  return () => window.removeEventListener(CHANGED, listener);
};

const DELETED = "broto:task-deleted";

export const emitTaskDeleted = (taskId: string) =>
  window.dispatchEvent(new CustomEvent(DELETED, { detail: taskId }));

export const onTaskDeleted = (listener: (taskId: string) => void) => {
  const handle = (event: Event) => listener((event as CustomEvent<string>).detail);
  window.addEventListener(DELETED, handle);
  return () => window.removeEventListener(DELETED, handle);
};

const COMPLETED = "broto:task-completed";

export const emitTaskCompleted = (taskId: string) =>
  window.dispatchEvent(new CustomEvent(COMPLETED, { detail: taskId }));

export const onTaskCompleted = (listener: (taskId: string) => void) => {
  const handle = (event: Event) => listener((event as CustomEvent<string>).detail);
  window.addEventListener(COMPLETED, handle);
  return () => window.removeEventListener(COMPLETED, handle);
};
