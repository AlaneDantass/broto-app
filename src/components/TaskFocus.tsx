import { useState } from "react";
import { CaptureDesvioModal } from "./CaptureDesvioModal";
import { FocusMode } from "./FocusMode";
import { playRewardSound } from "../utils/rewardSound";
import { useConfiguracoes } from "../hooks/useConfiguracoes";
import { useDesvios } from "../hooks/useDesvios";
import type { useTasks } from "../hooks/useTasks";
import type { Task } from "../types/database";

type UpdateTask = ReturnType<typeof useTasks>["updateTask"];

// Montado só com o Modo Foco aberto, para não buscar desvios à toa.
export const TaskFocus = ({
  task,
  updateTask,
  onClose,
}: {
  task: Task;
  updateTask: UpdateTask;
  onClose: () => void;
}) => {
  const { createDesvio } = useDesvios();
  const { config } = useConfiguracoes();
  const [isCaptureOpen, setIsCaptureOpen] = useState(false);

  return (
    <>
      <FocusMode
        task={task}
        onClose={onClose}
        hyperfocusPercent={config?.limiar_hiperfoco_percentual}
        // Erros sobem para o FocusMode, que avisa e continua aberto.
        onSave={async (timeSpent) => {
          await updateTask(task.id, {
            tempo_gasto_minutos: (task.tempo_gasto_minutos || 0) + timeSpent,
            status: "concluida",
            concluido_em: new Date().toISOString(),
          });
          if (config?.som_recompensa_ativo ?? true) playRewardSound();
        }}
        onCaptureDesvio={() => setIsCaptureOpen(true)}
      />
      {isCaptureOpen && (
        <CaptureDesvioModal
          isOpen
          onClose={() => setIsCaptureOpen(false)}
          onSubmit={async (texto, originTaskId) => {
            await createDesvio({
              texto,
              origem_task_id: originTaskId,
              origem_texto: task.titulo,
              concluido: false,
            });
          }}
          focusTask={task}
        />
      )}
    </>
  );
};
