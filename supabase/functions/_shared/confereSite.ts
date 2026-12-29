/**
 * Confere os sites que a IA cita como parecidos com um palpite.
 * O endereço vem da IA, então pode estar errado: só vira link se a página abrir
 * e falar do nome citado.
 */
import { normalizar, type Palpite } from "./guiaProjeto.ts";

const MAX_HTML = 200_000;
const MAX_DESVIOS = 4;

/** Só domínio público com https. Endereço de rede interna ou IP é recusado. */
export function enderecoPublico(valor: string): URL | null {
  let url: URL;
  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(valor) ? valor : `https://${valor}`);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.port || url.username || url.password) return null;
  if (!/^([a-z0-9-]+\.)+[a-z]{2,}$/i.test(url.hostname)) return null;
  if (/\.(local|localhost|internal|intranet|lan|home|corp|test|arpa)$/i.test(url.hostname)) return null;
  return url;
}

/** O nome citado precisa aparecer na página, e ela não pode ser um domínio à venda. */
export function paginaFalaDe(nome: string, html: string): boolean {
  if (/domain (name )?(is |may be )?for sale|buy this domain|dom[ií]nio [àa] venda/i.test(html)) return false;
  const colado = (t: string) => normalizar(t).replace(/ /g, "");
  const alvo = colado(nome);
  return alvo.length >= 3 && colado(html).includes(alvo);
}

async function lerInicio(resposta: Response): Promise<string> {
  const leitor = resposta.body?.getReader();
  if (!leitor) return "";
  const decodificador = new TextDecoder();
  let html = "";
  while (html.length < MAX_HTML) {
    const { done, value } = await leitor.read();
    if (done) break;
    html += decodificador.decode(value, { stream: true });
  }
  await leitor.cancel().catch(() => {});
  return html;
}

async function confirmar(nome: string, endereco: string): Promise<string | undefined> {
  const signal = AbortSignal.timeout(6_000);
  let url = enderecoPublico(endereco);
  try {
    // Segue os desvios um a um, para conferir cada endereço antes de abrir.
    for (let i = 0; url && i <= MAX_DESVIOS; i++) {
      const r: Response = await fetch(url, {
        redirect: "manual",
        signal,
        headers: { Accept: "text/html", "User-Agent": "Mozilla/5.0 (compatible; LinkCheck/1.0)" },
      });
      const destino = r.status >= 300 && r.status < 400 ? r.headers.get("location") : null;
      if (destino) {
        await r.body?.cancel();
        url = enderecoPublico(new URL(destino, url).href);
        continue;
      }
      if (r.ok && paginaFalaDe(nome, await lerInicio(r))) return url.href;
      return undefined;
    }
  } catch {
    // Site fora do ar, lento ou que bloqueia robôs: fica sem link direto.
  }
  return undefined;
}

/** Sem confirmação, o palpite mantém só o nome, e a tela oferece uma busca. */
export const confirmarSites = (palpites: Palpite[]): Promise<Palpite[]> =>
  Promise.all(
    palpites.map(async (p) => {
      if (!p.referencia) return p;
      const { nome, parecido, endereco } = p.referencia;
      const certo = endereco ? await confirmar(nome, endereco) : undefined;
      return { ...p, referencia: { nome, parecido, ...(certo ? { endereco: certo } : {}) } };
    })
  );
