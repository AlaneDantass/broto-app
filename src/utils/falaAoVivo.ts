/**
 * Fala para texto em tempo real, com o reconhecimento de voz do navegador.
 * Existe no Chrome e no Edge. Sem ele, a tela grava e transcreve no fim.
 */
interface Reconhecedor {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: { results: ArrayLike<{ 0: { transcript: string } }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type JanelaComVoz = Window & {
  SpeechRecognition?: new () => Reconhecedor;
  webkitSpeechRecognition?: new () => Reconhecedor;
};

const classe = () => {
  const j = window as JanelaComVoz;
  return j.SpeechRecognition ?? j.webkitSpeechRecognition;
};

export const temFalaAoVivo = () => Boolean(classe());

export type FimDaFala = "parou" | "bloqueado" | "sem-microfone" | "indisponivel";

export interface FalaAoVivo {
  /** Espera a última frase e termina. */
  parar: () => void;
  /** Termina agora, sem chamar aoTerminar. */
  cancelar: () => void;
}

const juntar = (...partes: string[]) =>
  partes
    .map((p) => p.trim())
    .filter(Boolean)
    .join(" ");

export function ouvir(
  aoOuvir: (texto: string) => void,
  aoTerminar: (motivo: FimDaFala, texto: string) => void
): FalaAoVivo {
  const Classe = classe();
  if (!Classe) throw new Error("Reconhecimento de voz indisponível");
  let anteriores = "";
  let sessao = "";
  let motivo: FimDaFala | null = null;
  let cancelado = false;
  let inicio = 0;
  let quedas = 0;

  const r = new Classe();
  r.lang = "pt-BR";
  r.continuous = true;
  r.interimResults = true;
  r.onresult = (e) => {
    if (cancelado) return;
    quedas = 0;
    sessao = juntar(...Array.from(e.results, (x) => x[0].transcript));
    aoOuvir(juntar(anteriores, sessao));
  };
  r.onerror = ({ error }) => {
    // Silêncio não é erro: a escuta termina e recomeça em onend.
    if (error === "no-speech" || error === "aborted" || motivo) return;
    motivo =
      error === "not-allowed" ? "bloqueado" : error === "audio-capture" ? "sem-microfone" : "indisponivel";
  };
  r.onend = () => {
    if (cancelado) return;
    anteriores = juntar(anteriores, sessao);
    sessao = "";
    // O navegador encerra depois de uma pausa. Se cair várias vezes logo ao abrir, desiste.
    if (!motivo && Date.now() - inicio < 1000 && ++quedas >= 3) motivo = "indisponivel";
    if (motivo) aoTerminar(motivo, anteriores);
    else iniciar();
  };
  const iniciar = () => {
    inicio = Date.now();
    r.start();
  };
  iniciar();

  return {
    parar: () => {
      motivo ??= "parou";
      r.stop();
    },
    cancelar: () => {
      cancelado = true;
      r.abort();
    },
  };
}
