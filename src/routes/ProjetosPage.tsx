import React, { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Archive, Plug } from "lucide-react";
import { ConfirmModal, ErrorState, GridContainer, SkeletonLoader } from "../components";
import { GuiaProjeto } from "../components/GuiaProjeto";
import { ProjetoPublicado } from "../components/ProjetoPublicado";
import { useProjetos } from "../hooks/useProjetos";
import type { EstadoProjeto, Projeto } from "../types/database";
import { candidatosAoPlanejamento, filaOrdenada, motivoBloqueio, projetoEm, trabalhoAnterior } from "../utils/filaProjetos";
import { getErrorMessage } from "../utils/errors";

const botaoPrincipal =
  "min-h-[40px] px-4 rounded-lg bg-primary text-on-primary text-label-sm font-medium enabled:hover:opacity-90 enabled:cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed";
const botaoSecundario =
  "min-h-[40px] px-4 rounded-lg border border-outline text-on-surface text-label-sm font-medium enabled:hover:bg-surface-container-high enabled:cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed";

const Vaga: React.FC<{ titulo: string; vazio: string; projeto?: Projeto; children?: React.ReactNode }> = ({
  titulo,
  vazio,
  projeto,
  children,
}) => (
  <div className="rounded-lg border border-outline-variant bg-surface p-4 space-y-3">
    <h2 className="text-label-lg font-semibold text-on-surface-variant">{titulo}</h2>
    <p className={`text-body-md break-words ${projeto ? "text-on-surface font-medium" : "text-on-surface-variant"}`}>
      {projeto?.titulo ?? vazio}
    </p>
    {children}
  </div>
);

export const ProjetosPage: React.FC = () => {
  const { projetos, loading, error, mudarEstado, salvarRespostas, salvarDescoberta, removerDaFila, refetch } = useProjetos();
  const [params, setParams] = useSearchParams();
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const [remover, setRemover] = useState<Projeto | null>(null);
  /** Fase que acabou de começar: o guia dela abre já no título. */
  const [chegando, setChegando] = useState<"planejamento" | "execucao" | null>(null);

  const executar = async (acao: () => Promise<void>) => {
    setOcupado(true);
    setAviso(null);
    try {
      await acao();
    } catch (err) {
      setAviso(getErrorMessage(err) ?? "Não deu certo. Tente de novo.");
    } finally {
      setOcupado(false);
    }
  };
  const mover = (projeto: Projeto, destino: EstadoProjeto, ver?: "planejamento" | "execucao") =>
    executar(async () => {
      setChegando(ver ?? null);
      await mudarEstado(projeto, destino);
      if (ver) setParams({ ver }, { replace: true });
    });

  const planejando = projetoEm(projetos, "planejamento");
  const executando = projetoEm(projetos, "execucao");
  const hibernando = projetoEm(projetos, "hibernando");
  const arquivado = projetoEm(projetos, "arquivado");
  const publicados = projetos.filter((p) => p.estado === "publicado");
  const fila = filaOrdenada(projetos);
  const { proximo, substituto } = candidatosAoPlanejamento(projetos);

  const pedido = params.get("ver");
  const fase =
    pedido === "planejamento" && planejando
      ? "planejamento"
      : pedido === "execucao" && executando
        ? "execucao"
        : executando
          ? "execucao"
          : "planejamento";
  const aberto = fase === "execucao" ? executando : planejando;

  const irPara = (projeto: Projeto, destino: EstadoProjeto, texto: string, ver?: "execucao") => {
    const motivo = motivoBloqueio(projetos, projeto, destino);
    return (
      <div className="space-y-1">
        <button
          type="button"
          disabled={ocupado || Boolean(motivo)}
          onClick={() => void mover(projeto, destino, ver)}
          className={destino === "hibernando" ? botaoSecundario : botaoPrincipal}
        >
          {texto}
        </button>
        {motivo && <p className="text-body-sm text-on-surface-variant">{motivo}</p>}
      </div>
    );
  };

  return (
    <div className="space-y-6 pb-16">
      <div className="flex flex-wrap items-start justify-between gap-3 md:pr-14">
        <div>
        <h1 className="text-headline-lg-mobile md:text-headline-lg text-on-surface font-sans font-bold mb-1">
          Projetos
        </h1>
        <p className="text-body-md text-on-surface-variant">
          Um projeto por vez, da ideia até a publicação. A IA ensina o básico e você decide.
        </p>
        </div>
        <Link to="/projetos/conectar" className="hidden md:inline-flex items-center gap-2 min-h-[40px] px-4 rounded-lg border border-outline text-on-surface text-label-sm font-medium hover:bg-surface-container-high">
          <Plug size={16} aria-hidden="true" /> Conectar minha IA
        </Link>
      </div>

      <p className="md:hidden rounded-lg border border-outline-variant bg-surface-container p-5 text-body-md text-on-surface">
        O guia de projetos funciona no computador. No celular, você pode anotar novas{" "}
        <Link to="/ideias" className="font-semibold text-primary underline">ideias</Link>.
      </p>

      <div className="hidden md:block space-y-6">
        {loading ? (
          <div className="grid grid-cols-3 gap-4" aria-label="Carregando projetos">
            {[0, 1, 2].map((i) => <SkeletonLoader key={i} variant="card" lines={2} />)}
          </div>
        ) : error && projetos.length === 0 ? (
          <ErrorState error={error} onRetry={refetch} />
        ) : (
          <GridContainer className="space-y-6">
            {aviso && (
              <p role="alert" className="rounded-lg border border-error/30 bg-surface p-3 text-body-sm text-on-surface">
                {aviso}
              </p>
            )}

            <div className="grid gap-4 md:grid-cols-3">
              <Vaga titulo="Planejamento" vazio="Vaga livre" projeto={planejando}>
                {planejando && executando && (
                  <button type="button" className={botaoSecundario} aria-pressed={fase === "planejamento"}
                    onClick={() => { setChegando(null); setParams({ ver: "planejamento" }); }}>
                    {fase === "planejamento" ? "Aberto abaixo" : "Abrir guia"}
                  </button>
                )}
              </Vaga>
              <Vaga titulo="Execução" vazio="Vaga livre" projeto={executando}>
                {planejando && executando && (
                  <button type="button" className={botaoSecundario} aria-pressed={fase === "execucao"}
                    onClick={() => { setChegando(null); setParams({ ver: "execucao" }); }}>
                    {fase === "execucao" ? "Aberto abaixo" : "Abrir guia"}
                  </button>
                )}
              </Vaga>
              <Vaga titulo="Hibernando" vazio="Nenhum projeto em pausa" projeto={hibernando}>
                {hibernando && irPara(hibernando, "execucao", "Começar execução", "execucao")}
              </Vaga>
            </div>

            {aberto && (
              <GuiaProjeto
                key={`${aberto.id}-${fase}`}
                projeto={aberto}
                fase={fase}
                irAoAbrir={chegando === fase}
                onSalvar={salvarRespostas}
                onAtualizar={refetch}
                trabalhoAnterior={trabalhoAnterior(projetos, aberto.id)}
                onSalvarDescoberta={salvarDescoberta}
                acoesFinais={(respostas) =>
                  fase === "planejamento" ? (
                    <div className="flex flex-wrap items-start gap-3">
                      {irPara({ ...aberto, respostas }, "execucao", "Começar execução", "execucao")}
                      {irPara({ ...aberto, respostas }, "hibernando", "Hibernar por enquanto")}
                    </div>
                  ) : (
                    irPara({ ...aberto, respostas }, "publicado", "Marcar como publicado")
                  )
                }
              />
            )}

            <section aria-labelledby="fila-titulo" className="space-y-3">
              <h2 id="fila-titulo" className="text-title-lg font-semibold text-on-surface">Fila</h2>
              {fila.length === 0 ? (
                <div className="space-y-3">
                  <p className="text-body-md text-on-surface-variant">
                    A fila está vazia. Escolha uma ideia guardada e adicione à fila.
                  </p>
                  <Link to="/ideias" className="inline-flex items-center min-h-[40px] px-4 rounded-lg bg-primary text-on-primary text-label-sm font-medium hover:opacity-90">
                    Escolher uma ideia
                  </Link>
                </div>
              ) : (
                <>
                  <ol className="space-y-2">
                    {fila.map((p, i) => (
                      <li key={p.id} className="flex flex-wrap items-center gap-3 rounded-lg border border-outline-variant bg-surface px-4 py-3">
                        <span className="tabular-nums text-on-surface-variant">{i + 1}</span>
                        <span className="flex-1 min-w-0 break-words text-body-md text-on-surface">{p.titulo}</span>
                        <span className="text-label-sm text-on-surface-variant">
                          {p.fixa ? "Não pode esperar" : "Pode esperar"}
                        </span>
                        <button type="button" disabled={ocupado} onClick={() => setRemover(p)}
                          aria-label={`Tirar ${p.titulo} da fila`} className={botaoSecundario}>
                          Tirar
                        </button>
                      </li>
                    ))}
                  </ol>
                  {proximo ? (
                    <div className="flex flex-wrap items-center gap-3">
                      <button type="button" disabled={ocupado} className={botaoPrincipal}
                        onClick={() => void mover(proximo, "planejamento", "planejamento")}>
                        Planejar "{proximo.titulo}"
                      </button>
                      {substituto && (
                        <button type="button" disabled={ocupado} className={botaoSecundario}
                          onClick={() => void mover(substituto, "planejamento", "planejamento")}>
                          Atrasar e planejar "{substituto.titulo}"
                        </button>
                      )}
                    </div>
                  ) : (
                    <p className="text-body-sm text-on-surface-variant">
                      A próxima ideia entra quando a vaga de planejamento ficar livre.
                    </p>
                  )}
                </>
              )}
            </section>

            {arquivado && (
              <section aria-labelledby="arquivado-titulo" className="space-y-2">
                <h2 id="arquivado-titulo" className="flex items-center gap-2 text-title-lg font-semibold text-on-surface">
                  <Archive size={18} aria-hidden="true" /> Arquivado
                </h2>
                <p className="text-body-md text-on-surface">{arquivado.titulo}</p>
                {irPara(arquivado, "execucao", "Retomar projeto", "execucao")}
              </section>
            )}

            {publicados.length > 0 && (
              <section aria-labelledby="publicados-titulo" className="space-y-2">
                <h2 id="publicados-titulo" className="text-title-lg font-semibold text-on-surface">Publicados</h2>
                <ul className="space-y-2">
                  {publicados.map((p) => <ProjetoPublicado key={p.id} projeto={p} />)}
                </ul>
              </section>
            )}
          </GridContainer>
        )}
      </div>

      <ConfirmModal
        isOpen={Boolean(remover)}
        onClose={() => setRemover(null)}
        onConfirm={() => {
          if (remover) void executar(() => removerDaFila(remover.id));
        }}
        title="Tirar da fila?"
        message="A ideia continua guardada em Ideias. Se voltar, ela entra no fim da fila."
        confirmLabel="Tirar da fila"
        isDanger={false}
      />
    </div>
  );
};
