import React, { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { subscribeFetchActivity } from "../utils/hookCache";

/**
 * Barra fina no topo estilo YouTube (UX 7) que indica carregamento de rotas e dados
 * em segundo plano para melhorar a percepção de velocidade sem bloquear a tela.
 */
export const TopProgressBar: React.FC = () => {
  const location = useLocation();
  const [visible, setVisible] = useState(false);
  const [progress, setProgress] = useState(0);
  const [networkActive, setNetworkActive] = useState(false);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const startProgress = () => {
    if (hideTimerRef.current) {
      clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
    setVisible(true);
    setProgress((prev) => (prev > 15 && prev < 90 ? prev : 24));

    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = setInterval(() => {
      setProgress((prev) => {
        if (prev >= 90) return 90;
        const step = Math.max(2, (90 - prev) * 0.18);
        return Math.min(90, Math.round(prev + step));
      });
    }, 120);
  };

  const finishProgress = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setProgress(100);
    hideTimerRef.current = setTimeout(() => {
      setVisible(false);
      setProgress(0);
    }, 260);
  };

  useEffect(() => {
    const unsub = subscribeFetchActivity((count) => {
      setNetworkActive(count > 0);
    });
    return unsub;
  }, []);

  useEffect(() => {
    startProgress();
    const minRouteTimer = setTimeout(() => {
      if (!networkActive) {
        finishProgress();
      }
    }, 220);

    return () => {
      clearTimeout(minRouteTimer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname]);

  useEffect(() => {
    if (networkActive) {
      startProgress();
    } else if (visible) {
      finishProgress();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [networkActive]);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    };
  }, []);

  if (!visible) return null;

  return (
    <div
      className="fixed top-0 left-0 right-0 z-[100] h-[3px] pointer-events-none bg-transparent"
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={progress}
      aria-label="Carregando conteúdo"
    >
      <div
        className="h-full bg-[#669646] transition-[width,opacity] duration-200 ease-out shadow-[0_0_8px_rgba(102,150,70,0.45)]"
        style={{
          width: `${progress}%`,
          opacity: progress >= 100 ? 0 : 1,
        }}
      />
    </div>
  );
};
