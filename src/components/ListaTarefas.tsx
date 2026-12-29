import React from "react";
import type { TarefaAgora } from "../utils/guiaProjeto";

interface ListaTarefasProps {
  titulo: string;
  tarefas: TarefaAgora[];
  /** Vazio = só leitura. */
  onMarcar?: (id: string, feita: boolean) => void;
  ajuda?: string;
}

const NOMES = { falta: "Falta", fazendo: "Fazendo agora", feita: "Feita" };

/** As tarefas da etapa. A IA marca sozinha, e a pessoa também pode marcar ou desmarcar. */
export const ListaTarefas: React.FC<ListaTarefasProps> = ({ titulo, tarefas, onMarcar, ajuda }) => {
  const feitas = tarefas.filter((t) => t.situacao === "feita").length;
  const texto = (t: TarefaAgora) => (
    <span className="min-w-0 flex-1 break-words">
      <span className={t.situacao === "fazendo" ? "font-semibold" : ""}>{t.titulo}</span>
      {t.relato && t.relato.situacao === "feito" && t.situacao === "feita" && (
        <span className="block text-body-sm text-on-surface-variant">
          {t.relato.agente}: {t.relato.resumo}
          {t.relato.teste && <span className="block">Como testou: {t.relato.teste}</span>}
        </span>
      )}
    </span>
  );
  const linha = (t: TarefaAgora) =>
    `flex min-h-[42px] items-start gap-3 rounded-lg border p-3 text-body-md text-on-surface ${
      t.situacao === "fazendo" ? "border-primary" : "border-outline-variant"
    }`;
  const situacao = (t: TarefaAgora) => (
    <span className="shrink-0 pt-0.5 text-body-sm text-on-surface-variant">{NOMES[t.situacao]}</span>
  );
  return (
    <fieldset className="min-w-0 space-y-2">
      <legend className="mb-2 text-label-lg font-medium text-on-surface">{titulo}</legend>
      <ul className="space-y-2">
        {tarefas.map((t) => (
          <li key={t.id}>
            {onMarcar ? (
              <label className={`${linha(t)} cursor-pointer hover:bg-surface-container-high`}>
                <input
                  type="checkbox"
                  aria-label={t.titulo}
                  aria-describedby={`situacao-${t.id}`}
                  checked={t.situacao === "feita"}
                  onChange={(e) => onMarcar(t.id, e.target.checked)}
                  className="mt-1 h-4 w-4 flex-shrink-0 accent-primary"
                />
                {texto(t)}
                <span id={`situacao-${t.id}`}>{situacao(t)}</span>
              </label>
            ) : (
              <div className={linha(t)}>{texto(t)}{situacao(t)}</div>
            )}
          </li>
        ))}
      </ul>
      <p aria-live="polite" className="text-body-sm text-on-surface-variant">
        {feitas} de {tarefas.length} {tarefas.length === 1 ? "tarefa pronta" : "tarefas prontas"}.{ajuda && ` ${ajuda}`}
      </p>
    </fieldset>
  );
};
