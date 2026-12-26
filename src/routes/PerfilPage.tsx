import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertTriangle, CheckCircle2, LogOut, Mail, User as UserIcon } from "lucide-react";
import { ALLOWED_AVATAR_MIME_EXT, MAX_AVATAR_BYTES, usePerfil } from "../hooks/usePerfil";
import { useAuth } from "../contexts/AuthContext";
import { useLanguage } from "../contexts/LanguageContext";
import { supabase } from "../lib/supabase";
import { Card, SkeletonLoader, LogoutConfirmModal, PasswordCreator, isPasswordValid } from "../components";

const NEURODIVERGENCIAS_PADRAO = [
  "TDAH",
  "TEA/Autismo",
  "Dislexia",
  "Discalculia",
  "Dispraxia",
];

type BlockId = "photo" | "name" | "email" | "password" | "about";
type Trigger = "name" | "photo" | "email" | "password" | "about";
// `invalid` marca o campo: só para erro no valor digitado, não de rede ou servidor.
type Feedback = { type: "success" | "info" | "error"; text: string; invalid?: boolean };

interface AboutDraft {
  isNeuro: boolean;
  standard: string[];
  other: string;
}

const splitOther = (text: string) => text.split(",").map((s) => s.trim()).filter(Boolean);

const neuroList = ({ isNeuro, standard, other }: AboutDraft) =>
  isNeuro ? Array.from(new Set([...standard, ...splitOther(other)])) : [];

const errorText = (err: unknown) =>
  err && typeof err === "object" && "message" in err ? String((err as { message: unknown }).message) : String(err);

const BUTTON = "btn-outline min-h-[44px] aria-disabled:opacity-50";
// Em "poucas cores" o primário dá só 3,1 de contraste com o texto branco; só nesta tela, escurece o fundo.
const PRIMARY =
  "btn-primary min-h-[44px] min-w-[120px] hover:opacity-90 aria-disabled:opacity-50 [[data-poucas-cores=true]_&]:bg-on-primary-container [[data-poucas-cores=true]_&]:text-on-primary";
const FIELD = "input w-full min-h-[44px]";
const LABEL = "block text-label-md text-on-surface font-medium mb-2";

const FEEDBACK_STYLES = {
  success: { Icon: CheckCircle2, border: "border-primary", icon: "text-primary" },
  info: { Icon: Mail, border: "border-outline-variant", icon: "text-on-surface-variant" },
  error: { Icon: AlertTriangle, border: "border-error", icon: "text-error" },
};

/** Regiões sempre montadas, para o leitor de tela anunciar a mensagem. */
const BlockFeedback: React.FC<{ feedback?: Feedback; errorId?: string }> = ({ feedback, errorId }) => {
  const message = feedback && (() => {
    const { Icon, border, icon } = FEEDBACK_STYLES[feedback.type];
    return (
      <p
        id={feedback.type === "error" ? errorId : undefined}
        className={`mt-4 flex items-start gap-2 rounded-lg border px-4 py-3 text-body-sm text-on-surface ${border}`}
      >
        <Icon size={18} aria-hidden="true" className={`mt-0.5 shrink-0 ${icon}`} />
        <span className="min-w-0 break-words">{feedback.text}</span>
      </p>
    );
  })();

  return (
    <>
      <div role="status">{feedback?.type !== "error" && message}</div>
      <div role="alert">{feedback?.type === "error" && message}</div>
    </>
  );
};

export const PerfilPage: React.FC = () => {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const { perfil, loading, error: loadError, updatePerfil, updateAvatar, refetch } = usePerfil();
  const { t } = useLanguage();

  // Cada bloco só tem rascunho enquanto está aberto: null = fechado.
  const [nameDraft, setNameDraft] = useState<{ first: string; last: string } | null>(null);
  const [emailDraft, setEmailDraft] = useState<string | null>(null);
  const [passwordDraft, setPasswordDraft] = useState<string | null>(null);
  const [aboutDraft, setAboutDraft] = useState<AboutDraft | null>(null);

  const [busy, setBusy] = useState<Partial<Record<BlockId, boolean>>>({});
  const [feedback, setFeedback] = useState<Partial<Record<BlockId, Feedback>>>({});
  const [focusTarget, setFocusTarget] = useState<Trigger | null>(null);
  const [isLogoutModalOpen, setIsLogoutModalOpen] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLDivElement>(null);
  const triggers = useRef<Partial<Record<Trigger, HTMLButtonElement | null>>>({});
  const triggerRef = (id: Trigger) => (el: HTMLButtonElement | null) => {
    triggers.current[id] = el;
  };

  // Ao fechar um bloco, o foco volta ao botão que o abriu.
  useEffect(() => {
    if (!focusTarget) return;
    triggers.current[focusTarget]?.focus();
    setFocusTarget(null);
  }, [focusTarget]);

  const isPasswordOpen = passwordDraft !== null;
  useEffect(() => {
    if (isPasswordOpen) passwordRef.current?.querySelector("input")?.focus();
  }, [isPasswordOpen]);

  const report = (block: BlockId, value?: Feedback) =>
    setFeedback((prev) => ({ ...prev, [block]: value }));

  const clearError = (block: BlockId) => {
    if (feedback[block]?.type === "error") report(block);
  };

  /** Grava um bloco. Em caso de falha, ele continua aberto com o texto digitado. */
  const run = async (
    block: BlockId,
    errorKey: string,
    action: () => Promise<string | Feedback>,
    done?: () => void
  ) => {
    if (busy[block]) return;
    setBusy((prev) => ({ ...prev, [block]: true }));
    report(block);
    try {
      const message = await action();
      done?.();
      report(block, typeof message === "string" ? { type: "success", text: message } : message);
    } catch (err) {
      console.error(`Erro ao salvar o bloco ${block}:`, err);
      report(block, { type: "error", text: t(errorKey) + errorText(err) });
    } finally {
      setBusy((prev) => ({ ...prev, [block]: false }));
    }
  };

  const close = (trigger: Trigger, reset: () => void) => {
    reset();
    setFocusTarget(trigger);
  };

  const cancel = (block: BlockId, trigger: Trigger, reset: () => void) => {
    if (busy[block]) return;
    report(block);
    close(trigger, reset);
  };

  const savedName = { first: perfil?.primeiro_nome || "", last: perfil?.sobrenome || "" };
  const savedList = perfil?.neurodivergencias || [];
  const savedAbout: AboutDraft = {
    isNeuro: Boolean(perfil?.neurodivergente),
    standard: savedList.filter((n) => NEURODIVERGENCIAS_PADRAO.includes(n)),
    other: savedList.filter((n) => !NEURODIVERGENCIAS_PADRAO.includes(n)).join(", "),
  };
  const aboutKey = (about: AboutDraft) => JSON.stringify([about.isNeuro, neuroList(about).sort()]);

  const hasUnsavedChanges =
    (nameDraft !== null && (nameDraft.first !== savedName.first || nameDraft.last !== savedName.last)) ||
    (emailDraft !== null && emailDraft !== "") ||
    Boolean(passwordDraft) ||
    (aboutDraft !== null && aboutKey(aboutDraft) !== aboutKey(savedAbout));

  const fullName = [savedName.first, savedName.last].map((s) => s.trim()).filter(Boolean).join(" ");
  const maxMb = String(MAX_AVATAR_BYTES / 1024 / 1024);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // permite escolher o mesmo arquivo de novo
    if (!file) return;

    if (!ALLOWED_AVATAR_MIME_EXT[file.type]) {
      report("photo", { type: "error", text: t("profile.errorAvatarType") });
      return;
    }
    if (file.size > MAX_AVATAR_BYTES) {
      report("photo", { type: "error", text: t("profile.errorAvatarSize").replace("{mb}", maxMb) });
      return;
    }
    void run("photo", "profile.errorAvatarUpload", async () => {
      await updateAvatar(file);
      return t("profile.successAvatar");
    });
  };

  const handleRemovePhoto = () =>
    run(
      "photo",
      "profile.errorAvatarRemove",
      async () => {
        await updatePerfil({ avatar_url: null });
        return t("profile.successAvatarRemoved");
      },
      () => setFocusTarget("photo")
    );

  const saveName = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameDraft) return;
    void run(
      "name",
      "profile.errorSave",
      async () => {
        await updatePerfil({ primeiro_nome: nameDraft.first.trim(), sobrenome: nameDraft.last.trim() });
        return t("profile.successName");
      },
      () => close("name", () => setNameDraft(null))
    );
  };

  const saveEmail = (e: React.FormEvent) => {
    e.preventDefault();
    if (emailDraft === null) return;
    const email = emailDraft.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      report("email", { type: "error", text: t("profile.errorEmailInvalid"), invalid: true });
      return;
    }
    if (email.toLowerCase() === user?.email?.toLowerCase()) {
      report("email", { type: "error", text: t("profile.errorEmailSame"), invalid: true });
      return;
    }
    void run(
      "email",
      "profile.errorSave",
      async () => {
        const { data, error } = await supabase.auth.updateUser({ email });
        if (error) throw error;
        // Com confirmação pendente, `email` continua o antigo e o novo vem em `new_email`.
        const changed = data.user.email?.toLowerCase() === email.toLowerCase();
        if (changed) return t("profile.successEmail");
        return { type: "info", text: t("profile.emailPending").replace("{novo}", () => email) };
      },
      () => close("email", () => setEmailDraft(null))
    );
  };

  const savePassword = (e: React.FormEvent) => {
    e.preventDefault();
    if (passwordDraft === null) return;
    if (!isPasswordValid(passwordDraft)) {
      report("password", { type: "error", text: t("profile.errorPassword"), invalid: true });
      return;
    }
    void run(
      "password",
      "profile.errorSave",
      async () => {
        const { error } = await supabase.auth.updateUser({ password: passwordDraft });
        if (error) throw error;
        return t("profile.successPassword");
      },
      () => close("password", () => setPasswordDraft(null))
    );
  };

  const saveAbout = (e: React.FormEvent) => {
    e.preventDefault();
    if (!aboutDraft) return;
    void run(
      "about",
      "profile.errorSave",
      async () => {
        await updatePerfil({
          neurodivergente: aboutDraft.isNeuro,
          neurodivergencias: neuroList(aboutDraft),
        });
        return t("profile.successAbout");
      },
      () => close("about", () => setAboutDraft(null))
    );
  };

  const handleLogout = async () => {
    try {
      await signOut();
      navigate("/login");
    } catch (err) {
      console.error("Erro ao sair:", err);
    }
  };

  const formActions = (block: BlockId, onCancel: () => void) => (
    <div className="flex flex-wrap justify-end gap-3">
      <button type="button" onClick={onCancel} aria-disabled={busy[block]} className={BUTTON}>
        {t("profile.cancel")}
      </button>
      <button type="submit" aria-disabled={busy[block]} className={PRIMARY}>
        {busy[block] ? t("profile.saving") : t("profile.save")}
      </button>
    </div>
  );

  if (loading) {
    return (
      <div className="space-y-6">
        <h1 className="text-headline-lg font-sans font-bold mb-6">{t("profile.title")}</h1>
        <SkeletonLoader variant="card" lines={8} />
      </div>
    );
  }

  // Sem o perfil carregado, editar gravaria campos vazios por cima dos salvos.
  const profileUnavailable = !perfil && Boolean(loadError);

  return (
    <div className="max-w-2xl mx-auto space-y-4 pb-12">
      <h1 className="text-headline-lg text-on-surface font-sans font-bold border-b border-outline-variant pb-4 md:pr-14">
        {t("profile.title")}
      </h1>

      {profileUnavailable && (
        <div role="alert" className="flex flex-wrap items-center gap-3 rounded-lg border border-error px-4 py-3">
          <p className="text-body-sm text-on-surface">{t("profile.errorLoad")}</p>
          <button type="button" onClick={() => void refetch()} className={BUTTON}>
            {t("profile.retry")}
          </button>
        </div>
      )}

      <Card>
        <section aria-labelledby="profile-identity">
          <h2 id="profile-identity" className="sr-only">{t("profile.identity")}</h2>
          <div className="flex items-center gap-4">
            <div className="w-20 h-20 rounded-full bg-surface-variant overflow-hidden border-2 border-outline-variant flex items-center justify-center shrink-0 text-headline-md font-bold text-on-surface">
              {perfil?.avatar_url ? (
                <img src={perfil.avatar_url} alt={t("profile.photoAlt")} className="w-full h-full object-cover" />
              ) : fullName ? (
                <span aria-hidden="true">{Array.from(fullName)[0].toUpperCase()}</span>
              ) : (
                <UserIcon size={36} aria-hidden="true" className="text-on-surface-variant" />
              )}
            </div>
            <div className="min-w-0">
              <p className="text-title-md font-bold text-on-surface break-words">{fullName || t("profile.noName")}</p>
              <p className="text-body-sm text-on-surface-variant break-all">{user?.email}</p>
            </div>
          </div>

          {!profileUnavailable && (
            <>
              <input
                type="file"
                ref={fileInputRef}
                className="hidden"
                accept={Object.keys(ALLOWED_AVATAR_MIME_EXT).join(",")}
                onChange={handleFileChange}
              />
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  ref={triggerRef("photo")}
                  onClick={() => !busy.photo && fileInputRef.current?.click()}
                  aria-disabled={busy.photo}
                  aria-describedby="profile-photo-help"
                  className={BUTTON}
                >
                  {t("profile.changePhoto")}
                </button>
                {perfil?.avatar_url && (
                  <button type="button" onClick={() => void handleRemovePhoto()} aria-disabled={busy.photo} className={BUTTON}>
                    {t("profile.removePhoto")}
                  </button>
                )}
                {!nameDraft && (
                  <button
                    type="button"
                    ref={triggerRef("name")}
                    onClick={() => {
                      report("name");
                      setNameDraft(savedName);
                    }}
                    className={`${BUTTON} sm:ml-auto`}
                  >
                    {t("profile.editName")}
                  </button>
                )}
              </div>
              <p id="profile-photo-help" className="mt-2 text-label-sm text-on-surface-variant">
                {t("profile.imageSupportInfo").replace("{mb}", maxMb)}
              </p>
            </>
          )}

          {nameDraft && (
            <form onSubmit={saveName} noValidate className="mt-4 space-y-4 border-t border-outline-variant pt-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="profile-first-name" className={LABEL}>{t("profile.firstName")}</label>
                  <input
                    id="profile-first-name"
                    autoFocus
                    autoComplete="given-name"
                    value={nameDraft.first}
                    readOnly={busy.name}
                    onChange={(e) => setNameDraft({ ...nameDraft, first: e.target.value })}
                    className={FIELD}
                  />
                </div>
                <div>
                  <label htmlFor="profile-last-name" className={LABEL}>{t("profile.lastName")}</label>
                  <input
                    id="profile-last-name"
                    autoComplete="family-name"
                    value={nameDraft.last}
                    readOnly={busy.name}
                    onChange={(e) => setNameDraft({ ...nameDraft, last: e.target.value })}
                    className={FIELD}
                  />
                </div>
              </div>
              {formActions("name", () => cancel("name", "name", () => setNameDraft(null)))}
            </form>
          )}

          <BlockFeedback feedback={feedback.photo} />
          <BlockFeedback feedback={feedback.name} />
        </section>
      </Card>

      <Card>
        <section aria-labelledby="profile-access">
          <h2 id="profile-access" className="text-title-md !font-bold text-on-surface mb-2">{t("profile.access")}</h2>

          <div className="py-2">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-label-md !font-bold text-on-surface">{t("profile.email")}</h3>
                <p className="text-body-sm text-on-surface-variant break-all">{user?.email}</p>
              </div>
              {emailDraft === null && (
                <button
                  type="button"
                  ref={triggerRef("email")}
                  onClick={() => {
                    report("email");
                    setEmailDraft("");
                  }}
                  aria-label={t("profile.changeEmail")}
                  className={`${BUTTON} shrink-0`}
                >
                  {t("profile.change")}
                </button>
              )}
            </div>
            {emailDraft !== null && (
              <form onSubmit={saveEmail} noValidate className="mt-3 space-y-4">
                <div>
                  <label htmlFor="profile-new-email" className={LABEL}>{t("profile.newEmail")}</label>
                  <input
                    id="profile-new-email"
                    type="email"
                    autoFocus
                    autoComplete="email"
                    value={emailDraft}
                    readOnly={busy.email}
                    onChange={(e) => {
                      clearError("email");
                      setEmailDraft(e.target.value);
                    }}
                    aria-invalid={feedback.email?.invalid || undefined}
                    aria-describedby={feedback.email?.invalid ? "profile-email-error" : undefined}
                    className={`${FIELD} ${feedback.email?.invalid ? "border-error focus:border-error" : ""}`}
                  />
                </div>
                {formActions("email", () => cancel("email", "email", () => setEmailDraft(null)))}
              </form>
            )}
            <BlockFeedback feedback={feedback.email} errorId="profile-email-error" />
          </div>

          <div className="border-t border-outline-variant pt-4">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-label-md !font-bold text-on-surface">{t("profile.password")}</h3>
              {passwordDraft === null && (
                <button
                  type="button"
                  ref={triggerRef("password")}
                  onClick={() => {
                    report("password");
                    setPasswordDraft("");
                  }}
                  aria-label={t("profile.changePassword")}
                  className={`${BUTTON} shrink-0`}
                >
                  {t("profile.change")}
                </button>
              )}
            </div>
            {passwordDraft !== null && (
              <form onSubmit={savePassword} noValidate className="mt-3 space-y-4">
                {/* O botão de mostrar senha ganha 44px só nesta tela. */}
                <div ref={passwordRef} className="[&_button[aria-pressed]]:w-11 [&_button[aria-pressed]]:h-11">
                  <PasswordCreator
                    value={passwordDraft}
                    onChange={(value) => {
                      if (busy.password) return;
                      clearError("password");
                      setPasswordDraft(value);
                    }}
                    invalid={feedback.password?.invalid}
                    errorId={feedback.password?.invalid ? "profile-password-error" : undefined}
                    label={t("profile.newPassword")}
                  />
                </div>
                {formActions("password", () => cancel("password", "password", () => setPasswordDraft(null)))}
              </form>
            )}
            <BlockFeedback feedback={feedback.password} errorId="profile-password-error" />
          </div>
        </section>
      </Card>

      <Card>
        <section aria-labelledby="profile-about">
          <div className="flex items-center justify-between gap-3">
            <h2 id="profile-about" className="text-title-md !font-bold text-on-surface">{t("profile.aboutTitle")}</h2>
            {!aboutDraft && !profileUnavailable && (
              <button
                type="button"
                ref={triggerRef("about")}
                onClick={() => {
                  report("about");
                  setAboutDraft(savedAbout);
                }}
                aria-label={t("profile.editAbout")}
                className={`${BUTTON} shrink-0`}
              >
                {t("profile.edit")}
              </button>
            )}
          </div>

          {!aboutDraft && !profileUnavailable && (
            <p className="mt-2 text-body-md text-on-surface break-words">
              {savedAbout.isNeuro ? savedList.join(", ") || t("profile.isNeuro") : t("profile.aboutEmpty")}
            </p>
          )}
          <p className="mt-1 text-body-sm text-on-surface-variant">{t("profile.aiNotice")}</p>

          {aboutDraft && (
            <form onSubmit={saveAbout} noValidate className="mt-3 space-y-4">
              <label className="flex min-h-[44px] items-center gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  autoFocus
                  checked={aboutDraft.isNeuro}
                  onChange={(e) => !busy.about && setAboutDraft({ ...aboutDraft, isNeuro: e.target.checked })}
                  className="w-5 h-5 rounded border-outline focus:ring-primary text-primary"
                />
                <span className="text-body-md text-on-surface">{t("profile.isNeuro")}</span>
              </label>

              {aboutDraft.isNeuro && (
                <fieldset className="space-y-3 rounded-xl border border-outline-variant p-4">
                  <legend className="px-1 text-body-sm text-on-surface-variant">{t("profile.neuroSelectAll")}</legend>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-3">
                    {NEURODIVERGENCIAS_PADRAO.map((neuro) => (
                      <label key={neuro} className="flex min-h-[44px] items-center gap-3 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={aboutDraft.standard.includes(neuro)}
                          onChange={(e) =>
                            !busy.about &&
                            setAboutDraft({
                              ...aboutDraft,
                              standard: e.target.checked
                                ? [...aboutDraft.standard, neuro]
                                : aboutDraft.standard.filter((n) => n !== neuro),
                            })
                          }
                          className="w-5 h-5 rounded border-outline focus:ring-primary text-primary"
                        />
                        <span className="text-body-sm text-on-surface">{neuro}</span>
                      </label>
                    ))}
                  </div>
                  <div>
                    <label htmlFor="profile-other-neuro" className={LABEL}>{t("profile.otherNeuro")}</label>
                    <input
                      id="profile-other-neuro"
                      value={aboutDraft.other}
                      readOnly={busy.about}
                      onChange={(e) => setAboutDraft({ ...aboutDraft, other: e.target.value })}
                      placeholder={t("profile.otherPlaceholder")}
                      className={FIELD}
                    />
                  </div>
                </fieldset>
              )}
              {formActions("about", () => cancel("about", "about", () => setAboutDraft(null)))}
            </form>
          )}

          <BlockFeedback feedback={feedback.about} />
        </section>
      </Card>

      <div className="pt-4">
        <button
          type="button"
          onClick={() => setIsLogoutModalOpen(true)}
          className="flex min-h-[44px] items-center justify-center gap-2 px-4 py-2.5 text-error hover:bg-error/10 border border-error/30 rounded-lg transition-colors font-bold text-label-md cursor-pointer"
        >
          <LogOut size={18} aria-hidden="true" />
          <span>{t("profile.logout")}</span>
        </button>
      </div>

      <LogoutConfirmModal
        isOpen={isLogoutModalOpen}
        onClose={() => setIsLogoutModalOpen(false)}
        onConfirmLogout={handleLogout}
        hasUnsavedChanges={hasUnsavedChanges}
      />
    </div>
  );
};
