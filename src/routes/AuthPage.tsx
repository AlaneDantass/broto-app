import React, { useId, useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { Eye, EyeOff } from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import { Logo } from "../components/Logo";
import { AuthVideoBackground } from "../components/AuthVideoBackground";
import { PasswordCreator, isPasswordValid } from "../components/PasswordCreator";
import { useLanguage } from "../contexts/LanguageContext";
import { getAuthErrorMessage } from "../utils/authErrors";

type AuthMode = "login" | "signup";

export const AuthPage: React.FC = () => {
  const { t, language } = useLanguage();
  const [mode, setMode] = useState<AuthMode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [isEmailSent, setIsEmailSent] = useState(false);
  const { signIn, signUp, signInWithOAuth } = useAuth();
  const navigate = useNavigate();

  const emailId = useId();
  const loginPasswordId = useId();
  const confirmPasswordId = useId();
  const formErrorId = useId();

  const handleOAuth = async (provider: "google" | "github") => {
    setError("");
    setLoading(true);
    try {
      await signInWithOAuth(provider);
    } catch (err) {
      console.error(`Erro ao entrar com o ${provider}:`, err);
      setError(getAuthErrorMessage(err, language, "oauth", provider));
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      if (mode === "login") {
        await signIn(email, password);
        navigate("/");
      } else {
        if (!isPasswordValid(password)) {
          setError(
            language === "en"
              ? "Your password doesn't meet all the requirements yet."
              : "Sua senha ainda não atende a todos os requisitos."
          );
          setLoading(false);
          return;
        }
        if (password !== confirmPassword) {
          setError(
            language === "en"
              ? "Passwords do not match."
              : "As senhas não conferem."
          );
          setLoading(false);
          return;
        }
        await signUp(email, password);
        setIsEmailSent(true);
      }
    } catch (err) {
      console.error(`Erro no ${mode === "login" ? "login" : "cadastro"}:`, err);
      setError(getAuthErrorMessage(err, language, mode));
    } finally {
      setLoading(false);
    }
  };

  if (isEmailSent) {
    return (
      <main className="relative min-h-screen min-h-[100dvh] w-full flex items-center justify-center p-4 sm:p-8 overflow-x-hidden">
        <AuthVideoBackground />
        <div className="relative z-10 w-full max-w-md text-center bg-surface-container rounded-2xl p-6 sm:p-8 shadow-sm border border-outline-variant">
          <Logo className="w-16 h-16 mx-auto mb-4" aria-hidden="true" />
          <h1 className="text-headline-md font-sans text-on-surface mb-4">
            {t("auth.confirmEmailTitle")}
          </h1>
          <p className="text-body-md text-on-surface-variant mb-6 leading-relaxed">
            {language === "en" ? (
              <>
                We sent an activation link to <strong className="text-on-surface">{email}</strong>.
                Please check your inbox (and spam folder) to activate your account.
              </>
            ) : (
              <>
                Enviamos um link de ativação para <strong className="text-on-surface">{email}</strong>.
                Por favor, verifique sua caixa de entrada (e a pasta de spam) para ativar sua conta.
              </>
            )}
          </p>
          <button
            type="button"
            onClick={() => {
              setMode("login");
              setIsEmailSent(false);
              setEmail("");
              setPassword("");
              setConfirmPassword("");
            }}
            className="min-h-[44px] px-6 py-3 bg-primary text-on-primary rounded-full hover:bg-primary-container hover:text-on-primary-container font-sans font-medium transition-colors"
          >
            {t("auth.backToLogin")}
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="relative min-h-screen min-h-[100dvh] w-full flex items-center justify-center overflow-x-hidden px-3 py-4 sm:px-6 sm:py-8">
      <AuthVideoBackground />
      <div className="relative z-10 w-full min-w-0 max-w-[1440px] mx-auto grid grid-cols-1 lg:grid-cols-2 lg:gap-x-[10%] items-center">
        {/* Left: Illustration in organic blob (desktop) */}
        <div className="hidden lg:flex items-center justify-center">
          <div className="relative w-80 h-96 rounded-full bg-surface-container-high shadow-lg flex items-center justify-center overflow-hidden border border-outline-variant/40">
            <div className="text-center px-6">
              <Logo className="w-16 h-16 mx-auto mb-4" aria-hidden="true" />
              <p className="text-headline-md font-sans text-on-surface mb-2">
                {t("auth.title")}
              </p>
              <p className="text-body-sm text-on-surface-variant">
                {t("auth.subtitle")}
              </p>
            </div>
          </div>
        </div>

        {/* Right: Form (efeito vidro fosco, responsivo sem corte lateral no mobile/tablet) */}
        <div className="w-full min-w-0 flex items-center justify-center">
          <div className="w-full min-w-0 max-w-full sm:max-w-[31rem] lg:max-w-[33.6rem] lg:-translate-x-[8%] bg-surface/95 backdrop-blur-xl backdrop-saturate-150 border border-outline-variant/60 rounded-2xl shadow-lg shadow-black/10 p-5 sm:py-8 sm:px-10 max-h-[calc(100dvh-2rem)] overflow-y-auto overflow-x-hidden">
            {/* Compact Brand Header on mobile/tablet */}
            <div className="flex lg:hidden items-center gap-3 mb-4 pb-3 border-b border-outline-variant/40">
              <Logo className="w-10 h-10 flex-shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <p className="text-title-md font-sans text-on-surface leading-tight">
                  {t("auth.title")}
                </p>
                <p className="text-label-sm text-on-surface-variant truncate">
                  {t("auth.subtitle")}
                </p>
              </div>
            </div>

            <h1 className="text-headline-md font-sans text-on-surface mb-5">
              {mode === "login" ? t("auth.login") : t("auth.signup")}
            </h1>

            <form
              onSubmit={handleSubmit}
              className="space-y-5 min-w-0"
              aria-busy={loading}
              aria-describedby={error ? formErrorId : undefined}
            >
              <fieldset disabled={loading} className="space-y-5 min-w-0 border-0 p-0 m-0">
                {/* Email */}
                <div className="min-w-0">
                  <label
                    htmlFor={emailId}
                    className="block text-label-md text-on-surface-variant mb-2"
                  >
                    {t("auth.email")}
                  </label>
                  <input
                    id={emailId}
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    autoComplete="email"
                    inputMode="email"
                    className="w-full min-w-0 min-h-[44px] px-3.5 sm:px-4 py-2.5 bg-surface-container-low border border-outline-variant focus:border-primary rounded-xl text-on-surface placeholder-on-surface-variant transition-colors"
                    placeholder={language === "en" ? "you@example.com" : "voce@exemplo.com"}
                  />
                </div>

                {/* Password */}
                {mode === "signup" ? (
                  <PasswordCreator
                    value={password}
                    onChange={setPassword}
                    label={t("auth.password")}
                  />
                ) : (
                  <div className="min-w-0">
                    <label
                      htmlFor={loginPasswordId}
                      className="block text-label-md text-on-surface-variant mb-2"
                    >
                      {t("auth.password")}
                    </label>
                    <div className="relative">
                      <input
                        id={loginPasswordId}
                        type={showLoginPassword ? "text" : "password"}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        required
                        autoComplete="current-password"
                        className="w-full min-w-0 min-h-[44px] pl-3.5 sm:pl-4 pr-12 py-2.5 bg-surface-container-low border border-outline-variant focus:border-primary rounded-xl text-on-surface placeholder-on-surface-variant transition-colors"
                        placeholder="••••••••"
                      />
                      <button
                        type="button"
                        onClick={() => setShowLoginPassword((prev) => !prev)}
                        aria-label={
                          showLoginPassword
                            ? language === "en"
                              ? "Hide password"
                              : "Ocultar senha"
                            : language === "en"
                            ? "Show password"
                            : "Mostrar senha"
                        }
                        aria-pressed={showLoginPassword}
                        className="absolute right-1.5 top-1/2 -translate-y-1/2 w-10 h-10 flex items-center justify-center rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high transition-colors"
                      >
                        {showLoginPassword ? (
                          <EyeOff size={18} aria-hidden="true" />
                        ) : (
                          <Eye size={18} aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </div>
                )}

                {/* Confirm Password (Signup only) */}
                {mode === "signup" && (
                  <div className="min-w-0">
                    <label
                      htmlFor={confirmPasswordId}
                      className="block text-label-md text-on-surface-variant mb-2"
                    >
                      {t("task.confirmPassword")}
                    </label>
                    <div className="relative">
                      <input
                        id={confirmPasswordId}
                        type={showConfirmPassword ? "text" : "password"}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        required
                        autoComplete="new-password"
                        className="w-full min-w-0 min-h-[44px] pl-3.5 sm:pl-4 pr-12 py-2.5 bg-surface-container-low border border-outline-variant focus:border-primary rounded-xl text-on-surface placeholder-on-surface-variant transition-colors"
                        placeholder="••••••••"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword((prev) => !prev)}
                        aria-label={
                          showConfirmPassword
                            ? language === "en"
                              ? "Hide password"
                              : "Ocultar senha"
                            : language === "en"
                            ? "Show password"
                            : "Mostrar senha"
                        }
                        aria-pressed={showConfirmPassword}
                        className="absolute right-1.5 top-1/2 -translate-y-1/2 w-10 h-10 flex items-center justify-center rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high transition-colors"
                      >
                        {showConfirmPassword ? (
                          <EyeOff size={18} aria-hidden="true" />
                        ) : (
                          <Eye size={18} aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </div>
                )}

                {/* Error Message */}
                {error && (
                  <div
                    id={formErrorId}
                    role="alert"
                    className="p-3.5 bg-error-container border border-error rounded-xl"
                  >
                    <p className="text-body-sm text-on-error-container">{error}</p>
                  </div>
                )}

                {/* Submit Button */}
                <button
                  type="submit"
                  disabled={loading || (mode === "signup" && !isPasswordValid(password))}
                  className="w-full min-h-[46px] py-3 px-4 bg-primary text-on-primary rounded-full font-sans font-medium text-body-md hover:bg-primary-container hover:text-on-primary-container transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                >
                  {loading ? (
                    <>
                      <span
                        aria-hidden="true"
                        className="w-4 h-4 rounded-full border-2 border-on-primary/40 border-t-on-primary animate-spin"
                      />
                      <span>
                        {mode === "login"
                          ? language === "en"
                            ? "Signing in..."
                            : "Entrando..."
                          : language === "en"
                            ? "Creating account..."
                            : "Criando conta..."}
                      </span>
                    </>
                  ) : mode === "login" ? (
                    t("auth.login")
                  ) : (
                    t("auth.signup")
                  )}
                </button>

                {/* Divider */}
                <div className="flex items-center my-5">
                  <div className="flex-grow border-t border-outline-variant" />
                  <span className="mx-3 sm:mx-4 text-label-sm text-on-surface-variant font-sans uppercase text-center">
                    {t("auth.or")}
                  </span>
                  <div className="flex-grow border-t border-outline-variant" />
                </div>

                {/* Social Buttons */}
                <div className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-3 sm:gap-4 min-w-0">
                  <button
                    type="button"
                    onClick={() => handleOAuth("google")}
                    disabled={loading}
                    className="w-full min-w-0 min-h-[44px] flex items-center justify-center gap-2 py-2.5 px-3 bg-surface-container border border-outline hover:bg-surface-container-high rounded-full font-sans font-medium text-body-sm text-on-surface transition-colors disabled:opacity-50"
                  >
                    <svg className="w-5 h-5 flex-shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
                      <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
                      <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" fill="#FBBC05" />
                      <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
                    </svg>
                    <span className="truncate">Google</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOAuth("github")}
                    disabled={loading}
                    className="w-full min-w-0 min-h-[44px] flex items-center justify-center gap-2 py-2.5 px-3 bg-surface-container border border-outline hover:bg-surface-container-high rounded-full font-sans font-medium text-body-sm text-on-surface transition-colors disabled:opacity-50"
                  >
                    <svg className="w-5 h-5 flex-shrink-0" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                      <path fillRule="evenodd" clipRule="evenodd" d="M12 2C6.477 2 2 6.477 2 12c0 4.42 2.865 8.166 6.839 9.489.5.092.682-.217.682-.482 0-.237-.008-.866-.013-1.7-2.782.603-3.369-1.34-3.369-1.34-.454-1.156-1.11-1.464-1.11-1.464-.908-.62.069-.608.069-.608 1.003.07 1.531 1.03 1.531 1.03.892 1.529 2.341 1.087 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.11-4.555-4.943 0-1.091.39-1.984 1.029-2.683-.103-.253-.446-1.27.098-2.647 0 0 .84-.269 2.75 1.025A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.294 2.747-1.025 2.747-1.025.546 1.377.203 2.394.1 2.647.64.699 1.028 1.592 1.028 2.683 0 3.842-2.339 4.687-4.566 4.935.359.309.678.919.678 1.852 0 1.336-.012 2.415-.012 2.743 0 .267.18.579.688.481C19.137 20.162 22 16.418 22 12c0-5.523-4.477-10-10-10z" />
                    </svg>
                    <span className="truncate">GitHub</span>
                  </button>
                </div>
              </fieldset>
            </form>

            {/* Toggle Mode */}
            <div className="mt-7 text-center">
              <button
                type="button"
                onClick={() => {
                  setMode(mode === "login" ? "signup" : "login");
                  setError("");
                }}
                className="min-h-[44px] inline-flex items-center justify-center px-3 text-primary font-medium text-body-sm hover:underline"
              >
                {mode === "login" ? t("auth.noAccount") : t("auth.hasAccount")}
              </button>
            </div>

            {/* Links legais */}
            <div className="mt-4 flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 text-label-sm text-on-surface-variant font-sans text-center">
              <Link to="/privacidade" className="hover:underline py-1">
                Política de Privacidade
              </Link>
              <span aria-hidden="true">•</span>
              <Link to="/termos" className="hover:underline py-1">
                Termos de Serviço
              </Link>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
};
