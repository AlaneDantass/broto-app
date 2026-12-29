import React, { useRef, useState } from "react";
import { useConexaoIA } from "../hooks/useConexaoIA";
import type { Projeto } from "../types/database";
import { FERRAMENTAS, MODOS, modoDe, type Modo, type Trabalho } from "../utils/guiaProjeto";
import { getErrorMessage } from "../utils/errors";
import { COMANDO_CONTINUAR, temPacote } from "../utils/pacoteIA";
import { ConexaoIA } from "./ConexaoIA";
import { botaoPrincipal, cartaoEscolha } from "./botoesGuia";

const MENSAGEM = (titulo: string) =>
  `Vamos trabalhar no projeto "${titulo}" do Broto. Use o MCP broto-projetos: leia o projeto com get_projeto_atual, siga o próximo passo e marque cada tarefa com relatar_avanco.`;

interface TrabalhoEtapaProps {
  projeto: Projeto;
  /** O que a pessoa usou no projeto mais recente. */
  anterior?: { titulo: string; trabalho: Trabalho };
  onSalvar: (trabalho: Trabalho) => Promise<void>;
  textoSeguir: string;
  onSeguir: () => void;
}

export const TrabalhoEtapa: React.FC<TrabalhoEtapaProps> = ({ projeto, anterior, onSalvar, textoSeguir, onSeguir }) => {
  const [trabalho, setTrabalho] = useState<Partial<Trabalho>>(projeto.descoberta.trabalho ?? anterior?.trabalho ?? {});
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const fila = useRef<Promise<void>>(Promise.resolve());

  const { ferramenta } = trabalho;
  const modo = modoDe(trabalho)?.id;
  const conexao = useConexaoIA(ferramenta);
  const comIA = Boolean(ferramenta && ferramenta !== "nenhuma");
  const completo = ferramenta === "nenhuma" || Boolean(ferramenta && modo);

  /** Uma gravação por vez, na ordem das escolhas. */
  const salvar = (novo: Trabalho) => {
    fila.current = fila.current.catch(() => {}).then(() => onSalvar(novo));
    return fila.current;
  };

  const tentar = async (acao: () => Promise<void>) => {
    setOcupado(true);
    setErro(null);
    try {
      await acao();
    } catch (err) {
      setErro(getErrorMessage(err) ?? "Não deu certo. Tente de novo.");
    } finally {
      setOcupado(false);
    }
  };

  const mudar = (parte: Partial<Trabalho>) => {
    const novo = { ...trabalho, ...parte };
    if (novo.ferramenta === "nenhuma") delete novo.modo;
    setTrabalho(novo);
    if (!novo.ferramenta) return;
    salvar(novo as Trabalho).then(
      () => setErro(null),
      () => setErro("Não consegui salvar sua escolha. Ela será salva de novo quando você continuar.")
    );
  };

  return (
    <div className="space-y-6">
      <p className="text-body-md text-on-surface">
        O Broto não constrói o projeto. Ele guia as etapas e mostra o avanço. Quem constrói é você, com ou sem uma IA. Se você conectar uma, ela marca sozinha o que terminou.
      </p>

      {!projeto.descoberta.trabalho && anterior && (
        <p className="rounded-lg border border-outline-variant bg-surface-container p-3 text-body-md text-on-surface">
          Já marcamos o que você usou em "{anterior.titulo}". Mude se quiser ou clique em "{textoSeguir}".
        </p>
      )}

      <fieldset className="space-y-3">
        <legend className="text-label-lg font-medium text-on-surface">Quem vai ajudar na construção?</legend>
        <div className="grid gap-2 md:grid-cols-2 lg:grid-cols-3">
          {FERRAMENTAS.map((f) => (
            <label key={f.id} className={`${cartaoEscolha} ${ferramenta === f.id ? "border-primary" : "border-outline-variant"}`}>
              <input type="radio" name="ferramenta" checked={ferramenta === f.id} onChange={() => mudar({ ferramenta: f.id })} className="mt-1 accent-primary" />
              <span className="text-body-md">{f.nome}</span>
            </label>
          ))}
        </div>
      </fieldset>

      {ferramenta === "nenhuma" && (
        <p className="text-body-md text-on-surface">Você marca as etapas na trilha ou no quadro. Dá para mudar isso depois.</p>
      )}

      {comIA && (
        <fieldset className="space-y-3">
          <legend className="text-label-lg font-medium text-on-surface">Como vocês vão trabalhar?</legend>
          <div className="grid gap-2 md:grid-cols-2">
            {MODOS.map((m) => (
              <label key={m.id} className={`${cartaoEscolha} ${modo === m.id ? "border-primary" : "border-outline-variant"}`}>
                <input type="radio" name="modo" checked={modo === m.id} onChange={() => mudar({ modo: m.id as Modo })} className="mt-1 accent-primary" />
                <span>
                  <span className="block text-body-md font-medium">{m.nome}</span>
                  <span className="block text-body-sm text-on-surface-variant">{m.descricao}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      )}

      <ConexaoIA
        ferramenta={modo && ferramenta}
        conexao={conexao}
        origem={projeto.titulo}
        mensagem={
          temPacote(ferramenta)
            ? { antes: "Para começar, e sempre que voltar ao projeto, digite no Claude Code:", texto: COMANDO_CONTINUAR }
            : { antes: "Depois de conectar, mande esta mensagem para começar:", texto: MENSAGEM(projeto.titulo) }
        }
        titulo="h4"
      />

      {erro && <p role="alert" className="text-body-sm text-error">{erro}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" disabled={!completo || ocupado || conexao.ocupado} onClick={() =>
            void tentar(async () => {
              await salvar(trabalho as Trabalho);
              onSeguir();
            })
          } className={botaoPrincipal}>{textoSeguir}</button>
        {comIA && modo && !conexao.acesso?.ultimo_uso_em && (
          <p className="text-body-sm text-on-surface-variant">Você pode seguir e conectar depois.</p>
        )}
      </div>
    </div>
  );
};
