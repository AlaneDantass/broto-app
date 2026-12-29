import React, { useState } from "react";
import { Check, Copy, KeyRound, Loader2, Plus, Trash2 } from "lucide-react";
import { SettingsSection } from "./SettingsSection";
import { useApiTokens } from "../hooks/useApiTokens";

export const McpTokensSection: React.FC = () => {
  const { tokens, loading, creating, revokingId, error, createToken, revokeToken } =
    useApiTokens();
  const [nomeToken, setNomeToken] = useState("Antigravity");
  const [novoTokenGerado, setNovoTokenGerado] = useState<string | null>(null);
  const [copiadoTipo, setCopiadoTipo] = useState<"token" | "config" | null>(null);
  const [copyError, setCopyError] = useState<string | null>(null);
  const [confirmRevokeId, setConfirmRevokeId] = useState<string | null>(null);

  const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL || "").replace(/\/$/, "");
  const mcpUrl = `${supabaseUrl}/functions/v1/broto-mcp`;

  const mcpConfigJson = novoTokenGerado
    ? JSON.stringify(
        {
          mcpServers: {
            broto: {
              url: mcpUrl,
              headers: {
                Authorization: `Bearer ${novoTokenGerado}`,
              },
            },
          },
        },
        null,
        2
      )
    : "";

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const { token } = await createToken(nomeToken);
      setNovoTokenGerado(token);
    } catch (err) {
      console.error("McpTokensSection: falha ao gerar token MCP", err);
    }
  };

  const handleCopy = async (texto: string, tipo: "token" | "config") => {
    try {
      setCopyError(null);
      await navigator.clipboard.writeText(texto);
      setCopiadoTipo(tipo);
      setTimeout(() => setCopiadoTipo(null), 2000);
    } catch (err) {
      console.error("McpTokensSection: falha ao copiar para área de transferência", err);
      setCopyError("Não foi possível copiar automaticamente. Copie o valor manualmente.");
    }
  };

  return (
    <SettingsSection
      title={
        <span className="flex items-center gap-2">
          <KeyRound size={20} className="text-primary" />
          Acesso por IA / Plugin (MCP)
        </span>
      }
      description="Conecte assistentes como o Antigravity apenas à sua conta do Broto usando um token pessoal."
    >
      <div className="space-y-4">
        <form onSubmit={handleCreate} className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={nomeToken}
            onChange={(e) => setNomeToken(e.target.value)}
            placeholder="Nome do dispositivo ou agente (ex.: Antigravity)"
            aria-label="Nome do token MCP"
            maxLength={50}
            className="flex-1 px-3 py-2 bg-surface-container-low border border-outline-variant rounded text-body-sm text-on-surface focus:outline-none focus:border-secondary"
          />
          <button
            type="submit"
            disabled={creating}
            className="flex items-center justify-center gap-2 px-4 py-2 bg-primary border border-primary text-on-primary rounded text-label-md font-medium hover:opacity-90 transition-opacity disabled:opacity-50"
          >
            {creating ? <Loader2 size={16} className="animate-spin" /> : <Plus size={16} />}
            Gerar token pessoal
          </button>
        </form>

        {(error || copyError) && (
          <p className="text-body-sm text-error bg-error-container/30 px-3 py-2 rounded-lg border border-error/20">
            {error || copyError}
          </p>
        )}

        {novoTokenGerado && (
          <div className="p-4 bg-surface-container rounded-lg border border-primary/30 space-y-3">
            <p className="text-label-md text-on-surface font-semibold">
              Copie agora: este token não será mostrado novamente.
            </p>
            <div className="flex items-center gap-2">
              <code className="flex-1 px-3 py-2 bg-surface-container-lowest border border-outline-variant rounded text-body-sm text-on-surface break-all">
                {novoTokenGerado}
              </code>
              <button
                type="button"
                onClick={() => handleCopy(novoTokenGerado, "token")}
                className="flex items-center gap-1.5 px-3 py-2 bg-surface-variant hover:bg-surface-container-highest text-on-surface rounded text-label-sm transition-colors"
              >
                {copiadoTipo === "token" ? <Check size={14} className="text-primary" /> : <Copy size={14} />}
                {copiadoTipo === "token" ? "Copiado" : "Copiar"}
              </button>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-label-sm text-on-surface-variant">
                  Configuração pronta para mcp_config.json:
                </span>
                <button
                  type="button"
                  onClick={() => handleCopy(mcpConfigJson, "config")}
                  className="flex items-center gap-1 px-2.5 py-1 bg-surface-variant hover:bg-surface-container-highest text-on-surface rounded text-label-sm transition-colors"
                >
                  {copiadoTipo === "config" ? <Check size={13} className="text-primary" /> : <Copy size={13} />}
                  {copiadoTipo === "config" ? "JSON copiado" : "Copiar JSON"}
                </button>
              </div>
              <pre className="p-3 bg-surface-container-lowest border border-outline-variant rounded text-xs text-on-surface overflow-x-auto">
                {mcpConfigJson}
              </pre>
            </div>
          </div>
        )}

        {loading ? (
          <div className="h-12 bg-surface-variant rounded-lg animate-pulse" />
        ) : tokens.length === 0 ? (
          <p className="text-body-sm text-on-surface-variant">
            Nenhum token ativo no momento.
          </p>
        ) : (
          <ul className="space-y-2">
            {tokens.map((token) => (
              <li
                key={token.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 bg-surface-container-low rounded-lg border border-outline-variant"
              >
                <div className="min-w-0">
                  <p className="text-label-md text-on-surface font-medium truncate">
                    {token.nome}{" "}
                    <span className="text-label-sm text-on-surface-variant font-normal">
                      ({token.token_prefixo})
                    </span>
                  </p>
                  <p className="text-body-sm text-on-surface-variant">
                    {token.escopo === "projetos" ? "Só projetos" : "Acesso ao Broto inteiro"} · Criado em {new Date(token.criado_em).toLocaleDateString("pt-BR")}
                    {token.ultimo_uso_em
                      ? ` · Último uso em ${new Date(token.ultimo_uso_em).toLocaleDateString("pt-BR")}`
                      : " · Nunca usado"}
                    {token.expira_em
                      ? ` · Expira em ${new Date(token.expira_em).toLocaleDateString("pt-BR")}`
                      : ""}
                  </p>
                </div>

                {confirmRevokeId === token.id ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmRevokeId(null)}
                      className="px-3 py-1.5 bg-surface-variant text-on-surface rounded text-label-sm"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await revokeToken(token.id);
                        setConfirmRevokeId(null);
                      }}
                      disabled={revokingId === token.id}
                      className="px-3 py-1.5 bg-error text-on-error rounded text-label-sm font-medium disabled:opacity-50"
                    >
                      {revokingId === token.id ? "Revogando..." : "Confirmar"}
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmRevokeId(token.id)}
                    className="flex items-center gap-1.5 px-3 py-1.5 border border-outline hover:border-error hover:text-error text-on-surface-variant rounded text-label-sm transition-colors self-start sm:self-auto"
                  >
                    <Trash2 size={14} />
                    Revogar
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </SettingsSection>
  );
};
