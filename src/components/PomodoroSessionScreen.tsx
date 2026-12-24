import React, { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { X, Pause, Play, Check, ChevronDown, Edit2, Minimize2 } from "lucide-react";
import type { Task } from "../types/database";
import { useConfiguracoes } from "../hooks/useConfiguracoes";
import { useDialog } from "../hooks/useDialog";

interface PomodoroSessionScreenProps {
  onCompleteTask?: () => void;
  onMinimize?: () => void;
  isActive: boolean;
  isPaused: boolean;
  timeRemaining: number;
  totalTime: number;
  isBreakTime: boolean;
  taskTitle?: string;
  taskId?: string;
  currentTask?: Task;
  blocTasks?: Task[];
  onPause: () => void;
  onResume: () => void;
  onClose: () => void;
  totalFocusToday: number;
}

export const PomodoroSessionScreen: React.FC<PomodoroSessionScreenProps> = ({
  onCompleteTask,
  onMinimize,
  isActive,
  isPaused,
  timeRemaining,
  totalTime,
  isBreakTime,
  taskTitle,
  currentTask,
  blocTasks = [],
  onPause,
  onResume,
  onClose,
  totalFocusToday,
}) => {
  const { config } = useConfiguracoes();
  const navigate = useNavigate();
  const [isExitSheetOpen, setIsExitSheetOpen] = useState(false);
  const screenRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  useDialog(screenRef, isActive, () => setIsExitSheetOpen(true));
  useDialog(sheetRef, isActive && isExitSheetOpen, () => setIsExitSheetOpen(false));

  if (!isActive) return null;

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  };

  const formatTotalTime = (minutes: number) => {
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    if (hours > 0) {
      return `${hours}h ${mins} min`;
    }
    return `${mins} min`;
  };

  const progress = ((totalTime - timeRemaining) / totalTime) * 100;
  const radius = 120;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (progress / 100) * circumference;

  let textColor = isBreakTime ? "text-sky-900" : "text-amber-900";
  let ringColor = isBreakTime ? "#0ea5e9" : "#f59e0b"; // sky-500 for break, amber-500 for focus
  let bgStyle: React.CSSProperties = {};
  
  const bgType = config?.fundo_pomodoro_tipo || "padrao";
  
  if (isBreakTime) {
    // Tela azul clarinha padrão para a pausa
    bgStyle = { backgroundColor: "#e0f2fe" }; // sky-100
  } else {
    // Fundo durante o foco
    if (bgType === "cor" && config?.fundo_pomodoro_cor) {
      bgStyle = { backgroundColor: config.fundo_pomodoro_cor };
    } else if (bgType === "imagem") {
      const localImg = localStorage.getItem("broto_pomodoro_bg_image");
      if (localImg) {
        bgStyle = { 
          backgroundImage: `url(${localImg})`, 
          backgroundSize: "cover", 
          backgroundPosition: "center" 
        };
      } else {
        bgStyle = { backgroundColor: "#e6eee8" };
      }
    } else {
      // "padrao" - verde meio cinza e clarinho
      bgStyle = { backgroundColor: "#e6eee8" };
    }
  }

  const handleEditBackground = () => {
    if (onMinimize) onMinimize();
    navigate("/configuracoes");
  };

  return createPortal(
    <div
      ref={screenRef}
      role="dialog"
      aria-modal="true"
      aria-label="Sessão Pomodoro"
      tabIndex={-1}
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        width: "100vw",
        height: "100vh",
        zIndex: 9999,
        margin: 0,
        padding: 0,
        ...bgStyle
      }}
      className={`flex flex-col items-center justify-center overflow-hidden`}
    >
      {/* Background Overlay for readability if using image */}
      {bgType === "imagem" && (
        <div className="absolute inset-0 bg-white/40 backdrop-blur-[2px]" />
      )}
      
      {/* Header */}
      <div className="absolute top-6 left-6 right-6 flex items-center justify-between z-20 [@media(max-height:500px)]:top-3">
        <button
          onClick={onMinimize}
          className={`min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg hover:bg-black/10 transition-colors ${textColor}`}
          title="Minimizar"
          aria-label="Minimizar"
          type="button"
        >
          <ChevronDown size={24} />
        </button>
        <div className="flex-1 flex justify-center [@media(max-height:500px)]:min-w-0">
          {taskTitle && !isBreakTime && (
            <div className={`inline-flex items-center gap-2 px-4 py-2 rounded-full ${isBreakTime ? "bg-emerald-200" : "bg-amber-200"} ${textColor} font-medium text-label-md [@media(max-height:500px)]:max-w-full`}>
              <span className="w-2 h-2 rounded-full bg-current opacity-60 [@media(max-height:500px)]:flex-shrink-0"></span>
              <span className="[@media(max-height:500px)]:truncate" title={taskTitle}>{taskTitle}</span>
            </div>
          )}
          {isBreakTime && (
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-emerald-200 text-emerald-900 font-medium text-label-md">
              <span className="w-2 h-2 rounded-full bg-current opacity-60"></span>
              🌿 Pausa
            </div>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={handleEditBackground}
            className={`min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg hover:bg-black/10 transition-colors ${textColor}`}
            title="Personalizar fundo"
            aria-label="Personalizar fundo"
            type="button"
          >
            <Edit2 size={24} />
          </button>
          <button
            type="button"
            onClick={() => setIsExitSheetOpen(true)}
            className={`min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg hover:bg-black/10 transition-colors ${textColor}`}
            title="Encerrar ou minimizar sessão"
            aria-label="Encerrar ou minimizar sessão"
          >
            <X size={24} />
          </button>
        </div>
      </div>

      {/* Main Timer Area */}
      <div className="flex-1 w-full md:pr-[288px] flex flex-col items-center justify-center z-10 relative">
        {/* Timer Ring */}
        <div className="relative w-[min(20rem,calc(100vh-8rem))] h-[min(20rem,calc(100vh-8rem))]">
          <svg className="absolute inset-0" width="100%" height="100%" viewBox="0 0 320 320">
            {/* Background circle */}
            <circle
              cx="160"
              cy="160"
              r={radius}
              fill="none"
              stroke="white"
              strokeWidth="8"
              opacity="0.5"
            />
            {/* Progress circle */}
            <circle
              cx="160"
              cy="160"
              r={radius}
              fill="none"
              stroke={ringColor}
              strokeWidth="8"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              strokeLinecap="round"
              className="transition-all duration-1000"
              style={{ transform: "rotate(-90deg)", transformOrigin: "160px 160px" }}
            />
          </svg>

          {/* Timer Text */}
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <p className={`font-sans tabular-nums text-7xl font-bold ${textColor} drop-shadow-sm [@media(max-height:500px)]:text-5xl`}>
              {formatTime(timeRemaining)}
            </p>
            <p className={`text-label-md ${textColor} font-medium mt-2 drop-shadow-sm [@media(max-height:500px)]:mt-0`}>
              {isBreakTime ? "Pausa" : "Pomodoro"}
            </p>
          </div>
        </div>
      </div>

      {/* Controls */}
      <div className="absolute bottom-8 left-0 right-0 md:right-[288px] flex items-center justify-center gap-4 flex-wrap z-10 px-4 [@media(max-height:500px)]:bottom-3">
        {isPaused ? (
          <button
            onClick={onResume}
            className="flex items-center gap-2 px-6 py-3 rounded-xl bg-white text-amber-900 font-medium hover:shadow-lg transition-all"
          >
            <Play size={20} />
            Retomar
          </button>
        ) : (
          <button
            onClick={onPause}
            className="flex items-center gap-2 px-6 py-3 rounded-xl bg-white text-amber-900 font-medium hover:shadow-lg transition-all"
          >
            <Pause size={20} />
            Pausar
          </button>
        )}

        {!isBreakTime && onCompleteTask && (
          <button
            onClick={onCompleteTask}
            className="flex items-center gap-2 px-6 py-3 rounded-xl bg-emerald-500 text-white font-medium hover:bg-emerald-600 transition-all"
          >
            <Check size={20} />
            Concluir
          </button>
        )}
      </div>

      {/* Sidebar */}
      <div className="hidden md:flex absolute right-8 top-24 bottom-24 w-64 bg-white/90 rounded-2xl p-6 flex-col gap-6 backdrop-blur-md shadow-xl z-10 border border-white/50 [@media(max-height:500px)]:top-[4.5rem] [@media(max-height:500px)]:bottom-3 [@media(max-height:500px)]:p-4 [@media(max-height:500px)]:gap-3">
        {/* Focus Time Today */}
        <div>
          <p className="text-label-sm text-on-surface-variant mb-2">Tempo de foco hoje</p>
          <p className="text-headline-md font-sans font-bold tabular-nums text-on-surface">
            {formatTotalTime(totalFocusToday)}
          </p>
        </div>

        {/* Divider */}
        <div className="h-px bg-outline-variant"></div>

        {/* Tasks Today */}
        <div className="flex-1 overflow-y-auto">
          <p className="text-label-sm text-on-surface-variant mb-3">Tarefas do Bloco</p>
          {blocTasks.length === 0 ? (
            <p className="text-label-sm text-on-surface-variant italic">
              Nenhuma tarefa neste bloco
            </p>
          ) : (
            <div className="space-y-2">
              {blocTasks.map((task) => (
                <div
                  key={task.id}
                  className={`p-2 rounded text-label-sm flex items-start gap-2 ${
                    task.status === "concluida"
                      ? "bg-emerald-50 text-emerald-700"
                      : task.id === currentTask?.id
                      ? "bg-amber-100 text-amber-900 font-medium"
                      : "bg-surface text-on-surface border border-outline-variant"
                  }`}
                >
                  <div className="flex-shrink-0 mt-0.5">
                    {task.status === "concluida" ? (
                      <Check size={16} />
                    ) : task.id === currentTask?.id ? (
                      <div className="w-4 h-4 rounded-full bg-amber-400"></div>
                    ) : (
                      <div className="w-4 h-4 rounded-full border border-current opacity-50"></div>
                    )}
                  </div>
                  <span className="flex-1 line-clamp-2">
                    {task.titulo}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Checkpoint de Saída de Sessão (VELTO & Grail pattern: Minimizar vs Encerrar) */}
      {isExitSheetOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setIsExitSheetOpen(false)}
        >
          <div
            ref={sheetRef}
            role="dialog"
            aria-modal="true"
            tabIndex={-1}
            aria-labelledby="pomodoro-exit-title"
            className="w-full sm:max-w-md bg-surface text-on-surface rounded-t-3xl sm:rounded-2xl p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:pb-6 max-h-full overflow-y-auto shadow-2xl border border-outline-variant/60 space-y-5 animate-in fade-in duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sm:hidden flex justify-center -mt-2 mb-1">
              <div className="w-10 h-1.5 rounded-full bg-outline-variant" />
            </div>

            <div className="space-y-1.5">
              <p className="text-[11px] uppercase tracking-[0.14em] text-on-surface-variant font-semibold">
                SESSÃO EM ANDAMENTO · {formatTime(timeRemaining)} RESTANTES
              </p>
              <h3
                id="pomodoro-exit-title"
                className="text-title-lg font-sans font-bold text-on-surface"
              >
                O que deseja fazer com este ciclo?
              </h3>
              <p className="text-body-sm text-on-surface-variant leading-relaxed">
                Você pode minimizar a tela para continuar navegando no Broto com o cronômetro ativo em segundo plano, ou encerrar e zerar a sessão.
              </p>
            </div>

            <div className="flex flex-col gap-2.5 pt-1">
              {onMinimize && (
                <button
                  type="button"
                  onClick={() => {
                    setIsExitSheetOpen(false);
                    onMinimize();
                  }}
                  className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-primary text-on-primary font-semibold text-body-sm hover:bg-primary-container hover:text-on-primary-container transition-colors flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Minimize2 size={18} aria-hidden="true" />
                  Minimizar (continuar em 2º plano)
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setIsExitSheetOpen(false);
                  onClose();
                }}
                className="w-full min-h-[46px] px-4 py-2.5 rounded-xl border border-error/40 text-error hover:bg-error/10 font-medium text-body-sm transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                <X size={18} aria-hidden="true" />
                Encerrar e zerar sessão
              </button>

              <button
                type="button"
                onClick={() => setIsExitSheetOpen(false)}
                className="w-full min-h-[44px] px-4 py-2 rounded-xl text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low text-body-sm font-medium transition-colors cursor-pointer"
              >
                Voltar ao foco
              </button>
            </div>
          </div>
        </div>
      )}
    </div>,
    document.body
  );
};
