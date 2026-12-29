import React, { useId, useState } from "react";
import type { Projeto } from "../types/database";
import { useRelatos } from "../hooks/useRelatos";
import { FERRAMENTAS, camposDaEtapa, comRelatos, etapasDoProjeto, linkPublicado, modoDe, tarefasAgora, textoDoEscopo } from "../utils/guiaProjeto";
import { GuiaIniciantePainel } from "./DescobertaProjeto";
import { ListaTarefas } from "./ListaTarefas";
import { RelatosEtapa } from "./RelatosEtapa";
import { EtapaResumo, LinkGerado, TrilhaVisual } from "./TrilhaProjeto";
import { botaoSecundario } from "./botoesGuia";

/** Projeto terminado: mostra guia, etapas e respostas. Nada aqui edita. */
export const ProjetoPublicado: React.FC<{ projeto: Projeto }> = ({ projeto }) => {
  const [aberto, setAberto] = useState(false);
  const id = useId();
  const link = linkPublicado(projeto.respostas);
  const aprendi = projeto.respostas.fechamento?.campos?.aprendi;
  return (
    <li className="rounded-lg border border-outline-variant bg-surface px-4 py-3 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 break-words">
          <p className="text-body-md font-medium text-on-surface">{projeto.titulo}</p>
          <p className="relative text-body-sm text-on-surface-variant">
            {link ? <LinkGerado link={link} /> : "Sem link de publicação"}
          </p>
          {aprendi && <p className="text-body-sm text-on-surface-variant">O que aprendi: {aprendi}</p>}
        </div>
        <button
          type="button"
          aria-expanded={aberto}
          aria-controls={aberto ? id : undefined}
          aria-label={`${aberto ? "Fechar" : "Ver"} projeto: ${projeto.titulo}`}
          onClick={() => setAberto(!aberto)}
          className={botaoSecundario}
        >
          {aberto ? "Fechar projeto" : "Ver projeto"}
        </button>
      </div>
      {aberto && (
        <div id={id}>
          <Leitura projeto={projeto} />
        </div>
      )}
    </li>
  );
};

const Leitura: React.FC<{ projeto: Projeto }> = ({ projeto }) => {
  const { descoberta } = projeto;
  const relatos = useRelatos(projeto.id, false);
  const respostas = comRelatos(projeto.respostas, relatos);
  const etapas = etapasDoProjeto(descoberta);
  const [etapaId, setEtapaId] = useState(descoberta.guia ? "guia" : etapas[0].id);
  const etapa = etapas.find((e) => e.id === etapaId) ?? etapas[0];
  const tarefas = tarefasAgora(etapa, respostas, relatos);
  return (
    <div className="space-y-5 border-t border-outline-variant pt-4">
      <p className="text-body-sm text-on-surface-variant">Só para leitura. Escolha uma etapa para ver o que você respondeu.</p>
      <TrilhaVisual etapas={etapas} respostas={respostas} relatos={relatos} aberta={etapa.id} podeAbrir={() => true} onAbrir={setEtapaId} />
      <EtapaResumo etapa={etapa} resposta={respostas[etapa.id]} campos={camposDaEtapa(etapa, descoberta)} futura={false}>
        {tarefas.length > 0 && <ListaTarefas titulo="Tarefas desta etapa" tarefas={tarefas} />}
        <RelatosEtapa relatos={relatos.filter((r) => r.etapa_id === etapa.id)} tarefas={tarefas} />
        {etapa.id === "ideia" && <IdeiaLida projeto={projeto} />}
        {etapa.id === "trabalho" && <TrabalhoLido projeto={projeto} />}
        {etapa.id === "guia" && descoberta.guia && (
          <GuiaIniciantePainel guia={descoberta.guia} escolhas={respostas.arquitetura?.campos} />
        )}
      </EtapaResumo>
    </div>
  );
};

const Linhas: React.FC<{ itens: [string, string | undefined | null][] }> = ({ itens }) => (
  <dl className="space-y-3 text-body-md text-on-surface">
    {itens.map(([termo, texto], i) =>
      texto?.trim() ? (
        <div key={i}>
          <dt className="font-semibold">{termo}</dt>
          <dd className="whitespace-pre-wrap break-words">{texto}</dd>
        </div>
      ) : null
    )}
  </dl>
);

const IdeiaLida: React.FC<{ projeto: Projeto }> = ({ projeto }) => {
  const { palpites, escolhido, escopo, rodadas = [] } = projeto.descoberta;
  const palpite = escolhido === undefined ? undefined : palpites?.[escolhido];
  return (
    <Linhas
      itens={[
        ["Sua ideia", projeto.descricao],
        ...rodadas.flatMap((r) =>
          r.perguntas.map((q, i): [string, string | undefined] => [q.pergunta, r.respostas?.[i]])
        ),
        ["O caminho que você escolheu", palpite && `${palpite.titulo}. ${palpite.resumo}`],
        ["Seu escopo", !palpite && escopo ? textoDoEscopo(escopo) : undefined],
      ]}
    />
  );
};

const TrabalhoLido: React.FC<{ projeto: Projeto }> = ({ projeto }) => {
  const { trabalho } = projeto.descoberta;
  return (
    <Linhas
      itens={[
        ["Quem ajudou na construção", FERRAMENTAS.find((f) => f.id === trabalho?.ferramenta)?.nome],
        ["Como vocês trabalharam", modoDe(trabalho)?.nome],
      ]}
    />
  );
};
