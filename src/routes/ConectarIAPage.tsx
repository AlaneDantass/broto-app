import React, { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { ConexaoIA } from "../components/ConexaoIA";
import { cartaoEscolha } from "../components/botoesGuia";
import { useConexaoIA } from "../hooks/useConexaoIA";
import { useProjetos } from "../hooks/useProjetos";
import { FERRAMENTAS, type Ferramenta } from "../utils/guiaProjeto";
import { temPacote } from "../utils/pacoteIA";

const TESTE = "Qual é a próxima etapa do meu projeto no Broto? Só responda, sem mudar nada.";
const TESTE_MCP = "Qual é a próxima etapa do meu projeto no Broto? Use o MCP broto-projetos. Só responda, sem mudar nada.";

const PROBLEMA_PACOTE = {
  pergunta: "O comando do pacote dá erro no terminal",
  resposta: "Rode claude update para atualizar o Claude Code e tente o comando de novo.",
};

const PROBLEMAS = [
  {
    pergunta: "A IA diz que não encontrou o Broto",
    resposta: "Abra uma conversa nova. As conversas antigas não enxergam conexões feitas depois que elas começaram.",
  },
  {
    pergunta: "Aparece erro de token, acesso ou 401",
    resposta: "O código foi copiado incompleto, venceu ou foi trocado. Gere outro código nesta página e troque na sua IA.",
  },
  {
    pergunta: "A IA conectou, mas não vê nenhum projeto",
    resposta: "Ela só vê projetos em planejamento ou em execução. Ideias, fila e projetos em pausa não aparecem.",
  },
  {
    pergunta: "A IA lê o projeto, mas não avisa o avanço",
    resposta:
      'Abra a etapa "Como você vai trabalhar" e escolha um modo. Sem essa escolha, a IA não consegue avisar o avanço.',
  },
];

const resumo =
  "cursor-pointer rounded-lg p-3 text-body-md font-medium text-on-surface hover:bg-surface-container-high focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary";

export const ConectarIAPage: React.FC = () => {
  const { projetos, loading } = useProjetos();
  const abertos = projetos.filter((p) => p.estado === "planejamento" || p.estado === "execucao");
  const doProjeto = abertos.map((p) => p.descoberta.trabalho?.ferramenta).find((f) => f && f !== "nenhuma");
  const [escolha, setEscolha] = useState<Ferramenta | null>(null);
  const ferramenta = escolha ?? doProjeto;
  const conexao = useConexaoIA(ferramenta);

  return (
    <div className="max-w-4xl space-y-6 pb-16">
      <div className="space-y-2 md:pr-14">
        <Link to="/projetos" className="inline-flex min-h-[40px] items-center gap-2 text-body-md font-medium text-primary underline">
          <ArrowLeft size={16} aria-hidden="true" /> Voltar para Projetos
        </Link>
        <h1 className="text-headline-lg-mobile md:text-headline-lg font-sans font-bold text-on-surface">Conectar minha IA</h1>
        <p className="text-body-md text-on-surface">
          A IA que você já usa pode ler as etapas do seu projeto no Broto e marcar o que concluiu. Você acompanha e pode reabrir quando quiser.
        </p>
        <p className="text-body-md text-on-surface-variant">É opcional. O guia funciona sem conectar nada.</p>
      </div>

      <p className="md:hidden rounded-lg border border-outline-variant bg-surface-container p-5 text-body-md text-on-surface">
        A conexão é feita no computador, onde a sua IA está instalada. Abra o Broto lá e entre em Projetos.
      </p>

      <div className="hidden md:block space-y-6">
        <fieldset className="space-y-3">
          <legend className="text-title-lg font-semibold text-on-surface">Qual IA você usa?</legend>
          <div className="grid gap-2 md:grid-cols-2 lg:grid-cols-3">
            {FERRAMENTAS.filter((f) => f.id !== "nenhuma").map((f) => (
              <label key={f.id} className={`${cartaoEscolha} ${ferramenta === f.id ? "border-primary" : "border-outline-variant"}`}>
                <input type="radio" name="ferramenta" checked={ferramenta === f.id} onChange={() => setEscolha(f.id)} className="mt-1 accent-primary" />
                <span className="text-body-md">{f.nome}</span>
              </label>
            ))}
          </div>
        </fieldset>

        {!loading && abertos.length === 0 && (
          <p className="rounded-lg border border-outline-variant bg-surface-container p-4 text-body-md text-on-surface">
            Você ainda não tem projeto em andamento. Dá para conectar agora, mas a IA só vai ver algo quando você{" "}
            <Link to="/projetos" className="font-semibold text-primary underline">começar um projeto</Link>.
          </p>
        )}

        <ConexaoIA
          ferramenta={ferramenta}
          conexao={conexao}
          origem="meus projetos"
          mensagem={{ antes: "Para testar, abra uma conversa nova na sua IA e mande:", texto: temPacote(ferramenta) ? TESTE : TESTE_MCP }}
          titulo="h2"
        />

        <section aria-labelledby="acesso-titulo" className="space-y-2">
          <h2 id="acesso-titulo" className="text-title-lg font-semibold text-on-surface">O que a IA pode fazer</h2>
          <ul className="list-disc space-y-1 pl-5 text-body-md text-on-surface">
            <li>Ler o guia, as etapas e as suas respostas dos projetos em andamento.</li>
            <li>Marcar as tarefas e as etapas que concluiu, dizendo como testou. Você pode reabrir.</li>
            <li>Enviar as etapas e as tarefas, se você escolher isso em Configurações.</li>
            <li>Ela não publica o projeto e não vê as tarefas, a agenda e a rotina do Broto.</li>
          </ul>
          <p className="text-body-sm text-on-surface-variant">
            O que a IA lê é enviado para a empresa dela. Ao desconectar aqui, ela perde o acesso na hora.
          </p>
        </section>

        <section aria-labelledby="problemas-titulo" className="space-y-2">
          <h2 id="problemas-titulo" className="text-title-lg font-semibold text-on-surface">Não conectou?</h2>
          {[...(temPacote(ferramenta) ? [PROBLEMA_PACOTE] : []), ...PROBLEMAS].map((p) => (
            <details key={p.pergunta} className="rounded-lg border border-outline-variant">
              <summary className={resumo}>{p.pergunta}</summary>
              <p className="px-3 pb-3 text-body-md text-on-surface">{p.resposta}</p>
            </details>
          ))}
        </section>
      </div>
    </div>
  );
};
