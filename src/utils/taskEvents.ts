// Avisos entre telas: o Pomodoro global grava tarefas fora do useTasks de cada página.
const CHANGED = "broto:tasks-changed";

export const emitTasksChanged = () => window.dispatchEvent(new Event(CHANGED));

export const onTasksChanged = (listener: () => void) => {
  window.addEventListener(CHANGED, listener);
  return () => window.removeEventListener(CHANGED, listener);
};
