import React, { useState } from "react";
import type { Relato, Tarefa } from "../utils/guiaProjeto";
import { botaoSecundario } from "./botoesGuia";
import { LinkGerado } from "./TrilhaProjeto";

const NOMES = { fazendo: "Começou", aval: "Pediu seu aval", feito: "Concluiu" };

interface RelatosEtapaProps {
  relatos: Relato[];
  tarefas?: Tarefa[];
  /** Texto que a pessoa já mandou e que a IA ainda não respondeu. */
  pedido?: string;
  /** Quando a etapa espera o aval ou a IA disse que terminou. */
  onPedirAjuste?: (texto: string) => void;
}

/** O que a IA conectada disse que fez nesta etapa. */
export const RelatosEtapa: React.FC<RelatosEtapaProps> = ({ relatos, tarefas, pedido, onPedirAjuste }) => {
  const [texto, setTexto] = useState("");
  if (!relatos.length) return null;
  const tarefaDe = (r: Relato) => tarefas?.find((t) => t.id === r.tarefa_id)?.titulo;
  const [ultimo, ...antigos] = [...relatos].sort((a, b) => Date.parse(b.criado_em) - Date.parse(a.criado_em));
  return (
    <section aria-label="O que a IA fez" className="space-y-3 rounded-lg border border-outline-variant bg-surface-container p-4">
      <h4 className="text-title-md font-semibold text-on-surface">O que a IA fez</h4>
      <Item relato={ultimo} tarefa={tarefaDe(ultimo)} />
      {antigos.length > 0 && (
        <details>
          <summary className="cursor-pointer text-body-sm font-medium text-on-surface">Ver avisos anteriores ({antigos.length})</summary>
          <ul className="space-y-3 pt-3">
            {antigos.map((r) => <li key={r.id}><Item relato={r} tarefa={tarefaDe(r)} /></li>)}
          </ul>
        </details>
      )}
      {pedido && (
        <p className="text-body-sm text-on-surface">
          <span className="font-semibold">Você pediu:</span> {pedido}{" "}
          <span className="text-on-surface-variant">A IA lê isso quando você pedir para ela continuar.</span>
        </p>
      )}
      {onPedirAjuste && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!texto.trim()) return;
            onPedirAjuste(texto.trim());
            setTexto("");
          }}
          className="space-y-2"
        >
          <p className="text-body-sm text-on-surface">Confira o resultado. A IA pode errar ao dizer que terminou. Pedir um ajuste deixa a etapa aberta.</p>
          <label htmlFor="pedido-ajuste" className="block text-label-lg font-medium text-on-surface">Algo precisa mudar?</label>
          <textarea
            id="pedido-ajuste"
            rows={2}
            maxLength={600}
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            className="w-full rounded-lg border border-outline bg-surface-container-lowest px-3 py-2 text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
          />
          <button type="submit" disabled={!texto.trim()} className={botaoSecundario}>Pedir ajuste</button>
        </form>
      )}
    </section>
  );
};

const Item: React.FC<{ relato: Relato; tarefa?: string }> = ({ relato, tarefa }) => (
  <div className="space-y-1 text-body-md text-on-surface">
    <p className="text-body-sm text-on-surface-variant">
      {relato.agente} · {NOMES[relato.situacao]} ·{" "}
      {new Date(relato.criado_em).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}
    </p>
    {tarefa && <p className="font-medium break-words">{tarefa}</p>}
    <p className="whitespace-pre-wrap break-words">{relato.resumo}</p>
    {relato.teste && <p className="text-body-sm break-words"><span className="font-semibold">Como testou:</span> {relato.teste}</p>}
    {relato.link && <p className="text-body-sm"><LinkGerado link={relato.link} /></p>}
  </div>
);
