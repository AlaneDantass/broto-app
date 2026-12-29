import React, { useEffect, useRef, useState } from "react";
import { Check } from "lucide-react";
import {
  CRITERIOS_ESCOPO,
  aceitarSugestao,
  recusarSugestao,
  type Avaliacao,
  type Descoberta,
} from "../utils/guiaProjeto";
import type { Avanco } from "../utils/ajudaIA";
import { BarraGeracao } from "./BarraGeracao";
import { BotaoFala } from "./BotaoFala";
import { botaoPrincipal, botaoSecundario } from "./botoesGuia";

interface EscopoDetalhadoProps {
  projetoId: string;
  descoberta: Descoberta;
  /** Qual pedido está em andamento, ou null. */
  gerando: string | null;
  avanco: Avanco;
  onOrganizar: (texto: string) => void;
  onAvaliar: () => void;
  onUsar: () => void;
  onSeguir: () => void;
  onMudar: (nova: Descoberta) => void;
}

const lerTexto = (chave: string) => {
  try {
    return localStorage.getItem(chave);
  } catch {
    // Armazenamento bloqueado: vale o texto salvo no servidor.
    return null;
  }
};

const Lista: React.FC<{ titulo: string; itens: string[]; vazio: string }> = ({ titulo, itens, vazio }) => (
  <div className="space-y-1">
    <h5 className="font-semibold">{titulo}</h5>
    {itens.length ? (
      <ul className="list-disc pl-5 space-y-1">
        {itens.map((i) => (
          <li key={i}>{i}</li>
        ))}
      </ul>
    ) : (
      <p className="text-on-surface-variant">{vazio}</p>
    )}
  </div>
);

const Nota: React.FC<{ avaliacao: Avaliacao }> = ({ avaliacao }) => (
  <section aria-label="Avaliação do escopo" className="rounded-lg border border-outline-variant p-4 space-y-3">
    <p className="text-title-lg font-semibold tabular-nums">Nota {avaliacao.media.toLocaleString("pt-BR")} de 10</p>
    <p className="text-body-sm text-on-surface-variant">
      Avaliado por {avaliacao.modelo}, que viu só este escopo. A nota orienta, e você decide o que mudar.
    </p>
    <ul className="space-y-2">
      {CRITERIOS_ESCOPO.map(({ id, nome }) => {
        const c = avaliacao.criterios.find((x) => x.id === id);
        return (
          c && (
            <li key={id}>
              <span className="font-medium tabular-nums">
                {nome}: {c.nota}.
              </span>{" "}
              {c.motivo}
            </li>
          )
        );
      })}
    </ul>
    <Lista titulo="O que pode melhorar" itens={avaliacao.melhorias} vazio="Nenhuma mudança sugerida." />
  </section>
);

export const EscopoDetalhado: React.FC<EscopoDetalhadoProps> = ({
  projetoId,
  descoberta,
  gerando,
  avanco,
  onOrganizar,
  onAvaliar,
  onUsar,
  onSeguir,
  onMudar,
}) => {
  const chave = `broto:guia-escopo:${projetoId}`;
  const salvo = descoberta.texto ?? "";
  const [texto, setTexto] = useState(() => lerTexto(chave) ?? salvo);
  const { escopo, avaliacao, guia, escolhido } = descoberta;
  const [falando, setFalando] = useState(false);
  /** O que está sendo falado agora. Aparece no campo, mas só é salvo ao parar. */
  const [parcial, setParcial] = useState("");
  const campo = useRef<HTMLTextAreaElement>(null);
  const textoAtual = useRef(texto);
  const ocupado = gerando !== null || falando;
  const guiaDoEscopo = Boolean(guia) && escolhido === undefined;

  const escrever = (valor: string) => {
    textoAtual.current = valor;
    setTexto(valor);
    try {
      localStorage.setItem(chave, valor);
    } catch {
      // Sem armazenamento local, o texto vai para o servidor ao organizar.
    }
  };

  useEffect(() => {
    // O campo acompanha a fala.
    if (parcial && campo.current) campo.current.scrollTop = campo.current.scrollHeight;
  }, [parcial]);

  const somar = (base: string, fala: string) => `${base.trimEnd()}\n${fala}`.trim().slice(0, 6000);

  const aceitar = (i: number) => {
    const s = escopo?.sugestoes[i];
    if (!s) return;
    // O texto na tela recebe a mesma linha que vai para o texto salvo.
    escrever(`${texto}\nTambém quero: ${s.nome}. ${s.descricao}`.trim());
    onMudar(aceitarSugestao(descoberta, i));
  };

  return (
    <div className="space-y-5 text-body-md text-on-surface">
      <div className="space-y-2">
        <label htmlFor="escopo-texto" className="block text-label-lg font-medium">
          Escreva ou fale tudo o que você pensou
        </label>
        <p id="escopo-texto-dica" className="text-body-sm text-on-surface-variant">
          Pode ser fora de ordem e incompleto. A IA organiza e não inventa funcionalidades.
        </p>
        <textarea
          id="escopo-texto"
          aria-describedby="escopo-texto-dica"
          rows={8}
          maxLength={6000}
          ref={campo}
          readOnly={falando}
          value={parcial ? somar(texto, parcial) : texto}
          onChange={(e) => escrever(e.target.value)}
          className="w-full rounded-lg border border-outline bg-surface-container-lowest px-3 py-2 text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
        />
        <BotaoFala
          projetoId={projetoId}
          desabilitado={gerando !== null}
          onAtivo={setFalando}
          onParcial={setParcial}
          onTexto={(fala) => escrever(somar(textoAtual.current, fala))}
        />
        {gerando === "escopo" ? (
          <BarraGeracao titulo="Organizando seu escopo" avanco={avanco} />
        ) : (
          <button
            type="button"
            disabled={ocupado || texto.trim().length < 20}
            onClick={() => onOrganizar(texto)}
            className={escopo ? botaoSecundario : botaoPrincipal}
          >
            {escopo ? "Organizar de novo" : "Organizar em escopo"}
          </button>
        )}
      </div>

      {escopo && (
        <section aria-label="Seu escopo" className="space-y-4 border-t border-outline-variant pt-5">
          <h4 className="text-title-md font-semibold">Seu escopo</h4>
          <p>{escopo.resumo}</p>
          <p><span className="font-semibold">Problema:</span> {escopo.problema || "Você ainda não disse."}</p>
          <p><span className="font-semibold">Para quem:</span> {escopo.publico || "Você ainda não disse."}</p>

          <div className="space-y-2">
            <h5 className="font-semibold">Funcionalidades</h5>
            {escopo.funcionalidades.length ? (
              <ul className="space-y-3">
                {escopo.funcionalidades.map((f) => (
                  <li key={`${f.nome}-${f.trecho}`}>
                    <p><span className="font-medium">{f.nome}:</span> {f.descricao}</p>
                    <p className="text-body-sm text-on-surface-variant">Você escreveu: "{f.trecho}"</p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-on-surface-variant">
                Não achei funcionalidades no seu texto. Conte o que a pessoa vai fazer no projeto.
              </p>
            )}
          </div>

          <Lista titulo="Fica de fora" itens={escopo.fora} vazio="Você ainda não disse." />
          <Lista titulo="Falta decidir" itens={escopo.decidir} vazio="Nada pendente." />

          {escopo.sugestoes.length > 0 && (
            <div className="space-y-2">
              <h5 className="font-semibold">Sugestões da IA</h5>
              <p className="text-body-sm text-on-surface-variant">Só entram no escopo se você aceitar.</p>
              <ul className="space-y-3">
                {escopo.sugestoes.map((s, i) => (
                  <li key={s.nome} className="rounded-lg border border-outline-variant p-3 space-y-2">
                    <p><span className="font-medium">{s.nome}:</span> {s.descricao}</p>
                    <p className="text-body-sm text-on-surface-variant">{s.motivo}</p>
                    <div className="flex flex-wrap gap-2">
                      <button type="button" disabled={ocupado} onClick={() => aceitar(i)}
                        aria-label={`Aceitar ${s.nome}`} className={botaoSecundario}>
                        Aceitar
                      </button>
                      <button type="button" disabled={ocupado} onClick={() => onMudar(recusarSugestao(descoberta, i))}
                        aria-label={`Recusar ${s.nome}`} className={botaoSecundario}>
                        Recusar
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {avaliacao && <Nota avaliacao={avaliacao} />}

          {texto.trim() !== salvo.trim() && (
            <p className="text-body-sm text-on-surface-variant">
              Você mudou o texto. Clique em "Organizar de novo" para atualizar o escopo.
            </p>
          )}

          {gerando === "guia" || gerando === "avaliar" ? (
            <BarraGeracao titulo={gerando === "guia" ? "Montando seu guia" : "Avaliando o escopo"} avanco={avanco} />
          ) : (
            <div className="flex flex-wrap gap-3">
              {guiaDoEscopo && (
                <button type="button" disabled={ocupado} onClick={onSeguir} className={botaoPrincipal}>
                  <Check size={16} aria-hidden="true" />
                  Seguir com o guia atual
                </button>
              )}
              <button
                type="button"
                disabled={ocupado || !escopo.funcionalidades.length}
                onClick={onUsar}
                className={guiaDoEscopo ? botaoSecundario : botaoPrincipal}
              >
                {guiaDoEscopo ? "Montar outro guia" : "Usar este escopo"}
              </button>
              <button
                type="button"
                disabled={ocupado || !escopo.funcionalidades.length}
                onClick={onAvaliar}
                className={botaoSecundario}
              >
                {avaliacao ? "Avaliar de novo" : "Avaliar escopo"}
              </button>
            </div>
          )}
        </section>
      )}
    </div>
  );
};
