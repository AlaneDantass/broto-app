import React, { useMemo, useState } from "react";
import { format } from "date-fns";
import { ptBR, enUS } from "date-fns/locale";
import { ArrowLeft, Plus } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useTasks } from "../hooks/useTasks";
import { useTaskActions } from "../hooks/useTaskActions";
import { useBlocosDoDia } from "../hooks/useBlocosDoDia";
import { useLanguage } from "../contexts/LanguageContext";
import { Card, TaskPriorityGroup, TaskModal, ConfirmModal, SkeletonLoader, ErrorState } from "../components";
import type { Task } from "../types/database";
import { organizeByPriority } from "../utils/organizeByPriority";
import { getOtherDaysTasks } from "../utils/otherDaysTasks";
import { OtherDaysTasks } from "../components/OtherDaysTasks";

export const HojePage: React.FC = () => {
  const { t, language } = useLanguage();
  const navigate = useNavigate();
  const { tasks, updateTask, createTask, toggleTask, deleteTask, loading: tasksLoading, error: tasksError, refetch } = useTasks();
  const { blocosDoDia } = useBlocosDoDia();
  const { taskActions, focusMode } = useTaskActions(tasks, updateTask);

  const [isTaskModalOpen, setIsTaskModalOpen] = useState(false);
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const [taskToDelete, setTaskToDelete] = useState<string | null>(null);

  const today = format(new Date(), "yyyy-MM-dd");

  const todayTasks = useMemo(() => {
    const blocosDoDiaIds = new Set(blocosDoDia.map((b) => b.bloco_id));
    return tasks.filter(
      (t) =>
        t.contexto !== "feito_hoje" &&
        (!t.prazo_data || t.prazo_data === today) &&
        t.status !== "concluida" &&
        (!t.bloco_id || t.contexto === "sem_bloco" || blocosDoDiaIds.has(t.bloco_id))
    );
  }, [tasks, today, blocosDoDia]);

  const byPriority = organizeByPriority(todayTasks);
  const otherDaysTasks = useMemo(() => getOtherDaysTasks(tasks, today), [tasks, today]);

  const handleCreateTask = async (taskData: Omit<Task, "id" | "usuario_id" | "criado_em" | "atualizado_em">) => {
    try {
      await createTask({
        ...taskData,
        prazo_data: today,
      });
      setIsTaskModalOpen(false);
    } catch (err) {
      console.error("Erro ao criar task:", err);
    }
  };

  const handleUpdateTask = async (taskData: Partial<Omit<Task, "id" | "usuario_id" | "criado_em" | "atualizado_em">>) => {
    if (!selectedTask) return;
    try {
      await updateTask(selectedTask.id, taskData);
      setIsTaskModalOpen(false);
      setSelectedTask(null);
    } catch (err) {
      console.error("Erro ao atualizar task:", err);
    }
  };

  const dateFormatted = format(new Date(), "EEEE, d 'de' MMMM", { locale: language === "en" ? enUS : ptBR });
  // Capitalize first letter
  const capitalizedDate = dateFormatted.charAt(0).toUpperCase() + dateFormatted.slice(1);

  return (
    <div className="space-y-5 md:space-y-6 max-w-4xl mx-auto h-full flex flex-col">
      <div className="flex items-center gap-3 md:gap-4">
        <button
          onClick={() => navigate(-1)}
          aria-label={t("dashboard.back")}
          className="min-w-[44px] min-h-[44px] p-2 hover:bg-surface-container-high rounded-full transition-colors text-on-surface-variant flex items-center justify-center"
        >
          <ArrowLeft size={22} aria-hidden="true" />
        </button>
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-on-surface-variant">
            {capitalizedDate}
          </p>
          <h1 className="text-headline-lg-mobile md:text-display-sm text-on-surface font-sans font-bold">
            {t("dashboard.title")}
          </h1>
        </div>
      </div>

      <Card className="flex-1 overflow-auto">
        <div className="flex items-center justify-between border-b border-outline-variant pb-4 mb-6">
          <h2 className="text-headline-sm text-on-surface font-sans font-bold">
            {t("dashboard.title")} ({todayTasks.length})
          </h2>
          <button
            type="button"
            onClick={() => setIsTaskModalOpen(true)}
            className="p-2 bg-primary/10 hover:bg-primary/20 text-primary rounded-lg transition-colors flex items-center gap-2"
          >
            <Plus size={20} />
            <span className="font-medium text-sm hidden sm:inline">Nova Tarefa</span>
          </button>
        </div>

        {tasksError ? (
          <ErrorState error={tasksError} onRetry={refetch} />
        ) : tasksLoading && tasks.length === 0 ? (
          <div className="space-y-3">
            <SkeletonLoader variant="task" />
            <SkeletonLoader variant="task" />
            <SkeletonLoader variant="task" />
          </div>
        ) : todayTasks.length === 0 ? (
          <div className="text-center py-12">
            <p className="text-body-lg text-on-surface-variant mb-4">
              {t("dashboard.noTasksToday")}
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            <TaskPriorityGroup
              tasks={byPriority.urgent}
              prioridade="urgente"
              onToggle={(id, status) => toggleTask(id, status)}
              onEdit={(task) => {
                setSelectedTask(task);
                setIsTaskModalOpen(true);
              }}
              onDelete={setTaskToDelete}
              {...taskActions}
            />
            <TaskPriorityGroup
              tasks={byPriority.blocking}
              prioridade="bloqueadora"
              onToggle={(id, status) => toggleTask(id, status)}
              onEdit={(task) => {
                setSelectedTask(task);
                setIsTaskModalOpen(true);
              }}
              onDelete={setTaskToDelete}
              {...taskActions}
            />
            <TaskPriorityGroup
              tasks={byPriority.important}
              prioridade="importante"
              onToggle={(id, status) => toggleTask(id, status)}
              onEdit={(task) => {
                setSelectedTask(task);
                setIsTaskModalOpen(true);
              }}
              onDelete={setTaskToDelete}
              {...taskActions}
            />
            <TaskPriorityGroup
              tasks={byPriority.noPriority}
              prioridade={null}
              onToggle={(id, status) => toggleTask(id, status)}
              onEdit={(task) => {
                setSelectedTask(task);
                setIsTaskModalOpen(true);
              }}
              onDelete={setTaskToDelete}
              {...taskActions}
            />
          </div>
        )}

        {!tasksError && (
          <div className="mt-6">
            <OtherDaysTasks
              tasks={otherDaysTasks}
              onToggle={(id, status) => toggleTask(id, status)}
              onEdit={(task) => {
                setSelectedTask(task);
                setIsTaskModalOpen(true);
              }}
              onDelete={setTaskToDelete}
              {...taskActions}
            />
          </div>
        )}
      </Card>

      {focusMode}

      {isTaskModalOpen && (
        <TaskModal
          isOpen={isTaskModalOpen}
          onClose={() => {
            setIsTaskModalOpen(false);
            setSelectedTask(null);
          }}
          onSubmit={selectedTask ? handleUpdateTask : handleCreateTask}
          initialTask={selectedTask || undefined}
          blocoId={selectedTask?.bloco_id ?? null}
          loading={tasksLoading}
        />
      )}

      <ConfirmModal
        isOpen={!!taskToDelete}
        onClose={() => setTaskToDelete(null)}
        onConfirm={async () => {
          if (taskToDelete) {
            try {
              await deleteTask(taskToDelete);
            } catch (err) {
              console.error("Erro ao deletar task:", err);
            }
          }
          setTaskToDelete(null);
        }}
        title="Excluir Tarefa"
        message="Tem certeza que deseja excluir esta tarefa? Esta ação não pode ser desfeita."
      />
    </div>
  );
};
