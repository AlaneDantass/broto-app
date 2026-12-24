import React, { useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  Home,
  Layout,
  Calendar,
  Plus,
  MoreHorizontal,
  Inbox,
  Lightbulb,
  Kanban,
  User,
  Settings,
  HelpCircle,
  Bell,
  LogOut,
  Check,
  Sparkles,
  ChevronRight,
} from "lucide-react";
import { useLanguage } from "../contexts/LanguageContext";
import { useAuth } from "../contexts/AuthContext";
import { usePensamentos } from "../hooks/usePensamentos";
import { useDatasImportantes } from "../hooks/useDatasImportantes";
import { useConfiguracoes } from "../hooks/useConfiguracoes";
import { CaptureThoughtModal } from "./CaptureThoughtModal";
import { HelpModal } from "./HelpModal";
import { LogoutConfirmModal } from "./LogoutConfirmModal";
import { Modal } from "./Modal";

export const BottomTabBar: React.FC = () => {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { t, language } = useLanguage();
  const { signOut, user } = useAuth();
  const { createPensamento, pensamentos } = usePensamentos();
  const { datas, markAsRead, markAllAsRead } = useDatasImportantes();
  const { config, updateConfig } = useConfiguracoes();

  const [isCaptureOpen, setIsCaptureOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isMoreOpen, setIsMoreOpen] = useState(false);
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const [isLogoutConfirmOpen, setIsLogoutConfirmOpen] = useState(false);
  const [reduzirAnimacoes, setReduzirAnimacoes] = useState<boolean>(
    () => document.documentElement.getAttribute("data-reduzir-animacoes") === "true"
  );

  const activeNotifications = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return datas.filter((d) => {
      if (d.lida) return false;
      const parts = d.data.split("-");
      if (parts.length !== 3) return false;
      const dataDate = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
      return dataDate <= today;
    });
  }, [datas]);

  const unreadCount = activeNotifications.length;
  const untriagedCount = useMemo(
    () => pensamentos.filter((p) => !p.triado).length,
    [pensamentos]
  );

  const handleCaptureSubmit = async (data: {
    titulo: string;
    detalhes?: string;
    categoria: "ideia" | "tarefa" | "nota";
  }) => {
    setIsSubmitting(true);
    try {
      await createPensamento({
        titulo: data.titulo,
        detalhes: data.detalhes,
        categoria: data.categoria,
        triado: false,
        destino_tipo: undefined,
        destino_id: undefined,
      } as any);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleMotion = async () => {
    const next = !reduzirAnimacoes;
    setReduzirAnimacoes(next);
    document.documentElement.setAttribute("data-reduzir-animacoes", String(next));
    localStorage.setItem("broto_reduzir_animacoes", String(next));
    try {
      if (config) {
        await updateConfig({ reduzir_animacoes_ativo: next });
      }
    } catch (err) {
      console.error("Erro ao alternar animações:", err);
    }
  };

  const handleNavigate = (path: string) => {
    setIsMoreOpen(false);
    navigate(path);
  };

  const handleLogout = async () => {
    setIsMoreOpen(false);
    try {
      await signOut();
      navigate("/login");
    } catch (err) {
      console.error("Erro ao sair:", err);
    }
  };

  const isHomeActive = pathname === "/" || pathname === "/hoje";
  const isBlocksActive =
    pathname.startsWith("/galeria") ||
    pathname.startsWith("/bloco/") ||
    pathname.startsWith("/arquivo-blocos");
  const isCalendarActive = pathname.startsWith("/calendario");
  const isMoreRouteActive =
    pathname.startsWith("/triagem") ||
    pathname.startsWith("/ideias") ||
    pathname.startsWith("/desvios") ||
    pathname.startsWith("/perfil") ||
    pathname.startsWith("/configuracoes");

  return (
    <>
      <nav
        data-bottom-nav
        aria-label={language === "en" ? "Mobile primary" : "Principal móvel"}
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-surface/95 backdrop-blur-md border-t border-outline-variant/60 pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-5 items-center h-16 max-w-md mx-auto px-2">
          {/* 1. Hoje */}
          <button
            type="button"
            onClick={() => navigate("/")}
            aria-current={isHomeActive ? "page" : undefined}
            className="flex flex-col items-center justify-center gap-1 min-h-[44px] text-on-surface transition-colors"
          >
            <span
              className={`px-3.5 py-1 rounded-full transition-colors ${
                isHomeActive
                  ? "bg-primary text-on-primary"
                  : "text-on-surface-variant"
              }`}
            >
              <Home size={19} aria-hidden="true" />
            </span>
            <span
              className={`text-[11px] leading-none ${
                isHomeActive ? "font-semibold text-on-surface" : "text-on-surface-variant"
              }`}
            >
              {t("dashboard.title")}
            </span>
          </button>

          {/* 2. Blocos */}
          <button
            type="button"
            onClick={() => navigate("/galeria")}
            aria-current={isBlocksActive ? "page" : undefined}
            className="flex flex-col items-center justify-center gap-1 min-h-[44px] text-on-surface transition-colors"
          >
            <span
              className={`px-3.5 py-1 rounded-full transition-colors ${
                isBlocksActive
                  ? "bg-primary text-on-primary"
                  : "text-on-surface-variant"
              }`}
            >
              <Layout size={19} aria-hidden="true" />
            </span>
            <span
              className={`text-[11px] leading-none ${
                isBlocksActive ? "font-semibold text-on-surface" : "text-on-surface-variant"
              }`}
            >
              {language === "en" ? "Blocks" : "Blocos"}
            </span>
          </button>

          {/* 3. Central Capture Button (Two-Do pattern) */}
          <div className="flex flex-col items-center justify-center">
            <button
              type="button"
              onClick={() => setIsCaptureOpen(true)}
              aria-label={t("thought.capture")}
              className="w-12 h-12 -mt-4 rounded-full bg-primary text-on-primary shadow-md hover:bg-primary-container hover:text-on-primary-container transition-all flex items-center justify-center active:scale-95"
            >
              <Plus size={24} aria-hidden="true" />
            </button>
            <span className="text-[10px] leading-none text-on-surface-variant mt-1">
              {language === "en" ? "Capture" : "Capturar"}
            </span>
          </div>

          {/* 4. Calendário */}
          <button
            type="button"
            onClick={() => navigate("/calendario")}
            aria-current={isCalendarActive ? "page" : undefined}
            className="flex flex-col items-center justify-center gap-1 min-h-[44px] text-on-surface transition-colors"
          >
            <span
              className={`px-3.5 py-1 rounded-full transition-colors ${
                isCalendarActive
                  ? "bg-primary text-on-primary"
                  : "text-on-surface-variant"
              }`}
            >
              <Calendar size={19} aria-hidden="true" />
            </span>
            <span
              className={`text-[11px] leading-none ${
                isCalendarActive ? "font-semibold text-on-surface" : "text-on-surface-variant"
              }`}
            >
              {t("sidebar.calendar")}
            </span>
          </button>

          {/* 5. Mais */}
          <button
            type="button"
            onClick={() => setIsMoreOpen(true)}
            aria-expanded={isMoreOpen}
            className="relative flex flex-col items-center justify-center gap-1 min-h-[44px] text-on-surface transition-colors"
          >
            <span
              className={`relative px-3.5 py-1 rounded-full transition-colors ${
                isMoreRouteActive || isMoreOpen
                  ? "bg-primary text-on-primary"
                  : "text-on-surface-variant"
              }`}
            >
              <MoreHorizontal size={19} aria-hidden="true" />
              {unreadCount > 0 && (
                <span
                  aria-hidden="true"
                  className="absolute top-0.5 right-1.5 w-2.5 h-2.5 bg-error rounded-full border-2 border-surface"
                />
              )}
            </span>
            <span
              className={`text-[11px] leading-none ${
                isMoreRouteActive ? "font-semibold text-on-surface" : "text-on-surface-variant"
              }`}
            >
              {language === "en" ? "More" : "Mais"}
            </span>
          </button>
        </div>
      </nav>

      {/* Capture Thought Bottom Sheet */}
      <CaptureThoughtModal
        isOpen={isCaptureOpen}
        onClose={() => setIsCaptureOpen(false)}
        onSubmit={handleCaptureSubmit}
        loading={isSubmitting}
      />

      {/* "Mais" Menu Bottom Sheet (Pomegranate / GoShuin pattern) */}
      <Modal
        isOpen={isMoreOpen}
        onClose={() => setIsMoreOpen(false)}
        title={language === "en" ? "Sanctuary" : "Seu Santuário"}
      >
        <div className="space-y-5">
          {/* Notificações ativas (se houver) */}
          {unreadCount > 0 && (
            <div className="rounded-xl bg-surface-container-low border border-outline-variant/60 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Bell size={16} className="text-primary" aria-hidden="true" />
                  <span className="text-label-sm uppercase tracking-wider text-on-surface-variant font-semibold">
                    {t("notifications.title")} ({unreadCount})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => markAllAsRead()}
                  className="text-label-xs text-primary hover:underline font-medium"
                >
                  {t("common.clear") || "Limpar"}
                </button>
              </div>
              <div className="divide-y divide-outline-variant/40 max-h-40 overflow-y-auto">
                {activeNotifications.map((notif) => (
                  <div
                    key={notif.id}
                    className="py-2 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-body-sm font-medium text-on-surface truncate">
                        {notif.titulo}
                      </p>
                      <p className="text-label-xs text-on-surface-variant">
                        {new Date(notif.data + "T00:00:00").toLocaleDateString(
                          language === "en" ? "en-US" : "pt-BR"
                        )}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => markAsRead(notif.id)}
                      aria-label={`${t("notifications.markRead")}: ${notif.titulo}`}
                      className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-full bg-primary/10 text-primary hover:bg-primary hover:text-on-primary transition-colors"
                    >
                      <Check size={15} aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Lista de navegação secundária com divisórias de 1px */}
          <div className="divide-y divide-outline-variant/50 border-y border-outline-variant/50">
            {[
              {
                path: "/triagem",
                icon: Inbox,
                label: t("sidebar.inbox"),
                desc:
                  language === "en"
                    ? "Organize captured thoughts calmly"
                    : "Organize pensamentos capturados com calma",
                badge: untriagedCount > 0 ? untriagedCount : undefined,
              },
              {
                path: "/ideias",
                icon: Lightbulb,
                label: t("sidebar.ideas"),
                desc:
                  language === "en"
                    ? "Possibilities without deadline pressure"
                    : "Possibilidades sem pressão de prazo",
              },
              {
                path: "/desvios",
                icon: Kanban,
                label: t("sidebar.deviations"),
                desc:
                  language === "en"
                    ? "Thoughts saved during focus sessions"
                    : "Pensamentos salvos durante o foco",
              },
              {
                path: "/perfil",
                icon: User,
                label: t("sidebar.profile"),
                desc: user?.email || "",
              },
              {
                path: "/configuracoes",
                icon: Settings,
                label: t("sidebar.settings"),
                desc:
                  language === "en"
                    ? "Rhythm, themes and sensory comfort"
                    : "Ritmo, temas e conforto sensorial",
              },
            ].map((item) => {
              const Icon = item.icon;
              const active = pathname === item.path;
              return (
                <button
                  key={item.path}
                  type="button"
                  onClick={() => handleNavigate(item.path)}
                  className="w-full py-3.5 px-1 flex items-center gap-3.5 text-left hover:bg-surface-container-low transition-colors"
                >
                  <span
                    className={`w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0 ${
                      active
                        ? "bg-primary text-on-primary"
                        : "bg-surface-container-high text-on-surface-variant"
                    }`}
                  >
                    <Icon size={18} aria-hidden="true" />
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-body-md font-medium text-on-surface">
                        {item.label}
                      </span>
                      {item.badge !== undefined && (
                        <span className="px-2 py-0.5 text-label-xs rounded-full bg-primary/15 text-primary font-semibold">
                          {item.badge}
                        </span>
                      )}
                    </div>
                    {item.desc && (
                      <p className="text-label-sm text-on-surface-variant truncate mt-0.5">
                        {item.desc}
                      </p>
                    )}
                  </div>
                  <ChevronRight
                    size={18}
                    className="text-on-surface-variant flex-shrink-0"
                    aria-hidden="true"
                  />
                </button>
              );
            })}
          </div>

          {/* Controles rápidos: Pausar movimento (GoShuin) + Ajuda + Sair */}
          <div className="space-y-2">
            <button
              type="button"
              onClick={handleToggleMotion}
              aria-pressed={reduzirAnimacoes}
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-outline-variant/60 flex items-center justify-between text-left hover:bg-surface-container-low transition-colors"
            >
              <span className="flex items-center gap-2.5 text-body-sm text-on-surface">
                <Sparkles size={16} className="text-primary" aria-hidden="true" />
                {language === "en" ? "Pause animations" : "Pausar animações"}
              </span>
              <span
                className={`px-2.5 py-0.5 rounded-full text-label-xs font-medium ${
                  reduzirAnimacoes
                    ? "bg-primary text-on-primary"
                    : "bg-surface-container-high text-on-surface-variant"
                }`}
              >
                {reduzirAnimacoes
                  ? language === "en"
                    ? "On"
                    : "Ativo"
                  : language === "en"
                  ? "Off"
                  : "Inativo"}
              </span>
            </button>

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setIsMoreOpen(false);
                  setIsHelpOpen(true);
                }}
                className="flex-1 min-h-[44px] px-3 py-2 rounded-xl border border-outline-variant/60 flex items-center justify-center gap-2 text-body-sm text-on-surface hover:bg-surface-container-low transition-colors"
              >
                <HelpCircle size={16} aria-hidden="true" />
                {t("help.title")}
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsMoreOpen(false);
                  setIsLogoutConfirmOpen(true);
                }}
                className="flex-1 min-h-[44px] px-3 py-2 rounded-xl border border-outline-variant/60 flex items-center justify-center gap-2 text-body-sm text-error hover:bg-error-container/40 transition-colors"
              >
                <LogOut size={16} aria-hidden="true" />
                {t("sidebar.logout")}
              </button>
            </div>
          </div>
        </div>
      </Modal>

      <HelpModal isOpen={isHelpOpen} onClose={() => setIsHelpOpen(false)} />
      <LogoutConfirmModal
        isOpen={isLogoutConfirmOpen}
        onClose={() => setIsLogoutConfirmOpen(false)}
        onConfirmLogout={handleLogout}
      />
    </>
  );
};
