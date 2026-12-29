import React, { useState } from "react";
import { useConfiguracoes } from "../hooks/useConfiguracoes";
import type { QuemDefine } from "../utils/guiaProjeto";
import { cartaoEscolha } from "./botoesGuia";

const OPCOES: { id: QuemDefine; nome: string; descricao: string }[] = [
  { id: "broto", nome: "O Broto", descricao: "O Broto sugere as etapas com o Gemini. As tarefas, você escreve ou divide com a sua IA." },
  { id: "ia", nome: "Minha IA", descricao: "A IA conectada lê o projeto e envia as etapas e as tarefas. Precisa estar conectada." },
];

export const QuemDefineEtapas: React.FC = () => {
  const { config, loading, updateConfig } = useConfiguracoes();
  const [aviso, setAviso] = useState("");
  const atual = config?.etapas_definidas_por ?? "broto";

  const mudar = async (id: QuemDefine) => {
    setAviso("");
    try {
      await updateConfig({ etapas_definidas_por: id });
      setAviso("Salvo. Vale para os projetos que ainda não têm etapas.");
    } catch {
      setAviso("Não consegui salvar. Tente de novo.");
    }
  };

  return (
    <fieldset disabled={loading || !config} className="space-y-3">
      <legend className="text-label-lg font-medium text-on-surface">Quem define as etapas e as tarefas dos projetos?</legend>
      <div className="grid gap-2 md:grid-cols-2">
        {OPCOES.map((o) => (
          <label key={o.id} className={`${cartaoEscolha} ${atual === o.id ? "border-primary" : "border-outline-variant"}`}>
            <input type="radio" name="etapas-definidas-por" checked={atual === o.id} onChange={() => void mudar(o.id)} className="mt-1 accent-primary" />
            <span>
              <span className="block text-body-md font-medium">{o.nome}</span>
              <span className="block text-body-sm text-on-surface-variant">{o.descricao}</span>
            </span>
          </label>
        ))}
      </div>
      <p className="text-body-sm text-on-surface-variant">
        Nos dois casos, a IA conectada marca o que concluiu, e você pode ajustar as etapas.
      </p>
      <p aria-live="polite" className="text-body-sm text-on-surface empty:hidden">{aviso}</p>
    </fieldset>
  );
};
