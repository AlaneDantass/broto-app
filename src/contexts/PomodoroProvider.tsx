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
import {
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
    if (raw) return JSON.parse(raw) as PomodoroStore;
  } catch (err) {
    console.error("Erro ao restaurar o Pomodoro:", err);
  }
  return emptyStore(null);
};

const writeStore = (store: PomodoroStore) => {
  try {
    if (store.session || store.pending || store.cycleCount) sessionStorage.setItem(STORE_KEY, JSON.stringify(store));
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

  const [store, setStore] = useState<PomodoroStore>(readStore);
  const [now, setNow] = useState(() => Date.now());
  const storeRef = useRef(store);
  const previousUserRef = useRef<string | null>(null);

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
    if (loggedOut || otherUser) commit(emptyStore(userId));
  }, [authLoading, user, commit]);

  const isOwner = !!user && store.userId === user.id;
  const session = isOwner ? store.session : null;
  const pending = isOwner ? store.pending : null;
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

  useEffect(() => {
    if (!isRunning || timeRemaining > 0 || configLoading) return;
    const current = storeRef.current;
    const next = finishPhase(
      current,
      {
        shortBreakMin: config?.duracao_pausa_curta_minutos || 5,
        longBreakMin: config?.duracao_pausa_longa_minutos || 15,
        cyclesUntilLong: config?.pomodoros_ate_pausa_longa || 4,
        autoStartBreak: !!config?.inicio_automatico_pausa_ativo,
      },
      Date.now()
    );
    if (next === current) return;
    if (current.session && !current.session.isBreakTime && somRecompensaAtivo) playRewardSound();
    commit(next);
  }, [isRunning, timeRemaining, configLoading, config, somRecompensaAtivo, commit]);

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
      const unsaved = current.pending?.taskId === task.id ? current.pending.count : 0;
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

  const controls = useMemo(() => ({ start }), [start]);
  const showUi = isOwner && termsAccepted && !PUBLIC_ROUTES.includes(pathname);

  return (
    <PomodoroContext.Provider value={controls}>
      {children}
      {showUi && (session || pending) && (
        <PomodoroOverlay
          key={session?.blocoId ?? pending?.blocoId ?? "all"}
          store={store}
          timeRemaining={timeRemaining}
          storeRef={storeRef}
          commit={commit}
        />
      )}
    </PomodoroContext.Provider>
  );
};

interface OverlayProps {
  store: PomodoroStore;
  timeRemaining: number;
  storeRef: React.RefObject<PomodoroStore>;
  commit: (next: PomodoroStore) => void;
}

// Montado só com Pomodoro ativo ou contagem pendente, para não buscar tarefas à toa.
const PomodoroOverlay: React.FC<OverlayProps> = ({ store, timeRemaining, storeRef, commit }) => {
  const { session, pending } = store;
  const { language } = useLanguage();
  const { tasks, updateTask } = useTasks(session?.blocoId ?? pending?.blocoId ?? undefined);
  const [saveError, setSaveError] = useState(false);
  const [retry, setRetry] = useState(0);
  const savingRef = useRef(false);

  const patch = (changes: Partial<NonNullable<PomodoroStore["session"]>>) => {
    const current = storeRef.current;
    if (current.session) commit({ ...current, session: { ...current.session, ...changes } });
  };
  const stop = () => commit({ ...storeRef.current, session: null });

  useEffect(() => {
    if (!pending || savingRef.current) return;
    savingRef.current = true;
    updateTask(pending.taskId, { pomodoros_concluidos: pending.count })
      .then(() => {
        setSaveError(false);
        const current = storeRef.current;
        if (current.pending === pending) commit({ ...current, pending: null });
      })
      .catch((err) => {
        console.error("Erro ao salvar pomodoro:", err);
        setSaveError(true);
      })
      .finally(() => {
        savingRef.current = false;
      });
    // updateTask muda a cada render; só uma nova contagem ou "tentar de novo" grava.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pending, retry]);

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
      setSaveError(false);
      stop();
    } catch (err) {
      console.error("Erro ao concluir tarefa:", err);
      setSaveError(true);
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

      {saveError && (
        <div
          role="alert"
          className="fixed top-3 left-3 right-3 sm:left-1/2 sm:right-auto sm:-translate-x-1/2 z-[10000] flex items-center gap-3 rounded-xl border border-error bg-error-container px-4 py-3 text-body-sm text-on-error-container shadow-lg"
        >
          <span className="flex-1">
            {language === "en"
              ? "Couldn't save the Pomodoro to your task."
              : "Não foi possível salvar o Pomodoro na tarefa."}
          </span>
          <button
            type="button"
            className="min-h-[36px] px-3 rounded-lg font-semibold underline"
            onClick={() => {
              setSaveError(false);
              if (pending) setRetry((value) => value + 1);
              else void completeTask();
            }}
          >
            {language === "en" ? "Try again" : "Tentar de novo"}
          </button>
        </div>
      )}
    </>
  );
};
