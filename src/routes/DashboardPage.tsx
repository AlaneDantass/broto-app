import React, { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useBlocos } from "../hooks/useBlocos";
import { useTasks } from "../hooks/useTasks";
import { useTaskActions } from "../hooks/useTaskActions";
import { useBlocosDoDia } from "../hooks/useBlocosDoDia";
import { useEventosCalendario } from "../hooks/useEventosCalendario";
import { Card, TaskModal, EventoModal, DayPlanSection, DoneTodaySection, SkeletonLoader, ErrorState } from "../components";
import { TaskPriorityGroup } from "../components/TaskPriorityGroup";
import { ConfirmModal } from "../components/ConfirmModal";
import { ProjetoAtual } from "../components/ProjetoAtual";
import { Plus } from "lucide-react";
import { useLanguage } from "../contexts/LanguageContext";
import { useAuth } from "../contexts/AuthContext";
import type { Task } from "../types/database";
import { OtherDaysTasks } from "../components/OtherDaysTasks";
import { organizeByPriority } from "../utils/organizeByPriority";
import { getOtherDaysTasks } from "../utils/otherDaysTasks";
import { getDoneTodayTasks, isQuickDone } from "../utils/doneToday";

export const DashboardPage: React.FC = () => {
  const { t, language } = useLanguage();
  const { user } = useAuth();
  const navigate = useNavigate();
  const { blocos } = useBlocos();
  const { tasks, updateTask, createTask, toggleTask, deleteTask, loading: tasksLoading, error: tasksError, refetch: refetchTasks } = useTasks();
  const { eventos, createEvento } = useEventosCalendario();
  const {
    blocosDoDia,
    addMultipleBlocosDoDia,
    removeBlocoDoDia,
    reorderBlocosDoDia,
    updateBlocoDoDia,
  } = useBlocosDoDia();
  const { taskActions, focusMode } = useTaskActions(tasks, updateTask);

  const [isTaskModalOpen, setIsTaskModalOpen] = useState(false);
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const [taskToDelete, setTaskToDelete] = useState<string | null>(null);
  const [isEventModalOpen, setIsEventModalOpen] = useState(false);
  const [isDoneMode, setIsDoneMode] = useState(false);
  const [isClearDoneModalOpen, setIsClearDoneModalOpen] = useState(false);

  const today = useMemo(() => {
    const date = new Date();
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(
      2,
      "0"
    )}-${String(date.getDate()).padStart(2, "0")}`;
  }, []);

  const yesterday = useMemo(() => {
    const date = new Date();
    date.setDate(date.getDate() - 1);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(
      2,
      "0"
    )}-${String(date.getDate()).padStart(2, "0")}`;
  }, []);

  // "Feito Hoje": tudo que foi concluído na data de hoje, venha de onde vier.
  const doneTodayTasks = getDoneTodayTasks(tasks);
  const quickDoneTasks = doneTodayTasks.filter(isQuickDone);

  // Tasks de hoje (filtradas pelos Blocos do Dia ou tarefas avulsas sem bloco)
  const todayTasks = useMemo(
    () => {
      const blocosDoDiaIds = new Set(blocosDoDia.map(b => b.bloco_id));

      const filtered = tasks.filter(
        (t) =>
          t.contexto !== "feito_hoje" &&
          (!t.prazo_data || t.prazo_data === today || t.prazo_data === "null" || t.prazo_data === "") &&
          t.status !== "concluida" &&
          (!t.bloco_id ||
            t.contexto === "sem_bloco" ||
            blocosDoDiaIds.has(t.bloco_id))
      );
      return filtered;
    },
    [tasks, today, blocosDoDia]
  );

  const otherDaysTasks = useMemo(() => getOtherDaysTasks(tasks, today), [tasks, today]);

  // Eventos de hoje
  const todayEventos = useMemo(
    () => eventos.filter((e) => e.data === today),
    [eventos, today]
  );

  // Blocos ativos (últimos 3 usados)
  const activeBlocos = useMemo(() => {
    return blocos.slice(0, 3);
  }, [blocos]);

  // Estatísticas de ontem
  const yesterdayStats = useMemo(() => {
    const yesterdayTasks = tasks.filter((t) => t.criado_em?.startsWith(yesterday));
    const completed = yesterdayTasks.filter((t) => t.status === "concluida").length;
    const total = yesterdayTasks.length;
    return { completed, incomplete: total - completed, total };
  }, [tasks, yesterday]);

  // Cabeçalho editorial + Faixa da semana (padrões ELUNE / Two-Do)
  const editorialHeader = useMemo(() => {
    const now = new Date();
    const hour = now.getHours();
    const greeting =
      language === "en"
        ? hour < 12
          ? "Good morning"
          : hour < 18
          ? "Good afternoon"
          : "Good evening"
        : hour < 12
        ? "Bom dia"
        : hour < 18
        ? "Boa tarde"
        : "Boa noite";

    const dateEyebrow = now.toLocaleDateString(
      language === "en" ? "en-US" : "pt-BR",
      { weekday: "long", day: "numeric", month: "long" }
    );

    // Gera os 7 dias da semana atual (Seg -> Dom)
    const dayOfWeek = now.getDay(); // 0 = Dom
    const mondayOffset = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
    const monday = new Date(now);
    monday.setDate(now.getDate() + mondayOffset);

    const dayLabels =
      language === "en"
        ? ["M", "T", "W", "T", "F", "S", "S"]
        : ["S", "T", "Q", "Q", "S", "S", "D"];

    const weekDays = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(monday);
      d.setDate(monday.getDate() + i);
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
        d.getDate()
      ).padStart(2, "0")}`;
      const hasEvent = eventos.some((e) => e.data === iso);
      return {
        key: iso,
        label: dayLabels[i],
        dayNum: d.getDate(),
        isToday: iso === today,
        hasEvent,
      };
    });

    return { greeting, dateEyebrow, weekDays };
  }, [language, eventos, today]);



  const resolveBlocoId = (blocoId?: string | null): string | null => {
    if (!blocoId || blocoId === "temp-id" || blocoId === "__sem_bloco__") return null;
    return blocoId;
  };

  const handleCreateTask = async (taskData: Omit<Task, "id" | "usuario_id" | "criado_em" | "atualizado_em">) => {
    try {
      const targetBlocoId = resolveBlocoId(taskData.bloco_id);

      await createTask({
        ...taskData,
        bloco_id: targetBlocoId,
        contexto: isDoneMode ? "feito_hoje" : targetBlocoId ? taskData.contexto : "sem_bloco",
        prazo_data: today,
        ...(isDoneMode
          ? {
              status: "concluida",
              concluido_em: new Date().toISOString(),
              contexto: "feito_hoje",
            }
          : {}),
      });
      setIsTaskModalOpen(false);
      setIsDoneMode(false);
    } catch (err) {
      console.error("Erro ao criar task global:", err);
    }
  };

  const handleUpdateTask = async (taskData: Partial<Omit<Task, "id" | "usuario_id" | "criado_em" | "atualizado_em">>) => {
    if (!selectedTask) return;
    try {
      // O formulário não conhece a origem "+": sem isto a edição apagaria a marca.
      await updateTask(
        selectedTask.id,
        isQuickDone(selectedTask) ? { ...taskData, contexto: selectedTask.contexto } : taskData
      );
      setIsTaskModalOpen(false);
      setSelectedTask(null);
      setIsDoneMode(false);
    } catch (err) {
      console.error("Erro ao atualizar task:", err);
    }
  };

  const handleClearDoneToday = async () => {
    try {
      await Promise.all(quickDoneTasks.map((t) => deleteTask(t.id)));
      setIsClearDoneModalOpen(false);
    } catch (err) {
      console.error("Erro ao limpar tarefas feitas:", err);
    }
  };

  return (
    <div className="space-y-6 md:space-y-8 pb-16">
      {/* Cabeçalho editorial + Faixa da semana (ELUNE & Two-Do pattern) */}
      <header className="space-y-4">
        <div className="space-y-1">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-on-surface-variant">
            {editorialHeader.dateEyebrow}
          </p>
          <h1 className="text-headline-lg-mobile md:text-headline-lg font-sans font-bold text-on-surface">
            {editorialHeader.greeting}
            {user?.email ? `, ${user.email.split("@")[0]}` : ""}.
          </h1>
          <p className="text-body-sm text-on-surface-variant">
            {language === "en"
              ? "One step at a time, at your own pace."
              : "Um passo de cada vez, no seu próprio ritmo."}
          </p>
        </div>

        {/* Faixa da semana (Week Strip - ELUNE) */}
        <div className="grid grid-cols-7 gap-1 py-2 border-y border-outline-variant/50">
          {editorialHeader.weekDays.map((d) => (
            <button
              key={d.key}
              type="button"
              onClick={() => navigate("/calendario")}
              aria-label={`${d.key}${d.isToday ? " (Hoje)" : ""}`}
              className="flex flex-col items-center justify-center py-1.5 rounded-xl transition-colors hover:bg-surface-container-low"
            >
              <span className="text-[10px] font-medium uppercase tracking-wider text-on-surface-variant mb-1">
                {d.label}
              </span>
              <span
                className={`w-8 h-8 rounded-full flex items-center justify-center text-body-sm font-medium transition-colors ${
                  d.isToday
                    ? "bg-primary text-on-primary shadow-sm"
                    : "text-on-surface"
                }`}
              >
                {d.dayNum}
              </span>
              <span
                aria-hidden="true"
                className={`w-1 h-1 rounded-full mt-1 ${
                  d.hasEvent ? "bg-primary" : "bg-transparent"
                }`}
              />
            </button>
          ))}
        </div>
      </header>

      {/* Horizontal layout: Done Today + Day Plan */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6">
        {/* Done Today: tarefas já executadas */}
        <DoneTodaySection
          tasks={doneTodayTasks}
          blocos={blocos}
          onAdd={() => {
            setSelectedTask(null);
            setIsDoneMode(true);
            setIsTaskModalOpen(true);
          }}
          onEdit={(task) => {
            setSelectedTask(task);
            setIsDoneMode(true);
            setIsTaskModalOpen(true);
          }}
          onDelete={setTaskToDelete}
          onClear={() => setIsClearDoneModalOpen(true)}
        />

        {/* Day Plan */}
        <DayPlanSection
          blocos={blocos}
          blocosDoDia={blocosDoDia}
          onAddBlocos={addMultipleBlocosDoDia}
          onRemoveBloco={removeBlocoDoDia}
          onReorder={reorderBlocosDoDia}
          onUpdateBlocoDoDia={updateBlocoDoDia}
          onNavigateToBloco={(blocoId) => navigate(`/bloco/${blocoId}`)}
        />
      </div>


      {/* Two Column Layout: Today's Tasks + Events inside a unified Card */}
      <Card>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          {/* Today's Tasks */}
          <div className="space-y-4">
            <div className="flex items-center justify-between border-b border-outline-variant pb-2">
              <h2 className="text-headline-sm text-on-surface font-sans font-bold">
                {t("dashboard.title")}
              </h2>
              <button
                type="button"
                onClick={() => setIsTaskModalOpen(true)}
                className="p-1 hover:bg-surface-container-high rounded transition-colors text-primary"
                title={language === "en" ? "Add Task" : "Criar Tarefa"}
                aria-label={language === "en" ? "Add Task" : "Criar Tarefa"}
              >
                <Plus size={20} aria-hidden="true" />
              </button>
            </div>
            {tasksError ? (
              <ErrorState error={tasksError} onRetry={refetchTasks} />
            ) : tasksLoading && tasks.length === 0 ? (
              <div className="space-y-3">
                <SkeletonLoader variant="task" />
                <SkeletonLoader variant="task" />
              </div>
            ) : todayTasks.length === 0 ? (
              <p className="text-body-sm text-on-surface-variant italic py-1">
                {t("dashboard.noTasksToday")}
              </p>
            ) : (
              <div className="space-y-6 relative">
                {(() => {
                  const byPriority = organizeByPriority(todayTasks);
                  const allGrouped = [
                    ...byPriority.urgent,
                    ...byPriority.blocking,
                    ...byPriority.important,
                    ...byPriority.noPriority,
                  ];
                  
                  const displayTasks = allGrouped.slice(0, 6);
                  const displayByPriority = organizeByPriority(displayTasks);

                  return (
                    <>
                      <TaskPriorityGroup
                        tasks={displayByPriority.urgent}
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
                        tasks={displayByPriority.blocking}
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
                        tasks={displayByPriority.important}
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
                        tasks={displayByPriority.noPriority}
                        prioridade={null}
                        onToggle={(id, status) => toggleTask(id, status)}
                        onEdit={(task) => {
                          setSelectedTask(task);
                          setIsTaskModalOpen(true);
                        }}
                        onDelete={setTaskToDelete}
                        {...taskActions}
                      />
                      
                      {allGrouped.length > 6 && (
                        <div className="pt-2 flex justify-center">
                          <button
                            onClick={() => navigate('/hoje')}
                            className="text-label-md font-medium text-primary hover:text-primary-dark transition-colors flex items-center gap-1 bg-surface-container py-1.5 px-4 rounded-full border border-primary/20 hover:border-primary/50 shadow-sm"
                          >
                            Ver todas ({allGrouped.length}) <span>&rarr;</span>
                          </button>
                        </div>
                      )}
                    </>
                  );
                })()}
              </div>
            )}

            {!tasksError && (
              <>
                <OtherDaysTasks
                  tasks={otherDaysTasks.slice(0, 6)}
                  onToggle={(id, status) => toggleTask(id, status)}
                  onEdit={(task) => {
                    setSelectedTask(task);
                    setIsTaskModalOpen(true);
                  }}
                  onDelete={setTaskToDelete}
                  {...taskActions}
                />
                {otherDaysTasks.length > 6 && (
                  <div className="flex justify-center">
                    <button
                      type="button"
                      onClick={() => navigate("/hoje")}
                      className="text-label-md font-medium text-primary py-1.5 px-4 rounded-full border border-primary/20 hover:border-primary/50 bg-surface-container"
                    >
                      {language === "en"
                        ? `See all from other days (${otherDaysTasks.length})`
                        : `Ver todas de outros dias (${otherDaysTasks.length})`}
                    </button>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Today's Events */}
          <div className="space-y-4">
            <div className="flex items-center justify-between border-b border-outline-variant pb-2">
              <h2 className="text-headline-sm text-on-surface font-sans font-bold">
                {t("dashboard.appointments")}
              </h2>
              <button
                type="button"
                onClick={() => setIsEventModalOpen(true)}
                className="p-1 hover:bg-surface-container-high rounded transition-colors text-primary"
                title={language === "en" ? "Add Event" : "Criar Evento"}
              >
                <Plus size={20} />
              </button>
            </div>
            {todayEventos.length === 0 ? (
              <p className="text-body-sm text-on-surface-variant italic py-1">
                {t("dashboard.noAppointments")}
              </p>
            ) : (
              <div className="space-y-2">
                {todayEventos.map((evento) => (
                  <div
                    key={evento.id}
                    className="p-3 bg-surface rounded-lg border border-outline-variant border-l-4 border-primary"
                  >
                    <p className="text-body-sm text-on-surface font-medium">
                      {evento.titulo}
                    </p>
                    {evento.hora && (
                      <p className="text-label-sm text-on-surface-variant mt-1">
                        {evento.hora.slice(0, 5)}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </Card>

      <ProjetoAtual />

      {/* Active Blocks */}
      <div>
        <h2 className="text-headline-sm text-on-surface mb-4 font-sans font-bold">
          {t("dashboard.activeBlocks")}
        </h2>
        {activeBlocos.length === 0 ? (
          <p className="text-body-sm text-on-surface-variant">
            {t("dashboard.noActiveBlocks")}
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {activeBlocos.map((bloco) => {
              const blocoTasks = tasks.filter((t) => t.bloco_id === bloco.id);
              const completedTasks = blocoTasks.filter(
                (t) => t.status === "concluida"
              ).length;
              const progress =
                blocoTasks.length > 0
                  ? Math.round((completedTasks / blocoTasks.length) * 100)
                  : 0;

              return (
                <Link
                  key={bloco.id}
                  to={`/bloco/${bloco.id}`}
                  className="p-4 bg-surface-container rounded-lg hover:bg-surface-container-high transition-colors cursor-pointer border border-outline-variant"
                >
                  <div className="text-headline-sm text-on-surface mb-2 font-medium">
                    {bloco.nome}
                  </div>
                  <div className="space-y-2">
                    <p className="text-label-sm text-on-surface-variant">
                      {blocoTasks.length} {t("dashboard.tasks")}
                    </p>
                    <div className="h-1 bg-surface-variant rounded-full overflow-hidden">
                      <div
                        className="h-full bg-primary transition-all"
                        style={{ width: `${progress}%` }}
                      />
                    </div>
                    <p className="text-label-xs text-on-surface-variant">
                      {progress}% {t("gallery.completed")}
                    </p>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>

      {/* Yesterday Summary */}
      <Card>
        <h3 className="text-headline-sm text-on-surface mb-4 font-sans font-bold">
          {language === "en" ? "Yesterday" : "Ontem"}
        </h3>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <p className="text-headline-md text-primary font-bold">
              {yesterdayStats.completed}
            </p>
            <p className="text-label-sm text-on-surface-variant">{t("block.completed")}</p>
          </div>
          <div>
            <p className="text-headline-md text-on-surface-variant font-bold">
              {yesterdayStats.incomplete}
            </p>
            <p className="text-label-sm text-on-surface-variant">
              {language === "en" ? "Incomplete" : "Incompletas"}
            </p>
          </div>
        </div>
      </Card>

      {focusMode}

      {isTaskModalOpen && (
        <TaskModal
          isOpen={isTaskModalOpen}
          onClose={() => {
            setIsTaskModalOpen(false);
            setSelectedTask(null);
            setIsDoneMode(false);
          }}
          onSubmit={selectedTask ? handleUpdateTask : handleCreateTask}
          initialTask={selectedTask || undefined}
          blocoId={selectedTask ? selectedTask.bloco_id : null}
          loading={tasksLoading}
          completedMode={isDoneMode}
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
        title={t("block.deleteConfirm")}
        message={t("block.deleteConfirm")}
      />

      <ConfirmModal
        isOpen={isClearDoneModalOpen}
        onClose={() => setIsClearDoneModalOpen(false)}
        onConfirm={handleClearDoneToday}
        title={t("dashboard.clearDone")}
        message={t("dashboard.clearDoneConfirm")}
      />

      {isEventModalOpen && (
        <EventoModal
          isOpen={isEventModalOpen}
          onClose={() => setIsEventModalOpen(false)}
          onSubmit={async (data) => {
            await createEvento(data);
          }}
        />
      )}
    </div>
  );
};

