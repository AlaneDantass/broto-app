import React from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, Home, Sprout } from "lucide-react";
import { Logo } from "../components/Logo";
import { useLanguage } from "../contexts/LanguageContext";

export const NotFoundPage: React.FC = () => {
  const { t, language } = useLanguage();
  const navigate = useNavigate();

  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="min-h-screen bg-surface-container-low text-on-surface font-sans flex flex-col items-center justify-center p-6"
    >
      <div className="w-full max-w-lg bg-surface rounded-2xl border border-outline-variant p-8 sm:p-10 shadow-sm text-center space-y-6">
        <div className="flex items-center justify-center gap-3">
          <Logo className="w-11 h-11" />
          <span className="text-headline-md font-bold text-on-surface">Broto</span>
        </div>

        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-primary-container text-on-primary-container text-xs font-bold tracking-wide">
          <Sprout size={14} aria-hidden="true" />
          <span>{t("notFound.code")}</span>
        </div>

        <div className="space-y-2">
          <h1 className="text-2xl sm:text-3xl font-bold text-on-surface">
            {t("notFound.title")}
          </h1>
          <p className="text-sm sm:text-base text-on-surface-variant leading-relaxed">
            {t("notFound.description")}
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
          <Link
            to="/"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-primary text-on-primary font-semibold text-sm hover:opacity-90 transition"
          >
            <Home size={16} aria-hidden="true" />
            {t("notFound.backHome")}
          </Link>
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg border border-outline-variant bg-surface text-on-surface font-semibold text-sm hover:bg-surface-container-low transition cursor-pointer"
          >
            <ArrowLeft size={16} aria-hidden="true" />
            {language === "en" ? "Go back" : "Voltar"}
          </button>
        </div>
      </div>
    </main>
  );
};
