// Regras puras do Pomodoro. O tempo vem de um horário de término (endsAt),
// então trocar de tela, recarregar ou suspender a aba não altera a contagem.

export interface PomodoroSession {
  taskId: string;
  blocoId: string | null;
  taskTitle: string;
  completedCount: number; // pomodoros_concluidos da tarefa
  isBreakTime: boolean;
  isPaused: boolean;
  isMinimized: boolean;
  endsAt: number | null; // null quando pausado
  remaining: number; // segundos no último início/pausa
  totalTime: number;
}

/** Gravação da contagem ainda não confirmada. Valor absoluto: repetir não duplica. */
export interface PendingCount {
  taskId: string;
  blocoId: string | null;
  taskTitle: string;
  count: number;
}

export interface PomodoroStore {
  userId: string | null;
  cycleCount: number;
  session: PomodoroSession | null;
  pending: PendingCount[]; // uma entrada por tarefa
}

export interface PomodoroDurations {
  shortBreakMin: number;
  longBreakMin: number;
  cyclesUntilLong: number;
  autoStartBreak: boolean;
}

export const emptyStore = (userId: string | null): PomodoroStore => ({
  userId,
  cycleCount: 0,
  session: null,
  pending: [],
});

const queuePending = (pending: PendingCount[], item: PendingCount): PendingCount[] => {
  const previous = pending.find((entry) => entry.taskId === item.taskId);
  return [
    ...pending.filter((entry) => entry.taskId !== item.taskId),
    { ...item, count: Math.max(item.count, previous?.count ?? 0) },
  ];
};

/** Tarefa apagada: encerra o cronômetro dela e não tenta mais gravar. */
export const dropTask = (store: PomodoroStore, taskId: string): PomodoroStore => ({
  ...store,
  pending: store.pending.filter((entry) => entry.taskId !== taskId),
  session: store.session?.taskId === taskId ? null : store.session,
});

/** O banco já tem `saved`: tira a pendência coberta e alinha a sessão da mesma tarefa. */
export const confirmPending = (
  store: PomodoroStore,
  taskId: string,
  saved: number
): PomodoroStore => ({
  ...store,
  pending: store.pending.filter((entry) => entry.taskId !== taskId || entry.count > saved),
  session:
    store.session?.taskId === taskId && store.session.completedCount < saved
      ? { ...store.session, completedCount: saved }
      : store.session,
});

export const getRemaining = (session: PomodoroSession, now: number) =>
  session.endsAt === null
    ? session.remaining
    : Math.max(0, Math.min(session.remaining, Math.ceil((session.endsAt - now) / 1000)));

/** Avança a fase cujo tempo acabou. Fora disso devolve o mesmo objeto. */
export function finishPhase(
  store: PomodoroStore,
  durations: PomodoroDurations,
  now: number
): PomodoroStore {
  const session = store.session;
  if (!session || session.endsAt === null || session.endsAt > now) return store;

  if (session.isBreakTime) return { ...store, session: null };

  const cycles = store.cycleCount + 1;
  const isLong = cycles >= durations.cyclesUntilLong;
  const seconds = (isLong ? durations.longBreakMin : durations.shortBreakMin) * 60;
  const completedCount = session.completedCount + 1;
  const autoStart = durations.autoStartBreak;
  // A pausa conta a partir do fim real do foco, mesmo se o app estava fechado.
  const breakEndsAt = session.endsAt + seconds * 1000;

  return {
    ...store,
    cycleCount: isLong ? 0 : cycles,
    pending: queuePending(store.pending, {
      taskId: session.taskId,
      blocoId: session.blocoId,
      taskTitle: session.taskTitle,
      count: completedCount,
    }),
    session:
      autoStart && breakEndsAt <= now
        ? null
        : {
            ...session,
            completedCount,
            isBreakTime: true,
            isPaused: !autoStart,
            endsAt: autoStart ? breakEndsAt : null,
            remaining: seconds,
            totalTime: seconds,
          },
  };
}
