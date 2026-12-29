import React, { useState } from "react";
import { Copy, Loader2 } from "lucide-react";
import { Link } from "react-router-dom";
import { FERRAMENTAS, type Ferramenta } from "../utils/guiaProjeto";
import { COMANDO_CONTINUAR, temPacote } from "../utils/pacoteIA";
import { botaoSecundario } from "./botoesGuia";

interface EsperandoPlanoProps {
  titulo: string;
  ferramenta: Ferramenta;
  /** A pessoa cansou de esperar ou mudou de ideia, só neste projeto. */
  onUsarBroto: () => void;
}

/** A pessoa escolheu, nas configurações, que a IA dela define as etapas. */
export const EsperandoPlano: React.FC<EsperandoPlanoProps> = ({ titulo, ferramenta, onUsarBroto }) => {
  const [copiado, setCopiado] = useState<"sim" | "erro" | null>(null);
  const nome = FERRAMENTAS.find((f) => f.id === ferramenta)?.nome;
  const quem = ferramenta === "outra" ? "sua IA" : `o ${nome}`;
  const pacote = temPacote(ferramenta);
  const mensagem = pacote ? COMANDO_CONTINUAR : `Monte as etapas e as tarefas do projeto "${titulo}" do Broto. Use o MCP broto-projetos: leia o projeto com get_projeto_atual, me mostre o plano e envie com enviar_plano.`;
  return (
    <div className="space-y-4">
      <p role="status" className="flex items-center gap-2 text-body-md font-medium text-on-surface">
        <Loader2 size={18} aria-hidden="true" className="animate-spin motion-reduce:animate-none" />
        Esperando {quem} enviar as etapas e as tarefas.
      </p>
      <div className="space-y-2">
        <p className="text-body-md text-on-surface">{pacote ? "Abra o Claude Code na pasta do projeto e digite:" : `Mande esta mensagem para ${quem}.`} Quando o plano chegar, ele aparece aqui sozinho.</p>
        <p className="rounded-lg border border-outline-variant bg-surface-container-lowest p-3 text-body-sm text-on-surface">{mensagem}</p>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => navigator.clipboard.writeText(mensagem).then(() => setCopiado("sim"), () => setCopiado("erro"))}
            className={botaoSecundario}
          >
            <Copy size={16} aria-hidden="true" /> Copiar mensagem
          </button>
          <button type="button" onClick={onUsarBroto} className={botaoSecundario}>Deixar o Broto montar</button>
          <span aria-live="polite" className="text-body-sm text-on-surface">
            {copiado === "sim" && "Copiado."}
            {copiado === "erro" && "O navegador não deixou copiar. Selecione o texto e copie."}
          </span>
        </div>
      </div>
      <p className="text-body-sm text-on-surface-variant">
        Ainda não conectou? Abra a etapa "Como você vai trabalhar". Para mudar quem define as etapas em todos os projetos, vá em{" "}
        <Link to="/configuracoes" className="font-semibold text-primary underline">Configurações</Link>.
      </p>
    </div>
  );
};
