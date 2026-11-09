import { getErrorMessage } from "./errors";

type AuthContext = "login" | "signup" | "oauth";

/**
 * Converte erros do Supabase Auth (e falhas de rede) em mensagens amigáveis
 * no idioma atual. Se o erro não for reconhecido, devolve a mensagem original
 * (quando existir) ou um texto genérico.
 */
export function getAuthErrorMessage(
  err: unknown,
  language: string,
  context: AuthContext,
  provider?: string
): string {
  const en = language === "en";
  const raw = getErrorMessage(err) ?? "";
  const msg = raw.toLowerCase();

  if (
    typeof navigator !== "undefined" &&
    navigator.onLine === false
  ) {
    return en
      ? "You appear to be offline. Check your connection and try again."
      : "Você parece estar sem conexão. Verifique sua internet e tente novamente.";
  }

  if (
    msg.includes("failed to fetch") ||
    msg.includes("networkerror") ||
    msg.includes("network request failed") ||
    msg.includes("fetch failed") ||
    msg.includes("load failed")
  ) {
    return en
      ? "We couldn't reach the server. Please try again in a moment."
      : "Não conseguimos falar com o servidor. Tente novamente em instantes.";
  }

  if (msg.includes("invalid login credentials")) {
    return en
      ? "Incorrect email or password."
      : "E-mail ou senha incorretos.";
  }

  if (msg.includes("email not confirmed")) {
    return en
      ? "Please confirm your email before signing in. Check your inbox."
      : "Confirme seu e-mail antes de entrar. Verifique sua caixa de entrada.";
  }

  if (msg.includes("user already registered") || msg.includes("already been registered")) {
    return en
      ? "This email is already registered. Try signing in instead."
      : "Este e-mail já está cadastrado. Tente entrar na sua conta.";
  }

  if (msg.includes("rate limit") || msg.includes("too many requests") || msg.includes("over_email_send_rate_limit")) {
    return en
      ? "Too many attempts. Please wait a moment and try again."
      : "Muitas tentativas. Aguarde um instante e tente novamente.";
  }

  if (msg.includes("password should be at least") || msg.includes("weak password")) {
    return en
      ? "This password is too weak. Choose a stronger one."
      : "Esta senha é fraca demais. Escolha uma senha mais forte.";
  }

  if (msg.includes("unable to validate email") || msg.includes("invalid email")) {
    return en
      ? "Enter a valid email address."
      : "Informe um endereço de e-mail válido.";
  }

  if (msg.includes("provider is not enabled") || msg.includes("unsupported provider")) {
    return en
      ? `Sign-in with ${provider ?? "this provider"} is not available right now.`
      : `O login com ${provider ?? "este provedor"} não está disponível no momento.`;
  }

  if (raw) return raw;

  if (context === "oauth") {
    return en
      ? `Could not sign in with ${provider ?? "the provider"}. Please try again.`
      : `Erro ao entrar com o ${provider ?? "provedor"}. Tente novamente.`;
  }
  return en
    ? "Authentication failed. Please try again."
    : "Erro ao autenticar. Tente novamente.";
}
