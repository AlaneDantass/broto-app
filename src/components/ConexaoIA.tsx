import React, { useState } from "react";
import { Check, Copy, KeyRound, Loader2 } from "lucide-react";
import type { useConexaoIA } from "../hooks/useConexaoIA";
import { FERRAMENTAS, type Ferramenta } from "../utils/guiaProjeto";
import { PACOTE_IA, temPacote } from "../utils/pacoteIA";
import { botaoSecundario } from "./botoesGuia";

const URL_MCP = `${(import.meta.env.VITE_SUPABASE_URL || "").replace(/\/$/, "")}/functions/v1/broto-mcp`;
const NOME_MCP = "broto-projetos";

interface Instrucao {
  passos: string[];
  /** Um texto só para copiar. */
  codigo?: (token: string) => string;
  /** Formulário da ferramenta: cada campo com seu botão de copiar. */
  campos?: (token: string) => { nome: string; valor: string }[];
}
const json = (campo: string) => (token: string) =>
  JSON.stringify({ mcpServers: { [NOME_MCP]: { [campo]: URL_MCP, headers: { Authorization: `Bearer ${token}` } } } }, null, 2);

const INSTRUCOES: Record<Exclude<Ferramenta, "nenhuma">, Instrucao> = {
  claude: {
    passos: ["Copie o comando e rode no terminal.", "Abra uma conversa nova no Claude Code, na pasta do projeto."],
    codigo: (t) =>
      `claude mcp add --scope user --transport http ${NOME_MCP} ${URL_MCP} --header "Authorization: Bearer ${t}"`,
  },
  codex: {
    passos: ["Copie o texto e cole no fim do arquivo ~/.codex/config.toml.", "Abra uma conversa nova no Codex, na pasta do projeto."],
    codigo: (t) => `[mcp_servers.${NOME_MCP}]\nurl = "${URL_MCP}"\nhttp_headers = { Authorization = "Bearer ${t}" }`,
  },
  antigravity: {
    passos: [
      "Abra o arquivo ~/.gemini/config/mcp_config.json.",
      `Copie o texto. Se já houver "mcpServers" no arquivo, acrescente só o item "${NOME_MCP}".`,
      "Salve e abra uma conversa nova no Antigravity.",
    ],
    codigo: json("serverUrl"),
  },
  openbot: {
    passos: [
      'No OpenBot, abra a Loja, entre em Apps e clique em "Adicionar personalizado".',
      'Escolha "Streamable HTTP" e cole os campos abaixo. A chave e o valor ficam em "Incluir cabeçalho".',
      'Clique em "Testar a conexão". Deve aparecer "Conectado, com 4 ferramentas". Depois, salve.',
      'Em "Agentes que podem usar", deixe só os agentes que trabalham no projeto.',
      "Abra um chat novo com um desses agentes.",
    ],
    campos: (t) => [
      { nome: "Nome", valor: NOME_MCP },
      { nome: "URL do servidor", valor: URL_MCP },
      { nome: "Chave", valor: "Authorization" },
      { nome: "Valor", valor: `Bearer ${t}` },
    ],
  },
  outra: {
    passos: ["Procure a configuração de MCP da sua ferramenta.", "Ela precisa aceitar MCP por HTTP com cabeçalho. O ChatGPT ainda não aceita."],
    codigo: json("url"),
  },
};

/** Instala, conecta e, se a pessoa rodar de novo, troca o código. Uma linha só, igual em todos os terminais. */
const INSTRUCAO_PACOTE: Instrucao = {
  passos: [
    "Copie o comando e rode no terminal. Ele instala o pacote do Broto e conecta. É uma vez só por computador.",
    "Abra uma conversa nova no Claude Code, na pasta do projeto.",
  ],
  codigo: (t) =>
    `claude plugin install broto --marketplace "${PACOTE_IA}" --config "endereco=${URL_MCP}" --config "codigo=${t}"`,
};

const Copiar: React.FC<{ texto: string; rotulo: string; nome?: string }> = ({ texto, rotulo, nome }) => {
  const [estado, setEstado] = useState<"copiado" | "erro" | null>(null);
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button
        type="button"
        aria-label={nome}
        onClick={() =>
          navigator.clipboard.writeText(texto).then(
            () => setEstado("copiado"),
            () => setEstado("erro")
          )
        }
        className={botaoSecundario}
      >
        <Copy size={16} aria-hidden="true" /> {rotulo}
      </button>
      <span aria-live="polite" className="text-body-sm text-on-surface">
        {estado === "copiado" && "Copiado."}
        {estado === "erro" && "O navegador não deixou copiar. Selecione o texto e copie."}
      </span>
    </div>
  );
};

interface ConexaoIAProps {
  ferramenta?: Ferramenta;
  conexao: ReturnType<typeof useConexaoIA>;
  /** Vai no nome do acesso, para a pessoa reconhecer em Configurações. */
  origem: string;
  /** O que mandar para a IA depois de conectar. */
  mensagem: { antes: string; texto: string };
  titulo: "h2" | "h4";
}

/** Passos, código, situação e mensagem para conectar uma IA. Usado na etapa e na página de ajuda. */
export const ConexaoIA: React.FC<ConexaoIAProps> = ({ ferramenta, conexao, origem, mensagem, titulo: Titulo }) => {
  const { acesso, vencido, codigo, outras, carregando, ocupado, erro, gerar, desconectar } = conexao;
  const nome = FERRAMENTAS.find((f) => f.id === ferramenta)?.nome;
  const outra = ferramenta === "outra";
  const instrucao = !ferramenta || ferramenta === "nenhuma" ? null : temPacote(ferramenta) ? INSTRUCAO_PACOTE : INSTRUCOES[ferramenta];

  return (
    <>
      {instrucao && (
        <section aria-labelledby="conexao-titulo" className="space-y-4 rounded-lg border border-outline-variant p-4">
          <div>
            <Titulo id="conexao-titulo" className="text-title-md font-semibold text-on-surface">{outra ? "Conectar a outra IA" : `Conectar ao ${nome}`}</Titulo>
            <p className="text-body-sm text-on-surface-variant">
              O acesso vale 90 dias e só abre os seus projetos em andamento. Tarefas, agenda e rotina ficam de fora.
            </p>
          </div>

          {carregando ? (
            <p className="text-body-sm text-on-surface-variant">Conferindo a conexão…</p>
          ) : (
            <>
              {codigo && (
                <>
                  <ol className="list-decimal space-y-1 pl-5 text-body-md text-on-surface">
                    {instrucao.passos.map((p) => <li key={p}>{p}</li>)}
                  </ol>
                  {instrucao.codigo && (
                    <>
                      <pre className="overflow-x-auto whitespace-pre-wrap break-all rounded-lg border border-outline-variant bg-surface-container-lowest p-3 text-body-sm text-on-surface">
                        {instrucao.codigo(codigo)}
                      </pre>
                      <Copiar texto={instrucao.codigo(codigo)} rotulo="Copiar" />
                    </>
                  )}
                  {instrucao.campos && (
                    <dl className="space-y-3">
                      {instrucao.campos(codigo).map((c) => (
                        <div key={c.nome} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-outline-variant bg-surface-container-lowest p-3">
                          <div className="min-w-0 flex-1 basis-60">
                            <dt className="text-body-sm text-on-surface-variant">{c.nome}</dt>
                            <dd className="break-all text-body-sm text-on-surface">{c.valor}</dd>
                          </div>
                          <Copiar texto={c.valor} rotulo="Copiar" nome={`Copiar ${c.nome}`} />
                        </div>
                      ))}
                    </dl>
                  )}
                  <p className="text-body-sm text-on-surface-variant">
                    Copie agora: por segurança, este código não aparece de novo. Não mostre para outras pessoas.
                  </p>
                </>
              )}
              <p role="status" className="flex items-center gap-2 text-body-md font-medium text-on-surface">
                {vencido ? (
                  "O acesso venceu. Gere outro código para conectar de novo."
                ) : acesso?.ultimo_uso_em ? (
                  <><Check size={18} aria-hidden="true" /> Conectado. Último uso em {new Date(acesso.ultimo_uso_em).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}.</>
                ) : acesso ? (
                  <><Loader2 size={18} aria-hidden="true" className="animate-spin motion-reduce:animate-none" /> Esperando {outra ? "a outra IA" : `o ${nome}`} se conectar.</>
                ) : (
                  "Ainda não conectado."
                )}
              </p>
              <div className="flex flex-wrap gap-3">
                <button type="button" disabled={ocupado} onClick={() => void gerar(origem)} className={botaoSecundario}>
                  <KeyRound size={16} aria-hidden="true" /> {acesso ? "Gerar outro código" : "Gerar código de conexão"}
                </button>
                {acesso && !vencido && (
                  <button type="button" disabled={ocupado} onClick={() => void desconectar(ferramenta!)} className={botaoSecundario}>
                    Desconectar
                  </button>
                )}
              </div>
            </>
          )}

          <div className="space-y-2">
            <p className="text-body-md text-on-surface">{mensagem.antes}</p>
            <p className="rounded-lg border border-outline-variant bg-surface-container-lowest p-3 text-body-sm text-on-surface">{mensagem.texto}</p>
            <Copiar texto={mensagem.texto} rotulo="Copiar mensagem" />
          </div>
        </section>
      )}

      {outras.length > 0 && (
        <div className="flex flex-wrap items-center gap-3 text-body-sm text-on-surface">
          {outras.map((f) => (
            <button key={f.id} type="button" disabled={ocupado} onClick={() => void desconectar(f.id)} className={botaoSecundario}>
              Desconectar {f.nome}
            </button>
          ))}
          <span>Continua com acesso aos seus projetos até você desconectar.</span>
        </div>
      )}

      {erro && <p role="alert" className="text-body-sm text-error">{erro}</p>}
    </>
  );
};
