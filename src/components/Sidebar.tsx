import React, { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { Logo } from "./Logo";
import { Home, LogOut } from "lucide-react";
import { LogoutConfirmModal } from "./LogoutConfirmModal";

// Import custom hand-drawn botanical icons
import galleryIcon from "../assets/icons/gallery.png";
import calendarIcon from "../assets/icons/calendar.png";
import ideasIcon from "../assets/icons/ideas.png";
import deviationsIcon from "../assets/icons/deviations.png";
import inboxIcon from "../assets/icons/inbox.png";
import settingsIcon from "../assets/icons/settings.png";

interface NavItem {
  path: string;
  label: string;
  icon: string;
}

const NAV_ITEMS: NavItem[] = [
  { path: "/galeria", label: "Block Gallery", icon: galleryIcon },
  { path: "/calendario", label: "General Calendar", icon: calendarIcon },
  { path: "/ideias", label: "Future Ideas", icon: ideasIcon },
  { path: "/desvios", label: "Deviation Board", icon: deviationsIcon },
  { path: "/triagem", label: "Inbox", icon: inboxIcon },
  { path: "/configuracoes", label: "Settings", icon: settingsIcon },
];

export const Sidebar: React.FC = () => {
  const { pathname } = useLocation();
  const { signOut, user } = useAuth();
  const navigate = useNavigate();
  const [isLogoutModalOpen, setIsLogoutModalOpen] = useState(false);

  const handleLogout = async () => {
    try {
      await signOut();
      navigate("/login");
    } catch (err) {
      console.error("Erro ao fazer logout:", err);
    }
  };

  return (
    <aside className="w-[280px] bg-sidebar border-r border-outline-variant flex flex-col relative z-50">
      {/* Header */}
      <div className="p-6 border-b border-outline-variant">
        <div className="flex items-center gap-3 mb-2">
          <Logo className="w-8 h-8 text-primary" />
          <h1 className="text-headline-sm font-sans font-semibold text-on-surface">
            Broto
          </h1>
        </div>
        <p className="text-label-sm text-on-surface-variant">
          Sanctuary for your mind
        </p>
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-4 py-6 space-y-6">
        {/* MEU DIA section */}
        <div className="space-y-2">
          <p className="text-label-sm text-on-surface-variant font-medium px-4 uppercase tracking-wide">
            Meu Dia
          </p>
          <Link
            to="/"
            aria-current={pathname === "/" || pathname === "/dashboard" ? "page" : undefined}
            className={`flex items-center gap-3 px-4 py-3 rounded-lg transition-colors ${
              pathname === "/" || pathname === "/dashboard"
                ? "bg-primary-container text-on-primary-container font-medium"
                : "text-on-surface-variant hover:bg-surface-container hover:text-on-surface"
            }`}
          >
            <Home size={20} />
            <span className="text-body-md">Home</span>
          </Link>
        </div>

        {/* ORGANIZAR section */}
        <div className="space-y-2">
          <p className="text-label-sm text-on-surface-variant font-medium px-4 uppercase tracking-wide">
            Organizar
          </p>
          <div className="space-y-2">
            {NAV_ITEMS.map((item) => {
              const isActive = pathname === item.path;
              return (
                <Link
                  key={item.path}
                  to={item.path}
                  aria-current={isActive ? "page" : undefined}
                  className={`flex items-center gap-3 px-4 py-3 rounded-lg transition-colors ${
                    isActive
                      ? "bg-primary-container text-on-primary-container font-medium"
                      : "text-on-surface-variant hover:bg-surface-container hover:text-on-surface"
                  }`}
                >
                  <img src={item.icon} alt="" className="w-6 h-6 object-contain" />
                  <span className="text-body-md">{item.label}</span>
                </Link>
              );
            })}
          </div>
        </div>
      </nav>

      {/* Footer - User Profile */}
      <div className="p-4 border-t border-outline-variant flex items-center gap-2">
        <button
          type="button"
          onClick={() => navigate("/perfil")}
          className="flex-1 min-w-0 flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-surface-container transition-colors text-on-surface-variant hover:text-on-surface"
        >
          {/* Avatar with initials */}
          <div className="w-10 h-10 rounded-lg bg-primary-container text-on-primary-container flex items-center justify-center font-medium text-label-md flex-shrink-0">
            {user?.email?.[0]?.toUpperCase() || "A"}
          </div>
          {/* User info */}
          <div className="flex-1 min-w-0 text-left">
            <p className="text-body-sm font-medium text-on-surface truncate">
              {user?.email?.split("@")[0] || "User"}
            </p>
            <p className="text-label-xs text-on-surface-variant truncate">
              Perfil
            </p>
          </div>
        </button>
        <button
          type="button"
          onClick={() => setIsLogoutModalOpen(true)}
          className="p-2.5 rounded-lg text-error hover:bg-error/10 transition-colors flex-shrink-0"
          title="Sair"
          aria-label="Sair"
        >
          <LogOut size={18} />
        </button>
      </div>

      <LogoutConfirmModal
        isOpen={isLogoutModalOpen}
        onClose={() => setIsLogoutModalOpen(false)}
        onConfirmLogout={handleLogout}
      />
    </aside>
  );
};
