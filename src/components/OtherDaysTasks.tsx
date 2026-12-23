import React, { useId } from "react";
import { useLanguage } from "../contexts/LanguageContext";
import { TaskPriorityGroup } from "./TaskPriorityGroup";
import { organizeByPriority } from "../utils/organizeByPriority";
import type { Task } from "../types/database";

interface OtherDaysTasksProps {
  tasks: Task[];
  onToggle: (id: string, status: Task["status"]) => void;
  onEdit: (task: Task) => void;
  onDelete: (id: string) => void;
}

export const OtherDaysTasks: React.FC<OtherDaysTasksProps> = ({
  tasks,
  onToggle,
  onEdit,
  onDelete,
}) => {
  const { language } = useLanguage();
  const titleId = useId();

  if (tasks.length === 0) return null;

  const { urgent, blocking, important, noPriority } = organizeByPriority(tasks);
  const handlers = { onToggle, onEdit, onDelete };

  return (
    <section aria-labelledby={titleId} className="space-y-4 pt-4 border-t border-outline-variant/60">
      <h3 id={titleId} className="text-label-md font-semibold text-on-surface-variant tabular-nums">
        {language === "en" ? "From other days" : "De outros dias"} ({tasks.length})
      </h3>
      <TaskPriorityGroup tasks={urgent} prioridade="urgente" {...handlers} />
      <TaskPriorityGroup tasks={blocking} prioridade="bloqueadora" {...handlers} />
      <TaskPriorityGroup tasks={important} prioridade="importante" {...handlers} />
      <TaskPriorityGroup tasks={noPriority} prioridade={null} {...handlers} />
    </section>
  );
};
