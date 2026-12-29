import React, { useEffect, useRef, useState } from "react";
import { Loader2, Mic, Square } from "lucide-react";
import { chamarGuia } from "../utils/ajudaIA";
import { getErrorMessage } from "../utils/errors";
import { ouvir, temFalaAoVivo, type FalaAoVivo } from "../utils/falaAoVivo";
import { botaoSecundario } from "./botoesGuia";

const LIMITE_SEGUNDOS = 300;

/** Formatos que os navegadores gravam e o Gemini aceita. */
const FORMATOS = [
  ["audio/webm;codecs=opus", "audio/webm"],
  ["audio/ogg;codecs=opus", "audio/ogg"],
  ["audio/mp4", "audio/m4a"],
] as const;

const formatoSuportado = () =>
  typeof MediaRecorder !== "undefined" && navigator.mediaDevices
    ? FORMATOS.find(([gravacao]) => MediaRecorder.isTypeSupported(gravacao))
    : undefined;

const paraBase64 = (audio: Blob) =>
  new Promise<string>((resolve, reject) => {
    const leitor = new FileReader();
    leitor.onload = () => resolve(String(leitor.result).split(",")[1] ?? "");
    leitor.onerror = () => reject(new Error("Não consegui ler a gravação."));
    leitor.readAsDataURL(audio);
  });

const relogio = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

interface BotaoFalaProps {
  projetoId: string;
  desabilitado: boolean;
  onTexto: (texto: string) => void;
  /** Texto ouvido até agora, ainda não confirmado. Vazio quando termina. */
  onParcial: (texto: string) => void;
  /** Avisa quando há gravação ou transcrição em andamento. */
  onAtivo: (ativo: boolean) => void;
}

const BLOQUEADO =
  "O microfone está bloqueado aqui. Libere nas permissões do site ou abra o Broto em outro navegador. Você também pode escrever.";
const SEM_MICROFONE = "Não encontrei um microfone. Confira se ele está ligado.";

/**
 * Passa a fala para texto. Onde o navegador reconhece voz, o texto aparece ao vivo.
 * Nos outros, grava na memória e pede a transcrição ao parar.
 */
export const BotaoFala: React.FC<BotaoFalaProps> = ({ projetoId, desabilitado, onTexto, onParcial, onAtivo }) => {
  const [estado, setEstado] = useState<"parado" | "ouvindo" | "pedindo" | "gravando" | "transcrevendo">("parado");
  const [segundos, setSegundos] = useState(0);
  const [aviso, setAviso] = useState<{ texto: string; erro: boolean } | null>(null);
  /** Gravação que falhou ao transcrever, guardada para tentar de novo. */
  const [pendente, setPendente] = useState<Blob | null>(null);
  const [formato] = useState(formatoSuportado);
  const gravador = useRef<MediaRecorder | null>(null);
  const montado = useRef(true);
  const [aoVivo, setAoVivo] = useState(temFalaAoVivo);
  const fala = useRef<FalaAoVivo | null>(null);
  const ouvido = useRef("");
  const entregar = useRef(onTexto);

  useEffect(() => {
    entregar.current = onTexto;
  });

  const mudar = (novo: typeof estado) => {
    setEstado(novo);
    onAtivo(novo !== "parado");
  };

  useEffect(() => {
    montado.current = true;
    return () => {
      montado.current = false;
      fala.current?.cancelar();
      // Sair da tela no meio da fala não perde o que já virou texto.
      if (ouvido.current) entregar.current(ouvido.current);
      ouvido.current = "";
      gravador.current?.stream.getTracks().forEach((t) => t.stop());
    };
  }, []);

  useEffect(() => {
    if (estado !== "gravando" && estado !== "ouvindo") return;
    const inicio = Date.now();
    const id = setInterval(() => {
      const s = Math.floor((Date.now() - inicio) / 1000);
      setSegundos(s);
      if (estado === "gravando" && s >= LIMITE_SEGUNDOS && gravador.current?.state === "recording") gravador.current.stop();
    }, 250);
    return () => clearInterval(id);
  }, [estado]);

  if (!formato && !aoVivo) {
    return <p className="text-body-sm text-on-surface-variant">Este navegador não grava áudio. Você pode escrever.</p>;
  }

  const transcrever = async (audio: Blob) => {
    if (!formato) return;
    mudar("transcrevendo");
    setAviso(null);
    try {
      const { texto } = await chamarGuia<{ texto: string }>({
        acao: "transcrever",
        projeto_id: projetoId,
        audio: await paraBase64(audio),
        formato: formato[1],
      });
      if (!montado.current) return;
      setPendente(null);
      if (texto) onTexto(texto);
      setAviso(
        texto
          ? { texto: "Texto adicionado. Confira se ficou como você falou.", erro: false }
          : { texto: "Não ouvi nenhuma fala. Tente de novo mais perto do microfone.", erro: true }
      );
    } catch (err) {
      if (!montado.current) return;
      setPendente(audio);
      setAviso({ texto: getErrorMessage(err) ?? "Não consegui transcrever.", erro: true });
    } finally {
      if (montado.current) mudar("parado");
    }
  };

  const falar = () => {
    if (!aoVivo) return void gravar();
    setAviso(null);
    setPendente(null);
    setSegundos(0);
    ouvido.current = "";
    try {
      fala.current = ouvir(
        (texto) => {
          ouvido.current = texto;
          onParcial(texto);
        },
        (motivo, texto) => {
          fala.current = null;
          ouvido.current = "";
          onParcial("");
          if (texto) entregar.current(texto);
          mudar("parado");
          if (motivo === "bloqueado") setAviso({ texto: BLOQUEADO, erro: true });
          else if (motivo === "sem-microfone") setAviso({ texto: SEM_MICROFONE, erro: true });
          else if (motivo === "indisponivel") {
            setAoVivo(false);
            setAviso({
              texto: "O texto ao vivo parou de funcionar aqui. Clique em Falar para gravar e transcrever no fim.",
              erro: true,
            });
          } else if (texto) setAviso({ texto: "Texto adicionado. Confira se ficou como você falou.", erro: false });
          else setAviso({ texto: "Não ouvi nenhuma fala. Tente de novo mais perto do microfone.", erro: true });
        }
      );
      mudar("ouvindo");
    } catch {
      setAoVivo(false);
      void gravar();
    }
  };

  const gravar = async () => {
    if (!formato) return;
    mudar("pedindo");
    setAviso(null);
    setPendente(null);
    setSegundos(0);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!montado.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      const g = new MediaRecorder(stream, { mimeType: formato[0], audioBitsPerSecond: 32_000 });
      const pedacos: Blob[] = [];
      g.ondataavailable = (e) => pedacos.push(e.data);
      g.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        if (montado.current && gravador.current === g) void transcrever(new Blob(pedacos, { type: formato[1] }));
      };
      gravador.current = g;
      g.start();
      mudar("gravando");
    } catch (err) {
      if (!montado.current) return;
      mudar("parado");
      const negado = err instanceof DOMException && err.name === "NotAllowedError";
      setAviso({
        texto: negado ? BLOQUEADO : SEM_MICROFONE,
        erro: true,
      });
    }
  };

  const descartar = () => {
    fala.current?.cancelar();
    fala.current = null;
    ouvido.current = "";
    onParcial("");
    const g = gravador.current;
    // Sem o gravador atual, o fim da gravação não gera transcrição.
    gravador.current = null;
    g?.stop();
    mudar("parado");
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-3">
        {estado === "gravando" || estado === "ouvindo" ? (
          <>
            <button
              type="button"
              onClick={() => (estado === "ouvindo" ? fala.current?.parar() : gravador.current?.stop())}
              className={botaoSecundario}
            >
              <Square size={16} aria-hidden="true" />
              {estado === "ouvindo" ? "Parar" : "Parar e transcrever"}
            </button>
            <button type="button" onClick={descartar} className={botaoSecundario}>
              Descartar
            </button>
            <span role="timer" className="text-body-md font-medium tabular-nums text-on-surface">
              {estado === "ouvindo"
                ? `Ouvindo ${relogio(segundos)}`
                : `Gravando ${relogio(segundos)} de ${relogio(LIMITE_SEGUNDOS)}`}
            </span>
          </>
        ) : (
          <>
            <button
              type="button"
              disabled={desabilitado || estado !== "parado"}
              onClick={falar}
              className={botaoSecundario}
            >
              {estado === "parado" ? (
                <Mic size={16} aria-hidden="true" />
              ) : (
                <Loader2 size={16} className="animate-spin" aria-hidden="true" />
              )}
              {estado === "transcrevendo" ? "Transcrevendo…" : estado === "pedindo" ? "Abrindo o microfone…" : "Falar"}
            </button>
            {pendente && estado === "parado" && (
              <button
                type="button"
                disabled={desabilitado}
                onClick={() => void transcrever(pendente)}
                className={botaoSecundario}
              >
                Tentar transcrever de novo
              </button>
            )}
          </>
        )}
      </div>
      <p className="text-label-sm text-on-surface-variant">
        {aoVivo
          ? "Enquanto você fala, o navegador usa o serviço de voz dele para criar o texto. No Chrome, o áudio vai para o Google. O Broto não guarda o áudio."
          : "A gravação vai para o Google Gemini virar texto. O Broto não guarda o áudio."}
      </p>
      <p aria-live="polite" className={`text-body-sm ${aviso?.erro ? "text-error" : "text-on-surface-variant"}`}>
        {estado === "gravando" || estado === "ouvindo" ? (
          <span className="sr-only">Microfone ligado.</span>
        ) : (
          aviso?.texto
        )}
      </p>
    </div>
  );
};
