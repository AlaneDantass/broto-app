import React from "react";
import { getPriorityColor, getPriorityLabel } from "../utils/taskOrder";
import { useLanguage } from "../contexts/LanguageContext";
import { useSensorial } from "../contexts/SensorialContext";
import { TaskCard } from "./TaskCard";
import type { Task } from "../types/database";

interface TaskPriorityGroupProps {
  tasks: Task[];
  prioridade: "urgente" | "bloqueadora" | "importante" | null;
  onToggle: (id: string, status: Task["status"]) => void;
  onEdit: (task: Task) => void;
  onDelete: (id: string) => void;
  onFocus?: (task: Task) => void;
  onStartPomodoro?: (taskId: string) => void;
  onPomodoroUpdate?: (taskId: string, pomodoros: number | null) => void | Promise<void>;
}

export const TaskPriorityGroup: React.FC<TaskPriorityGroupProps> = ({
  tasks,
  prioridade,
  onToggle,
  onEdit,
  onDelete,
  onFocus,
  onStartPomodoro,
  onPomodoroUpdate,
}) => {
  const { language } = useLanguage();
  const { poucasCoresAtivo } = useSensorial();

  if (tasks.length === 0) {
    return null;
  }

  const colors = getPriorityColor(prioridade, poucasCoresAtivo);
  const label = getPriorityLabel(prioridade, language);

  return (
    <div>
      {/* Mobile minimalist eyebrow header (Two-Do / Hozon pattern) */}
      <div className="flex md:hidden items-center gap-2.5 mb-2.5">
        <span
          aria-hidden="true"
          className="w-2 h-2 rounded-full flex-shrink-0"
          style={{ backgroundColor: colors.border }}
        />
        <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-on-surface-variant">
          {label} · {tasks.length}
        </span>
        <span aria-hidden="true" className="flex-1 h-px bg-outline-variant/50" />
      </div>

      {/* Desktop priority bar */}
      <div
        className="hidden md:flex px-3 py-2 rounded-lg mb-3 items-center gap-2"
        style={{
          backgroundColor: colors.bg,
          borderLeft: `4px solid ${colors.border}`,
        }}
      >
        <span
          className="text-label-md font-medium"
          style={{ color: colors.text }}
        >
          {label} ({tasks.length})
        </span>
      </div>
      <div className="space-y-2.5 md:space-y-3 ml-0 md:ml-2">
        {tasks.map((task) => (
          <TaskCard
            key={task.id}
            task={task}
            onToggle={() => onToggle(task.id, task.status)}
            onEdit={() => onEdit(task)}
            onDelete={() => onDelete(task.id)}
            onFocus={onFocus && (() => onFocus(task))}
            onStartPomodoro={onStartPomodoro && (() => onStartPomodoro(task.id))}
            onPomodoroUpdate={(pomodoros) => onPomodoroUpdate?.(task.id, pomodoros)}
          />
        ))}
      </div>
    </div>
  );
};
