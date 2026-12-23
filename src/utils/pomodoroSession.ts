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
  count: number;
}

export interface PomodoroStore {
  userId: string | null;
  cycleCount: number;
  session: PomodoroSession | null;
  pending: PendingCount | null;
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
  pending: null,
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
    pending: { taskId: session.taskId, blocoId: session.blocoId, count: completedCount },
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
