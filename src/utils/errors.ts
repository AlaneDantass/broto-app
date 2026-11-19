/**
 * Extrai a mensagem de um erro independente do formato: instâncias de Error
 * (inclusive PostgrestError) e também objetos simples `{ message: "..." }`,
 * formato usado pelo supabase-js para falhas de rede/fetch.
 */
export function getErrorMessage(err: unknown): string | undefined {
  if (err instanceof Error) return err.message;
  if (
    err &&
    typeof err === "object" &&
    "message" in err &&
    typeof (err as { message: unknown }).message === "string"
  ) {
    return (err as { message: string }).message;
  }
  return undefined;
}

export interface FriendlyErrorInfo {
  title: string;
  message: string;
  isOffline: boolean;
}

/**
 * Traduz erros técnicos de rede, timeout, permissão ou servidor
 * para mensagens claras, calmas e acionáveis.
 */
export function formatFriendlyError(
  err: unknown,
  language: string = "pt"
): FriendlyErrorInfo {
  const isEn = language === "en";
  const raw = (getErrorMessage(err) || (typeof err === "string" ? err : "")).toLowerCase();
  const offline = typeof navigator !== "undefined" && navigator.onLine === false;

  if (
    offline ||
    raw.includes("failed to fetch") ||
    raw.includes("networkerror") ||
    raw.includes("network request failed") ||
    raw.includes("load failed") ||
    raw.includes("fetch")
  ) {
    return {
      isOffline: true,
      title: isEn ? "No internet connection" : "Sem conexão com a internet",
      message: isEn
        ? "We couldn't reach the server. Check your connection and try again."
        : "Não foi possível conectar ao servidor. Verifique sua internet e tente novamente.",
    };
  }

  if (raw.includes("timeout") || raw.includes("timed out") || raw.includes("aborted")) {
    return {
      isOffline: false,
      title: isEn ? "The request took too long" : "O carregamento demorou mais que o esperado",
      message: isEn
        ? "The server took a little longer to respond. Please try again in a moment."
        : "O servidor demorou para responder. Tente novamente em alguns instantes.",
    };
  }

  if (
    raw.includes("jwt") ||
    raw.includes("unauthorized") ||
    raw.includes("permission denied") ||
    raw.includes("row-level security") ||
    raw.includes("401") ||
    raw.includes("403")
  ) {
    return {
      isOffline: false,
      title: isEn ? "Session or permission issue" : "Sessão ou permissão expirada",
      message: isEn
        ? "Your session may have expired. Refresh the page or sign in again."
        : "Sua sessão pode ter expirado. Atualize a página ou entre novamente na sua conta.",
    };
  }

  if (raw.includes("500") || raw.includes("502") || raw.includes("503") || raw.includes("504")) {
    return {
      isOffline: false,
      title: isEn ? "Temporary service instability" : "Instabilidade temporária no serviço",
      message: isEn
        ? "Our servers are temporarily busy. Please try again in a few seconds."
        : "Nossos servidores estão passando por uma instabilidade momentânea. Tente novamente em instantes.",
    };
  }

  return {
    isOffline: false,
    title: isEn ? "Something didn't work as expected" : "Algo não saiu como esperado",
    message: isEn
      ? "We couldn't complete this action right now. Please try again."
      : "Não foi possível concluir esta ação agora. Tente novamente em seguida.",
  };
}
