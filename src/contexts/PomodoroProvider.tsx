import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { PomodoroContext } from "./pomodoroContext";
import { useAuth } from "./AuthContext";
import { useSensorial } from "./SensorialContext";
import { useLanguage } from "./LanguageContext";
import { useConfiguracoes } from "../hooks/useConfiguracoes";
import { useTasks } from "../hooks/useTasks";
import { PomodoroSessionScreen } from "../components/PomodoroSessionScreen";
import { PomodoroWidget } from "../components/PomodoroWidget";
import { playRewardSound, unlockAudioContext } from "../utils/rewardSound";
import { savePomodoroCount } from "../utils/pomodoroSave";
import { emitTasksChanged, onTaskCompleted, onTaskDeleted } from "../utils/taskEvents";
import { invalidateCachePrefix } from "../utils/hookCache";
import {
  confirmPending,
  dropTask,
  emptyStore,
  finishPhase,
  getRemaining,
  type PomodoroStore,
} from "../utils/pomodoroSession";
import type { Task } from "../types/database";

// sessionStorage: sobrevive a recarregar e é por aba, sem contagem dupla entre abas.
const STORE_KEY = "broto_pomodoro_session";
// Resumo lido pelo aviso de saída (LogoutConfirmModal).
const SNAPSHOT_KEY = "broto_active_pomodoro";
const PUBLIC_ROUTES = ["/login", "/privacidade", "/termos"];

const readStore = (): PomodoroStore => {
  try {
    const raw = sessionStorage.getItem(STORE_KEY);
    if (raw) {
      const stored = JSON.parse(raw) as PomodoroStore;
      return { ...stored, pending: Array.isArray(stored.pending) ? stored.pending : [] };
    }
  } catch (err) {
    console.error("Erro ao restaurar o Pomodoro:", err);
  }
  return emptyStore(null);
};

const writeStore = (store: PomodoroStore) => {
  try {
    if (store.session || store.pending.length || store.cycleCount) sessionStorage.setItem(STORE_KEY, JSON.stringify(store));
    else sessionStorage.removeItem(STORE_KEY);
  } catch (err) {
    console.error("Erro ao guardar o Pomodoro:", err);
  }
};

export const PomodoroProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, loading: authLoading, termsAccepted } = useAuth();
  const { config, loading: configLoading } = useConfiguracoes();
  const { somRecompensaAtivo } = useSensorial();
  const { pathname } = useLocation();
  const { language } = useLanguage();

  const [store, setStore] = useState<PomodoroStore>(readStore);
  const [now, setNow] = useState(() => Date.now());
  const storeRef = useRef(store);
  const previousUserRef = useRef<string | null>(null);
  const savingRef = useRef(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [completeRetry, setCompleteRetry] = useState<{ run: () => void } | null>(null);
  const [deletedNotice, setDeletedNotice] = useState<{ title: string; stopped: boolean } | null>(null);

  // Grava antes de renderizar: um reload não repete uma fase já encerrada.
  const commit = useCallback((next: PomodoroStore) => {
    storeRef.current = next;
    writeStore(next);
    setNow(Date.now());
    setStore(next);
  }, []);

  // Sair da conta ou trocar de usuário descarta o cronômetro.
  useEffect(() => {
    if (authLoading) return;
    const userId = user?.id ?? null;
    const loggedOut = !userId && previousUserRef.current !== null;
    const otherUser = !!userId && storeRef.current.userId !== userId;
    previousUserRef.current = userId;
    if (loggedOut || otherUser) {
      commit(emptyStore(userId));
      setSaveFailed(false);
      setCompleteRetry(null);
      setDeletedNotice(null);
    }
  }, [authLoading, user, commit]);

  const isOwner = !!user && store.userId === user.id;
  const session = isOwner ? store.session : null;
  const pending = isOwner ? store.pending : [];
  const pendingKey = pending.map((item) => `${item.taskId}:${item.count}`).join();
  const timeRemaining = session ? getRemaining(session, now) : 0;
  const isRunning = !!session && session.endsAt !== null;

  useEffect(() => {
    if (!isRunning) return;
    const tick = () => setNow(Date.now());
    const interval = setInterval(tick, 250);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [isRunning]);

  const durations = useMemo(
    () => ({
      shortBreakMin: config?.duracao_pausa_curta_minutos || 5,
      longBreakMin: config?.duracao_pausa_longa_minutos || 15,
      cyclesUntilLong: config?.pomodoros_ate_pausa_longa || 4,
      autoStartBreak: !!config?.inicio_automatico_pausa_ativo,
    }),
    [config]
  );

  useEffect(() => {
    if (!isRunning || timeRemaining > 0 || configLoading) return;
    const current = storeRef.current;
    const next = finishPhase(current, durations, Date.now());
    if (next === current) return;
    if (current.session && !current.session.isBreakTime && somRecompensaAtivo) playRewardSound();
    commit(next);
  }, [isRunning, timeRemaining, configLoading, durations, somRecompensaAtivo, commit]);

  const discardDeletedTask = useCallback(
    (taskId: string) => {
      const current = storeRef.current;
      const stopped = current.session?.taskId === taskId;
      const title = stopped
        ? current.session?.taskTitle
        : current.pending.find((entry) => entry.taskId === taskId)?.taskTitle;
      if (title === undefined) return;
      commit(dropTask(current, taskId));
      setCompleteRetry(null);
      setDeletedNotice({ title, stopped });
    },
    [commit]
  );

  useEffect(() => onTaskDeleted(discardDeletedTask), [discardDeletedTask]);

  // Tarefa concluída: o ciclo incompleto não conta; o que já terminou segue para gravação.
  useEffect(
    () =>
      onTaskCompleted((taskId) => {
        const current = storeRef.current;
        if (current.session?.taskId !== taskId) return;
        commit({ ...finishPhase(current, durations, Date.now()), session: null });
        setCompleteRetry(null);
      }),
    [durations, commit]
  );

  // Uma gravação por vez, uma entrada por tarefa. Só o que falhou continua pendente.
  const flushPending = useCallback(async () => {
    if (savingRef.current) return;
    savingRef.current = true;
    const failed = new Set<string>();
    const userId = storeRef.current.userId;
    try {
      while (userId && storeRef.current.userId === userId) {
        const item = storeRef.current.pending.find(
          (entry) => !failed.has(`${entry.taskId}:${entry.count}`)
        );
        if (!item) break;
        try {
          const saved = await savePomodoroCount(userId, item.taskId, item.count);
          if (storeRef.current.userId !== userId) break;
          // Apagada em outra aba, outro aparelho ou junto com o bloco.
          if (saved === null) discardDeletedTask(item.taskId);
          else commit(confirmPending(storeRef.current, item.taskId, saved));
          invalidateCachePrefix(`tasks:${userId}:`);
          emitTasksChanged();
        } catch (err) {
          console.error("Erro ao salvar pomodoro:", err);
          failed.add(`${item.taskId}:${item.count}`);
        }
      }
      setSaveFailed(failed.size > 0);
    } finally {
      savingRef.current = false;
    }
  }, [commit, discardDeletedTask]);

  useEffect(() => {
    if (pendingKey) void flushPending();
  }, [pendingKey, flushPending]);

  useEffect(() => {
    try {
      if (session) {
        sessionStorage.setItem(
          SNAPSHOT_KEY,
          JSON.stringify({
            isActive: true,
            isPaused: session.isPaused,
            isBreakTime: session.isBreakTime,
            timeRemaining,
          })
        );
      } else if (!authLoading) {
        sessionStorage.removeItem(SNAPSHOT_KEY);
      }
    } catch (err) {
      console.error("Erro ao guardar o resumo do Pomodoro:", err);
    }
  }, [session, timeRemaining, authLoading]);

  const start = useCallback(
    (task: Task) => {
      if (!user) return;
      void unlockAudioContext();
      const seconds = (config?.duracao_pomodoro_minutos || 25) * 60;
      const current = storeRef.current.userId === user.id ? storeRef.current : emptyStore(user.id);
      const unsaved = current.pending.find((item) => item.taskId === task.id)?.count ?? 0;
      commit({
        ...current,
        session: {
          taskId: task.id,
          blocoId: task.bloco_id ?? null,
          taskTitle: task.titulo,
          completedCount: Math.max(task.pomodoros_concluidos || 0, unsaved),
          isBreakTime: false,
          isPaused: false,
          isMinimized: false,
          endsAt: Date.now() + seconds * 1000,
          remaining: seconds,
          totalTime: seconds,
        },
      });
    },
    [user, config, commit]
  );

  const showUi = isOwner && termsAccepted && !PUBLIC_ROUTES.includes(pathname);
  const isWidgetVisible = showUi && !!session?.isMinimized;
  const controls = useMemo(() => ({ start, isWidgetVisible }), [start, isWidgetVisible]);

  return (
    <PomodoroContext.Provider value={controls}>
      {children}
      {showUi && session && (
        <PomodoroOverlay
          key={session.blocoId ?? "all"}
          store={store}
          timeRemaining={timeRemaining}
          storeRef={storeRef}
          commit={commit}
          onCompleteError={setCompleteRetry}
        />
      )}
      {/* Na tela cheia, os avisos ficam abaixo dos botões do topo e acima do tempo. */}
      {showUi && (
        <div
          className={`fixed left-3 right-3 sm:left-1/2 sm:right-auto sm:-translate-x-1/2 z-[10000] flex flex-col gap-2 ${
            session && !session.isMinimized ? "top-20 max-h-[calc(50vh-9rem)] overflow-y-auto" : "top-3"
          }`}
        >
          {saveFailed && pending.length > 0 && (
            <PomodoroAlert
              onAction={() => {
                setSaveFailed(false);
                void flushPending();
              }}
              message={
                language === "en"
                  ? "Couldn't save the Pomodoro to your task."
                  : "Não foi possível salvar o Pomodoro na tarefa."
              }
              action={language === "en" ? "Try again" : "Tentar de novo"}
            />
          )}
          {completeRetry && session && (
            <PomodoroAlert
              onAction={() => {
                setCompleteRetry(null);
                completeRetry.run();
              }}
              message={language === "en" ? "Couldn't complete the task." : "Não foi possível concluir a tarefa."}
              action={language === "en" ? "Try again" : "Tentar de novo"}
            />
          )}
          {deletedNotice && (
            <PomodoroAlert
              onAction={() => setDeletedNotice(null)}
              message={
                language === "en"
                  ? `The task "${deletedNotice.title}" was deleted. ${deletedNotice.stopped ? "The Pomodoro was stopped." : "Its Pomodoro was not saved."}`
                  : `A tarefa "${deletedNotice.title}" foi apagada. ${deletedNotice.stopped ? "O Pomodoro foi encerrado." : "O Pomodoro dela não foi salvo."}`
              }
              action={language === "en" ? "Got it" : "Entendi"}
            />
          )}
        </div>
      )}
    </PomodoroContext.Provider>
  );
};

interface OverlayProps {
  store: PomodoroStore;
  timeRemaining: number;
  storeRef: React.RefObject<PomodoroStore>;
  commit: (next: PomodoroStore) => void;
  onCompleteError: (retry: { run: () => void } | null) => void;
}

const PomodoroAlert: React.FC<{ message: string; action: string; onAction: () => void }> = ({
  message,
  action,
  onAction,
}) => (
  <div
    role="alert"
    className="flex items-center gap-3 rounded-xl border border-error bg-error-container px-4 py-3 text-body-sm text-on-error-container shadow-lg"
  >
    <span className="flex-1">{message}</span>
    <button type="button" className="min-h-[36px] px-3 rounded-lg font-semibold underline" onClick={onAction}>
      {action}
    </button>
  </div>
);

// Montado só com Pomodoro ativo, para não buscar tarefas à toa.
const PomodoroOverlay: React.FC<OverlayProps> = ({
  store,
  timeRemaining,
  storeRef,
  commit,
  onCompleteError,
}) => {
  const { session } = store;
  const { tasks, updateTask } = useTasks(session?.blocoId ?? undefined);

  const patch = (changes: Partial<NonNullable<PomodoroStore["session"]>>) => {
    const current = storeRef.current;
    if (current.session) commit({ ...current, session: { ...current.session, ...changes } });
  };
  const stop = () => commit({ ...storeRef.current, session: null });

  const isMinimized = session?.isMinimized ?? false;
  const isFullScreen = !!session && !isMinimized;

  useEffect(() => {
    if (!isFullScreen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [isFullScreen]);

  const currentTask = tasks.find((task) => task.id === session?.taskId);
  const pause = () => {
    const current = storeRef.current.session;
    if (current) patch({ isPaused: true, endsAt: null, remaining: getRemaining(current, Date.now()) });
  };
  const resume = () => {
    const current = storeRef.current.session;
    if (!current) return;
    void unlockAudioContext();
    patch({ isPaused: false, endsAt: Date.now() + current.remaining * 1000 });
  };

  const completeTask = async () => {
    if (!session) return;
    try {
      await updateTask(session.taskId, {
        status: "concluida",
        concluido_em: new Date().toISOString(),
      });
      // O cronômetro só recarrega o próprio bloco: avisa as listas de Início e Hoje.
      emitTasksChanged();
      onCompleteError(null);
    } catch (err) {
      console.error("Erro ao concluir tarefa:", err);
      onCompleteError({ run: () => void completeTask() });
    }
  };

  return (
    <>
      {session && !isMinimized && (
        <PomodoroSessionScreen
          onCompleteTask={completeTask}
          onMinimize={() => patch({ isMinimized: true })}
          isActive
          isPaused={session.isPaused}
          timeRemaining={timeRemaining}
          totalTime={session.totalTime}
          isBreakTime={session.isBreakTime}
          taskTitle={currentTask?.titulo ?? session.taskTitle}
          taskId={session.taskId}
          currentTask={currentTask}
          blocTasks={tasks.filter(
            (task) => task.bloco_id === session.blocoId && task.status !== "concluida"
          )}
          onPause={pause}
          onResume={resume}
          onClose={stop}
          totalFocusToday={0} // TODO: Calculate from tasks
        />
      )}

      {session && isMinimized && (
        <PomodoroWidget
          isActive
          isPaused={session.isPaused}
          timeRemaining={timeRemaining}
          totalTime={session.totalTime}
          isBreakTime={session.isBreakTime}
          onPause={pause}
          onResume={resume}
          onStop={stop}
          onMaximize={() => patch({ isMinimized: false })}
          taskTitle={session.taskTitle}
        />
      )}
    </>
  );
};
