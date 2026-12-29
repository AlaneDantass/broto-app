import { useEffect, useState } from "react";
import { FERRAMENTAS, type Ferramenta } from "../utils/guiaProjeto";
import { getErrorMessage } from "../utils/errors";
import { useApiTokens, type BrotoApiToken } from "./useApiTokens";

const nomeDa = (f: Ferramenta) => FERRAMENTAS.find((x) => x.id === f)?.nome ?? "IA";
const venceu = (t: BrotoApiToken) => Boolean(t.expira_em && Date.parse(t.expira_em) <= Date.now());

/**
 * Conexão de cada ferramenta com os projetos. O acesso vale para todos os projetos em andamento,
 * então quem diz se está conectado é a lista de acessos, pelo nome "Ferramenta: ...".
 */
export const useConexaoIA = (ferramenta?: Ferramenta) => {
  const { tokens, loading, error, createToken, revokeToken, refetch } = useApiTokens();
  /** Só existe nesta tela: depois de sair, não dá para ver o código de novo. */
  const [gerado, setGerado] = useState<{ ferramenta: Ferramenta; id: string; token: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const acessosDe = (f: Ferramenta) =>
    tokens.filter((t) => t.escopo === "projetos" && t.nome.startsWith(`${nomeDa(f)}:`));
  const acesso = ferramenta ? acessosDe(ferramenta)[0] : undefined;
  const vencido = Boolean(acesso && venceu(acesso));
  const esperando = Boolean(acesso && !vencido && !acesso.ultimo_uso_em);

  useEffect(() => {
    if (!esperando) return;
    const relogio = setInterval(() => void refetch(), 4_000);
    return () => clearInterval(relogio);
  }, [esperando, refetch]);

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

  const remover = async (f: Ferramenta) => {
    for (const antigo of acessosDe(f)) {
      if (!(await revokeToken(antigo.id))) throw new Error("Não consegui remover o acesso. Tente de novo.");
    }
    if (gerado?.ferramenta === f) setGerado(null);
  };

  return {
    acesso,
    vencido,
    /** Código recém-criado da ferramenta escolhida, enquanto o acesso dele existir. */
    codigo: gerado && gerado.ferramenta === ferramenta && gerado.id === acesso?.id ? gerado.token : null,
    outras: FERRAMENTAS.filter((f) => f.id !== ferramenta && acessosDe(f.id).some((t) => !venceu(t))),
    carregando: loading && tokens.length === 0,
    ocupado,
    erro: erro || error,
    gerar: (origem: string) =>
      tentar(async () => {
        if (!ferramenta) return;
        await remover(ferramenta);
        const novo = await createToken(`${nomeDa(ferramenta)}: ${origem}`, "projetos");
        setGerado({ ferramenta, ...novo });
      }),
    desconectar: (f: Ferramenta) => tentar(() => remover(f)),
  };
};
