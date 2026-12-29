import React, { useEffect, useRef, useState } from "react";
import { Check, ExternalLink, Sparkles } from "lucide-react";
import { ConfirmModal } from "./ConfirmModal";
import { EscopoDetalhado } from "./EscopoDetalhado";
import { botaoPrincipal, botaoSecundario } from "./botoesGuia";
import { BarraGeracao } from "./BarraGeracao";
import { chamarGuia, type Avanco, type PedidoGuia } from "../utils/ajudaIA";
import type { CampoGuia, Descoberta, GuiaIniciante, PerguntaIdeia, SiteParecido } from "../utils/guiaProjeto";
import { getErrorMessage } from "../utils/errors";

export const AvisoIA: React.FC = () => (
  <p className="text-label-sm text-on-surface-variant">
    Os botões de IA enviam ao Google Gemini o título, a ideia e o que você escreve neste projeto. No plano grátis,
    o Google pode usar esse texto para melhorar os produtos dele. Não escreva dados pessoais. Para maiores de 18
    anos.
  </p>
);

const NAO_SEI = "Não sei";
const OUTRA = "Outra resposta";

interface PerguntasProps {
  perguntas: PerguntaIdeia[];
  /** Progresso, enquanto os palpites são gerados. */
  avanco: Avanco | null;
  ocupado: boolean;
  onEnviar: (respostas: string[]) => void;
}

const Perguntas: React.FC<PerguntasProps> = ({ perguntas, avanco, ocupado, onEnviar }) => {
  const [escolhas, setEscolhas] = useState<string[]>(() => perguntas.map(() => ""));
  const [outras, setOutras] = useState<string[]>(() => perguntas.map(() => ""));
  const trocar = (lista: string[], i: number, valor: string) => lista.map((v, j) => (j === i ? valor : v));

  return (
    <div className="space-y-5">
      {perguntas.map((p, i) => (
        <fieldset key={p.pergunta} className="space-y-2">
          <legend className="text-label-lg font-medium text-on-surface mb-2">{p.pergunta}</legend>
          <div className="flex flex-wrap gap-2">
            {[...p.opcoes, NAO_SEI, OUTRA].map((o) => (
              <label
                key={o}
                className={`inline-flex items-center gap-2 min-h-[42px] rounded-lg border px-3 py-2 text-body-md text-on-surface cursor-pointer hover:bg-surface-container-high ${
                  escolhas[i] === o ? "border-primary bg-surface-container" : "border-outline-variant"
                }`}
              >
                <input
                  type="radio"
                  name={`pergunta-${i}`}
                  checked={escolhas[i] === o}
                  onChange={() => setEscolhas(trocar(escolhas, i, o))}
                  className="h-4 w-4 flex-shrink-0 accent-primary"
                />
                {o}
              </label>
            ))}
          </div>
          {escolhas[i] === OUTRA && (
            <input
              type="text"
              maxLength={300}
              aria-label={`Sua resposta para: ${p.pergunta}`}
              value={outras[i]}
              onChange={(e) => setOutras(trocar(outras, i, e.target.value))}
              className="w-full rounded-lg border border-outline bg-surface-container-lowest px-3 py-2 text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
            />
          )}
        </fieldset>
      ))}
      {avanco ? (
        <BarraGeracao titulo="Pensando nos palpites" avanco={avanco} />
      ) : (
        <button
          type="button"
          disabled={ocupado}
          onClick={() => onEnviar(escolhas.map((e, i) => (e === OUTRA ? outras[i] : e)))}
          className={botaoPrincipal}
        >
          Ver palpites
        </button>
      )}
      <p className="text-body-sm text-on-surface-variant">Pode deixar em branco o que você não souber.</p>
    </div>
  );
};

/** Sem endereço confirmado, o link abre uma busca pelo nome. */
const Parecido: React.FC<{ site: SiteParecido }> = ({ site }) => (
  <div className="text-body-md text-on-surface">
    <p>
      <span className="font-medium">Parecido com {site.nome}:</span> {site.parecido}
    </p>
    <a
      href={site.endereco ?? `https://www.google.com/search?q=${encodeURIComponent(site.nome)}`}
      target="_blank"
      rel="noopener noreferrer"
      className="relative inline-flex items-center gap-1.5 min-h-[42px] font-medium text-primary underline"
    >
      <ExternalLink size={16} aria-hidden="true" />
      {site.endereco ? `Ver ${site.nome}` : `Buscar ${site.nome} no Google`}
      <span className="sr-only">(abre em outra aba)</span>
    </a>
  </div>
);

/** Aparece junto do botão que falhou e entra na tela se estiver fora dela. */
const Falha: React.FC<{ texto: string }> = ({ texto }) => {
  const aviso = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    // Com chaves: no Chrome novo, scrollIntoView devolve uma promessa, que o React não pode receber.
    aviso.current?.scrollIntoView({ block: "nearest" });
  }, []);
  return (
    <p ref={aviso} role="alert" className="scroll-my-6 text-body-sm text-error">
      {texto}
    </p>
  );
};

const INICIO: Avanco = { percentual: 5, etapa: "Esperando a IA começar" };

interface PalpitesEtapaProps {
  projetoId: string;
  titulo: string;
  descoberta: Descoberta;
  onAtualizar: () => Promise<void>;
  onMudar: (nova: Descoberta) => Promise<void>;
  /** O guia está salvo. `novo` é false ao seguir com o que já existia. */
  onGuiaPronto: (novo: boolean, doEscopo: boolean) => void;
  onPalpitesNovos: () => void;
  onPerguntasNovas: () => void;
  onPular: () => void;
}

export const PalpitesEtapa: React.FC<PalpitesEtapaProps> = ({
  projetoId,
  titulo,
  descoberta,
  onAtualizar,
  onMudar,
  onGuiaPronto,
  onPalpitesNovos,
  onPerguntasNovas,
  onPular,
}) => {
  const { rodadas = [], palpites, escolhido, guia, escopo } = descoberta;
  const [caminho, setCaminho] = useState<"perguntas" | "escopo">(
    escopo && escolhido === undefined ? "escopo" : "perguntas"
  );
  const [gerando, setGerando] = useState<string | null>(null);
  const [avanco, setAvanco] = useState<Avanco>(INICIO);
  const [erro, setErro] = useState<{ nome: string; texto: string } | null>(null);
  const [voltou, setVoltou] = useState(false);
  const [trocar, setTrocar] = useState<(() => void) | null>(null);

  const ultima = rodadas.at(-1);
  const respondendo = Boolean(ultima && !ultima.respostas) && !voltou;
  const ocupado = gerando !== null;

  const executar = async (nome: string, acao: () => Promise<unknown>, depois?: () => void) => {
    setGerando(nome);
    setAvanco(INICIO);
    setErro(null);
    try {
      await acao();
      depois?.();
    } catch (err) {
      setErro({ nome, texto: getErrorMessage(err) ?? "A IA não respondeu. Tente de novo." });
    } finally {
      setGerando(null);
    }
  };
  const gerar = (nome: string, pedido: PedidoGuia, depois?: () => void) =>
    executar(
      nome,
      async () => {
        await chamarGuia(pedido, setAvanco);
        await onAtualizar();
      },
      depois
    );

  /** Com um guia pronto, trocar apaga esse guia: confirma antes. */
  const confirmando = (acao: () => void) => {
    if (guia) setTrocar(() => acao);
    else acao();
  };

  const perguntar = () =>
    void gerar("perguntas", { acao: "perguntas", projeto_id: projetoId }, () => {
      setVoltou(false);
      onPerguntasNovas();
    });
  const palpitar = (respostas: string[]) =>
    confirmando(() => void gerar("palpites", { acao: "palpites", projeto_id: projetoId, respostas }, onPalpitesNovos));
  const montarGuia = (palpite?: number) =>
    confirmando(
      () =>
        void gerar(
          palpite === undefined ? "guia" : `guia-${palpite}`,
          { acao: "guia", projeto_id: projetoId, palpite },
          () => onGuiaPronto(true, palpite === undefined)
        )
    );

  return (
    <div className="space-y-5">
      <AvisoIA />

      <div role="group" aria-label="Como descobrir o projeto" className="flex flex-wrap gap-2">
        {(
          [
            ["perguntas", "Responder perguntas"],
            ["escopo", "Detalhar escopo"],
          ] as const
        ).map(([id, nome]) => (
          <button
            key={id}
            type="button"
            aria-pressed={caminho === id}
            disabled={ocupado}
            onClick={() => setCaminho(id)}
            className={`min-h-[42px] px-4 rounded-lg border text-label-lg font-medium enabled:cursor-pointer disabled:cursor-not-allowed ${
              caminho === id
                ? "border-primary bg-surface-container text-on-surface"
                : "border-outline-variant text-on-surface enabled:hover:bg-surface-container-high"
            }`}
          >
            {nome}
          </button>
        ))}
      </div>

      {caminho === "escopo" ? (
        <EscopoDetalhado
          projetoId={projetoId}
          descoberta={descoberta}
          gerando={gerando}
          avanco={avanco}
          onOrganizar={(texto) => void gerar("escopo", { acao: "escopo", projeto_id: projetoId, texto })}
          onAvaliar={() => void gerar("avaliar", { acao: "avaliar", projeto_id: projetoId })}
          onUsar={() => montarGuia()}
          onSeguir={() => onGuiaPronto(false, true)}
          onMudar={(nova) => void executar("salvar", () => onMudar(nova))}
        />
      ) : respondendo && ultima ? (
        <div className="space-y-4">
          {rodadas.length > 1 && (
            <p className="text-body-sm text-on-surface-variant">Rodada {rodadas.length} de perguntas</p>
          )}
          <Perguntas
            key={rodadas.length}
            perguntas={ultima.perguntas}
            avanco={gerando === "palpites" ? avanco : null}
            ocupado={ocupado}
            onEnviar={palpitar}
          />
          {palpites && (
            <button type="button" disabled={ocupado} onClick={() => setVoltou(true)} className={botaoSecundario}>
              Voltar aos palpites
            </button>
          )}
        </div>
      ) : palpites ? (
        <div className="space-y-4">
          <p className="text-body-md font-medium text-on-surface">Qual destes parece mais com a sua ideia?</p>
          <ul className="space-y-3">
            {palpites.map((p, i) => {
              const atual = i === escolhido;
              return (
                <li
                  key={p.titulo}
                  className={`rounded-lg border p-4 space-y-2 ${atual ? "border-primary bg-surface-container" : "border-outline-variant"}`}
                >
                  <h4 className="text-title-sm font-semibold text-on-surface">{p.titulo}</h4>
                  <p className="text-body-md text-on-surface">{p.resumo}</p>
                  <p className="text-body-sm text-on-surface-variant">{p.area}</p>
                  {p.referencia && <Parecido site={p.referencia} />}
                  {atual && guia ? (
                    <button type="button" disabled={ocupado} onClick={() => onGuiaPronto(false, false)} className={botaoPrincipal}>
                      <Check size={16} aria-hidden="true" />
                      Seguir com este
                    </button>
                  ) : gerando === `guia-${i}` ? (
                    <BarraGeracao titulo="Montando seu guia" avanco={avanco} />
                  ) : (
                    <button
                      type="button"
                      disabled={ocupado}
                      onClick={() => montarGuia(i)}
                      aria-label={`É este: ${p.titulo}`}
                      className={botaoSecundario}
                    >
                      É este
                    </button>
                  )}
                  {erro?.nome === `guia-${i}` && <Falha texto={erro.texto} />}
                </li>
              );
            })}
          </ul>
          <div className="space-y-1">
            {gerando === "perguntas" ? (
              <BarraGeracao titulo="Criando perguntas" avanco={avanco} />
            ) : (
              <button
                type="button"
                disabled={ocupado}
                onClick={() => (ultima && !ultima.respostas ? setVoltou(false) : perguntar())}
                className={botaoSecundario}
              >
                Tentar outros palpites
              </button>
            )}
            <p className="text-body-sm text-on-surface-variant">
              Você responde a mais 3 perguntas, e a IA chega mais perto da sua ideia.
            </p>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <p className="text-body-md text-on-surface">
            A IA faz 3 perguntas rápidas sobre "{titulo}" e depois dá palpites do que isso pode ser.
          </p>
          {ocupado ? (
            <BarraGeracao
              titulo={gerando === "perguntas" ? "Criando perguntas" : "Pensando nos palpites"}
              avanco={avanco}
            />
          ) : (
            <div className="flex flex-wrap gap-3">
              <button type="button" onClick={perguntar} className={botaoPrincipal}>
                <Sparkles size={16} aria-hidden="true" />
                Começar perguntas
              </button>
              <button type="button" onClick={() => palpitar([])} className={botaoSecundario}>
                Ir direto aos palpites
              </button>
              <button type="button" onClick={onPular} className={botaoSecundario}>
                Seguir sem o guia
              </button>
            </div>
          )}
        </div>
      )}

      {erro && !erro.nome.startsWith("guia-") && <Falha texto={erro.texto} />}

      <ConfirmModal
        isOpen={Boolean(trocar)}
        onClose={() => setTrocar(null)}
        onConfirm={() => trocar?.()}
        title="Trocar o guia?"
        message="O guia atual e as escolhas de tecnologia serão substituídos. Os outros textos ficam para você revisar."
        confirmLabel="Trocar o guia"
        isDanger={false}
      />
    </div>
  );
};

const dias = ({ min, max }: { min: number; max: number }) =>
  min === max ? `${min} ${min === 1 ? "dia" : "dias"}` : `${min} a ${max} dias`;

interface GuiaIniciantePainelProps {
  guia: GuiaIniciante;
  /** Respostas da etapa Arquitetura, para dizer o que a pessoa usou. */
  escolhas?: Record<string, string>;
}

export const GuiaIniciantePainel: React.FC<GuiaIniciantePainelProps> = ({ guia, escolhas = {} }) => {
  const usadas = guia.escolhas.map((_, i) => escolhas[`escolha_${i}`]?.trim()).filter(Boolean);
  return (
  <div className="space-y-6 text-body-md text-on-surface">
    <section className="space-y-3">
      <h4 className="text-title-md font-semibold">{guia.tipo}</h4>
      <p className="text-body-sm text-on-surface-variant">
        Se alguém perguntar sobre o projeto, você pode responder assim. Troque pelas suas palavras.
      </p>
      <dl className="space-y-3">
        {[
          ["Que projeto é esse?", guia.explicar.que_projeto],
          ["Como ele funciona?", guia.explicar.como_funciona],
          [
            "O que você usou?",
            usadas.length ? usadas.join(", ") : "Você decide isso na etapa Arquitetura. Sua escolha aparece aqui.",
          ],
        ].map(([pergunta, resposta]) => (
          <div key={pergunta}>
            <dt className="font-medium">{pergunta}</dt>
            <dd>{resposta}</dd>
          </div>
        ))}
      </dl>
    </section>

    <section className="space-y-2">
      <h4 className="text-title-md font-semibold">O que acontece por dentro</h4>
      <ol className="list-decimal pl-5 space-y-1">
        {guia.passos.map((passo) => (
          <li key={passo}>{passo}</li>
        ))}
      </ol>
    </section>

    <section className="space-y-4">
      <h4 className="text-title-md font-semibold">O que você precisa conhecer</h4>
      {guia.partes.map((parte, i) => (
        <div key={parte.nome} className="rounded-lg border border-outline-variant p-4 space-y-4">
          <div className="space-y-1">
            <h5 className="text-title-sm font-semibold">
              Parte {i + 1}: {parte.nome}
            </h5>
            <p>{parte.o_que_e}</p>
            <p><span className="font-medium">O que muda por ter esta parte:</span> {parte.diferenca}</p>
          </div>
          <ul className="space-y-4">
            {parte.conceitos.map((c) => (
              <li key={c.nome} className="space-y-1">
                <h6 className="font-semibold">{c.nome}</h6>
                <p>{c.o_que_e}</p>
                <p><span className="font-medium">No seu projeto:</span> {c.por_que}</p>
                <p><span className="font-medium">O mínimo para começar:</span> {c.minimo}</p>
                <p className="text-body-sm text-on-surface-variant">Pesquise por: {c.busca}</p>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>

    <section className="space-y-2">
      <h4 className="text-title-md font-semibold">Tempo e requisitos</h4>
      <p className="text-body-sm text-on-surface-variant">
        Estimativas da IA para a primeira versão, contando o estudo. Elas podem errar.
      </p>
      <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
        {[
          ["Dedicação integral (6 h por dia)", dias(guia.tempo.integral)],
          ["Dedicação normal (1 h por dia)", dias(guia.tempo.normal)],
          ["Memória RAM", guia.requisitos.ram],
          ["Espaço em disco", guia.requisitos.espaco],
          ["Materiais", guia.requisitos.materiais.join(", ") || "Só o computador"],
        ].map(([termo, valor]) => (
          <div key={termo}>
            <dt className="text-body-sm text-on-surface-variant">{termo}</dt>
            <dd className="font-medium">{valor}</dd>
          </div>
        ))}
      </dl>
    </section>

    <section className="space-y-2">
      <h4 className="text-title-md font-semibold">Para experimentar agora</h4>
      <p>{guia.primeiro_passo}</p>
    </section>
  </div>
);
};

interface EscolhaCampoProps {
  id: string;
  campo: CampoGuia;
  valor: string;
  onEscolher: (nome: string) => void;
}

export const EscolhaCampo: React.FC<EscolhaCampoProps> = ({ id, campo, valor, onEscolher }) => {
  const daLista = Boolean(campo.opcoes?.some((o) => o.nome === valor));
  const [escrevendo, setEscrevendo] = useState(false);
  const outra = escrevendo || Boolean(valor && !daLista);
  return (
  <fieldset className="space-y-2">
    <legend className="text-label-lg font-medium text-on-surface mb-2">{campo.pergunta}</legend>
    {campo.opcoes?.map((o) => (
      <label
        key={o.nome}
        className={`flex gap-3 rounded-lg border p-3 cursor-pointer hover:bg-surface-container-high ${
          !outra && valor === o.nome ? "border-primary bg-surface-container" : "border-outline-variant"
        }`}
      >
        <input
          type="radio"
          name={id}
          value={o.nome}
          checked={!outra && valor === o.nome}
          onChange={() => {
            setEscrevendo(false);
            onEscolher(o.nome);
          }}
          className="mt-1 h-4 w-4 flex-shrink-0 accent-primary"
        />
        <span className="space-y-1 text-body-sm text-on-surface">
          <span className="block text-body-md font-medium">{o.nome}</span>
          <span className="block"><span className="font-medium">Vantagem:</span> {o.vantagem}</span>
          <span className="block"><span className="font-medium">Dificuldade:</span> {o.dificuldade}</span>
        </span>
      </label>
    ))}
    <label
      className={`flex gap-3 rounded-lg border p-3 text-body-md font-medium text-on-surface cursor-pointer hover:bg-surface-container-high ${
        outra ? "border-primary bg-surface-container" : "border-outline-variant"
      }`}
    >
      <input
        type="radio"
        name={id}
        checked={outra}
        onChange={() => {
          setEscrevendo(true);
          onEscolher("");
        }}
        className="mt-1 h-4 w-4 flex-shrink-0 accent-primary"
      />
      Outra
    </label>
    {outra && (
      <input
        type="text"
        maxLength={200}
        aria-label={`Sua escolha para: ${campo.pergunta}`}
        value={valor}
        onChange={(e) => {
          setEscrevendo(true);
          onEscolher(e.target.value);
        }}
        className="w-full rounded-lg border border-outline bg-surface-container-lowest px-3 py-2 text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
      />
    )}
  </fieldset>
  );
};
