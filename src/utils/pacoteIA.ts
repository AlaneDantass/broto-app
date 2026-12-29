import type { Ferramenta } from "../../supabase/functions/_shared/guiaProjeto.ts";

/** De onde o Claude Code instala o pacote: dono/repositório, endereço ou pasta. Vazio enquanto não há pacote publicado. */
export const PACOTE_IA = (import.meta.env.VITE_PACOTE_IA || "").trim();

/** Com o pacote, a pessoa instala, conecta e começa por ele. A conexão manual nem aparece. */
export const temPacote = (ferramenta?: Ferramenta) => ferramenta === "claude" && Boolean(PACOTE_IA);

export const COMANDO_CONTINUAR = "/broto:continuar";
