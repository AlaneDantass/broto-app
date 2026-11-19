import { useEffect, useState, useRef, useCallback } from "react";
import { useConfiguracoes } from "./useConfiguracoes";
import { useSensorial } from "../contexts/SensorialContext";
import { playRewardSound, unlockAudioContext } from "../utils/rewardSound";

interface PomodoroState {
  isActive: boolean;
  isPaused: boolean;
  timeRemaining: number;
  totalTime: number;
  currentTaskId: string | null;
  sessionCount: number; // quantos pomodoros consecutivos
  isBreakTime: boolean;
}

export const usePomodoroTimer = () => {
  const { config } = useConfiguracoes();
  const { somRecompensaAtivo } = useSensorial();
  const [state, setState] = useState<PomodoroState>({
    isActive: false,
    isPaused: false,
    timeRemaining: 0,
    totalTime: 0,
    currentTaskId: null,
    sessionCount: 0,
    isBreakTime: false,
  });

  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const callbackRef = useRef<{
    onComplete?: () => void;
    onBreakComplete?: () => void;
  }>({});

  const startPomodoro = useCallback(
    (taskId: string, onComplete?: () => void) => {
      void unlockAudioContext();
      const totalSeconds = (config?.duracao_pomodoro_minutos || 25) * 60;
      setState(prev => ({
        ...prev,
        isActive: true,
        isPaused: false,
        timeRemaining: totalSeconds,
        totalTime: totalSeconds,
        currentTaskId: taskId,
        isBreakTime: false,
      }));
      callbackRef.current.onComplete = onComplete;
    },
    [config]
  );

  const startBreak = useCallback(
    (isLong: boolean, onComplete?: () => void) => {
      void unlockAudioContext();
      const breakDuration = isLong
        ? config?.duracao_pausa_longa_minutos || 15
        : config?.duracao_pausa_curta_minutos || 5;
      const totalSeconds = breakDuration * 60;

      setState(prev => ({
        ...prev,
        isActive: true,
        isPaused: false,
        timeRemaining: totalSeconds,
        totalTime: totalSeconds,
        isBreakTime: true,
      }));
      callbackRef.current.onBreakComplete = onComplete;
    },
    [config]
  );

  const pause = useCallback(() => {
    setState(prev => ({ ...prev, isPaused: true }));
  }, []);

  const resume = useCallback(() => {
    void unlockAudioContext();
    setState(prev => ({ ...prev, isPaused: false }));
  }, []);

  const stop = useCallback(() => {
    setState(prev => ({
      ...prev,
      isActive: false,
      isPaused: false,
      timeRemaining: 0,
      currentTaskId: null,
    }));
  }, []);

  // Timer effect
  useEffect(() => {
    if (!state.isActive || state.isPaused) return;

    intervalRef.current = setInterval(() => {
      setState(prev => {
        const newTimeRemaining = prev.timeRemaining - 1;

        if (newTimeRemaining <= 0) {
          // Timer finished
          if (!prev.isBreakTime) {
            // Pomodoro finished
            if (somRecompensaAtivo) playRewardSound();
            callbackRef.current.onComplete?.();
            
            // Transição para pausa
            const newSessionCount = prev.sessionCount + 1;
            const isLongBreak = newSessionCount >= (config?.pomodoros_ate_pausa_longa || 4);
            const breakDuration = isLongBreak
              ? config?.duracao_pausa_longa_minutos || 15
              : config?.duracao_pausa_curta_minutos || 5;
            const breakSeconds = breakDuration * 60;
            const autoStartBreak = config?.inicio_automatico_pausa_ativo ?? true;
            
            return {
              ...prev,
              isActive: true,
              isPaused: !autoStartBreak,
              isBreakTime: true,
              timeRemaining: breakSeconds,
              totalTime: breakSeconds,
              sessionCount: isLongBreak ? 0 : newSessionCount,
            };
          } else {
            // Break finished
            callbackRef.current.onBreakComplete?.();
            return {
              ...prev,
              isActive: false,
              isPaused: false,
              timeRemaining: 0,
              isBreakTime: false,
            };
          }
        }

        return { ...prev, timeRemaining: newTimeRemaining };
      });
    }, 1000);

    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [state.isActive, state.isPaused, config, somRecompensaAtivo]);

  // Sync active Pomodoro state to sessionStorage for exit/logout checkpoints
  useEffect(() => {
    try {
      if (state.isActive) {
        sessionStorage.setItem(
          "broto_active_pomodoro",
          JSON.stringify({
            isActive: state.isActive,
            isPaused: state.isPaused,
            isBreakTime: state.isBreakTime,
            timeRemaining: state.timeRemaining,
          })
        );
      } else {
        sessionStorage.removeItem("broto_active_pomodoro");
      }
    } catch {
      // Ignore storage errors
    }
  }, [state.isActive, state.isPaused, state.isBreakTime, state.timeRemaining]);

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  };

  return {
    state,
    startPomodoro,
    startBreak,
    pause,
    resume,
    stop,
    formatTime,
    shouldShowLongBreak: state.sessionCount >= (config?.pomodoros_ate_pausa_longa || 4),
  };
};
