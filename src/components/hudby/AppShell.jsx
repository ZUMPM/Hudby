import { useState, useEffect } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  MessageSquare,
  Code2,
  Bot,
  Plug,
  KeyRound,
  Wallet,
  BookOpen,
  Settings,
  PanelLeftClose,
  Sun,
  Moon,
  Menu,
  X,
  Users,
  Gift,
} from "lucide-react";
import HudbyLogo from "./HudbyLogo";
import LanguageSwitcher from "./LanguageSwitcher";
import LanguageInitializer from "@/components/hudby/LanguageInitializer";
import { useTheme } from "./ThemeProvider";
import { base44 } from "@/api/base44Client";
import { useT } from "@/lib/i18n";

const mainNav = [
  { to: "/chat", key: "nav.chat", label: "Chat", icon: MessageSquare },
  { to: "/code", key: "nav.code", label: "Code", icon: Code2 },
  { to: "/bots", key: "nav.bots", label: "Bots", icon: Bot },
  { to: "/api-keys", key: "nav.apiKeys", label: "API Keys", icon: KeyRound },
  { to: "/connectors", key: "nav.connectors", label: "Connectors", icon: Plug },
  { to: "/admin", key: "nav.admin", label: "Admin", icon: Users, adminOnly: true },
];

// Account functions live in a box at the bottom, above the user profile.
const accountNav = [
  { to: "/billing", key: "nav.billing", label: "Billing", icon: Wallet, button: true },
  { to: "/affiliate", key: "nav.affiliate", label: "Affiliate", icon: Gift },
  { to: "/settings", key: "nav.settings", label: "Settings", icon: Settings },
  { to: "/docs", key: "nav.docs", label: "Docs", icon: BookOpen },
];

export default function AppShell({ children }) {
  const [collapsed, setCollapsed] = useState(window.innerWidth < 1100);
  const [mobileOpen, setMobileOpen] = useState(false);
  const { theme, toggle } = useTheme();
  const location = useLocation();
  const [user, setUser] = useState(null);

  useEffect(() => {
    base44.auth.me().then(setUser).catch(() => {});
  }, []);

  useEffect(() => { setMobileOpen(false); }, [location.pathname]);

  // One consistent shortcut across pages and open popovers/dialogs.
  useEffect(() => {
    const handleGlobalSearch = (event) => {
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "k") return;
      const candidates = Array.from(document.querySelectorAll(
        'input[type="search"], input[placeholder*="search" i], input[aria-label*="search" i], textarea[placeholder*="search" i]'
      )).filter((element) => !element.disabled && element.getClientRects().length > 0);
      if (!candidates.length) return;
      const score = (element) => element.closest('[role="dialog"], .hudby-popover-panel, [data-state="open"]') ? 2 : 1;
      candidates.sort((a, b) => score(b) - score(a));
      event.preventDefault();
      candidates[0].focus();
      candidates[0].select?.();
    };
    window.addEventListener("keydown", handleGlobalSearch);
    return () => window.removeEventListener("keydown", handleGlobalSearch);
  }, []);

  return (
    <div className="hudby-bg flex h-screen w-screen overflow-hidden">
      <LanguageInitializer />
      {/* Desktop sidebar */}
      <motion.aside
        initial={false}
        animate={{ width: collapsed ? 64 : 240 }}
        transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
        className="hudby-aside relative z-30 hidden h-full shrink-0 flex-col border-r hudby-border md:flex"
      >
        <SidebarContent collapsed={collapsed} onToggle={() => setCollapsed((c) => !c)} theme={theme} toggleTheme={toggle} user={user} />
      </motion.aside>

      {/* Mobile sidebar */}
      <AnimatePresence>
        {mobileOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => setMobileOpen(false)}
              className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm md:hidden"
            />
            <motion.aside
              initial={{ x: -280 }} animate={{ x: 0 }} exit={{ x: -280 }}
              transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
              className="hudby-aside fixed left-0 top-0 z-50 flex h-full w-[240px] flex-col border-r hudby-border md:hidden"
            >
              <SidebarContent collapsed={false} onToggle={() => setMobileOpen(false)} theme={theme} toggleTheme={toggle} user={user} mobile />
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {/* Main */}
      <div className="relative flex h-full min-w-0 flex-1 flex-col">
        {/* Mobile top bar */}
        <div className="hudby-glass hudby-border flex items-center justify-between border-b px-4 py-3 md:hidden">
          <button onClick={() => setMobileOpen(true)} className="hudby-muted hover:hudby-text transition-colors">
            <Menu size={20} />
          </button>
          <div className="flex items-center gap-2">
            <HudbyLogo size={22} />
            <span className="hudby-text-bright text-[15px] font-semibold tracking-tight">HUDby</span>
          </div>
          <button onClick={toggle} className="hudby-muted hover:hudby-text transition-colors">
            {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
          </button>
        </div>
        <div className="hudby-scroll flex-1 overflow-hidden">{children}</div>
      </div>
    </div>
  );
}

function SidebarContent({ collapsed, onToggle, theme, toggleTheme, user, mobile }) {
  const t = useT();
  return (
    <>
      {/* Logo row */}
      <div className="flex items-center gap-2.5 px-4 pt-5 pb-2">
        {collapsed ? (
          <button onClick={onToggle} className="mx-auto" aria-label="Expand sidebar">
            <HudbyLogo size={28} animated />
          </button>
        ) : (
          <HudbyLogo size={28} animated />
        )}
        <AnimatePresence>
          {!collapsed && (
            <motion.div
              initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -6 }}
              className="flex items-center gap-2"
            >
              <span className="hudby-text-bright text-[16px] font-semibold tracking-tight">HUDby</span>
            </motion.div>
          )}
        </AnimatePresence>
        {!mobile && !collapsed && (
          <button
            onClick={onToggle}
            className="hudby-muted hover:hudby-text ml-auto flex h-7 w-7 items-center justify-center rounded-md transition-colors hover:bg-[rgba(var(--hudby-accent-rgb),0.08)]"
            aria-label="Collapse sidebar"
          >
            <PanelLeftClose size={15} />
          </button>
        )}
      </div>

      {/* Nav */}
      <nav className="flex-1 space-y-1 px-2.5 pt-4">
        {mainNav.filter((it) => !it.adminOnly || user?.role === "admin").map((it) => (
          <NavLink
            key={it.to}
            to={it.to}
            className={({ isActive }) =>
              `group relative flex items-center gap-3 rounded-lg px-2.5 py-2 text-[13.5px] font-medium transition-colors ${
                isActive ? "hudby-text-bright" : "hudby-muted hover:hudby-text"
              } ${collapsed ? "justify-center" : ""}`
            }
          >
            {({ isActive }) => (
              <>
                {isActive && (
                  <motion.div
                    layoutId="navActiveBg"
                    className="absolute inset-0 rounded-lg"
                    style={{ background: "rgba(var(--hudby-accent-rgb),0.1)", boxShadow: "inset 0 0 0 1px rgba(var(--hudby-accent-rgb),0.25)" }}
                    transition={{ type: "spring", stiffness: 400, damping: 30 }}
                  />
                )}
                <it.icon size={17} className="relative z-10" style={isActive ? { color: "rgb(var(--hudby-accent-rgb))" } : undefined} />
                {!collapsed && <span className="relative z-10">{t(it.key)}</span>}
              </>
            )}
          </NavLink>
        ))}
      </nav>

      {/* Account + user */}
      <div className="hudby-border border-t px-2.5 py-2.5">
        <div className="hudby-surface-2 hudby-border mb-2 space-y-1 rounded-xl border p-1.5">
          {collapsed ? (
            <>
              <LanguageSwitcher collapsed />
              <button
                onClick={toggleTheme}
                className="hudby-muted hover:hudby-text hudby-surface-3 hudby-border flex h-8 w-full items-center justify-center rounded-lg border transition-colors"
                title="Theme"
              >
                {theme === "dark" ? <Moon size={14} /> : <Sun size={14} />}
              </button>
              <NavLink
                to="/billing"
                className="hudby-glass-btn flex h-8 w-full items-center justify-center px-0 py-0"
                title={t("nav.billing")}
              >
                <Wallet size={14} />
              </NavLink>
              {accountNav.filter((it) => !it.button).map((it) => (
                <NavLink
                  key={it.to}
                  to={it.to}
                  className={({ isActive }) =>
                    `flex h-8 w-full items-center justify-center rounded-lg transition-colors ${
                      isActive ? "hudby-text-bright" : "hudby-muted hover:hudby-text"
                    }`
                  }
                  title={t(it.key)}
                >
                  {({ isActive }) => (
                    <it.icon size={14} style={isActive ? { color: "rgb(var(--hudby-accent-rgb))" } : undefined} />
                  )}
                </NavLink>
              ))}
            </>
          ) : (
            <>
              <div className="flex items-center gap-1.5">
                <div className="flex-1">
                  <LanguageSwitcher />
                </div>
                <button
                  onClick={toggleTheme}
                  className="hudby-muted hover:hudby-text hudby-surface-3 hudby-border flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition-colors"
                  title="Theme"
                >
                  {theme === "dark" ? <Moon size={14} /> : <Sun size={14} />}
                </button>
              </div>
              <NavLink
                to="/billing"
                className="hudby-glass-btn flex w-full items-center justify-center gap-1.5 px-3 py-2 text-[12.5px]"
              >
                <Wallet size={14} /> <span>{t("nav.billing")}</span>
              </NavLink>
              {accountNav.filter((it) => !it.button).map((it) => (
                <NavLink
                  key={it.to}
                  to={it.to}
                  className={({ isActive }) =>
                    `flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-[12.5px] font-medium transition-colors ${
                      isActive ? "hudby-text-bright" : "hudby-muted hover:hudby-text"
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      <it.icon size={14} style={isActive ? { color: "rgb(var(--hudby-accent-rgb))" } : undefined} />
                      <span>{t(it.key)}</span>
                    </>
                  )}
                </NavLink>
              ))}
            </>
          )}
        </div>

        <div className={`flex items-center gap-2.5 ${collapsed ? "justify-center" : ""}`}>
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[12px] font-semibold text-white"
            style={{ background: "linear-gradient(135deg, rgb(var(--hudby-accent-rgb)), rgb(var(--hudby-accent-deep-rgb)))" }}>
            {(user?.full_name?.[0] || user?.email?.[0] || "U").toUpperCase()}
          </div>
          {!collapsed && (
            <div className="min-w-0 flex-1">
              <div className="hudby-text-bright truncate text-[13px] font-medium">{user?.full_name || user?.email?.split("@")[0] || "You"}</div>
              <div className="hudby-muted truncate text-[11px]">{user?.email || ""}</div>
            </div>
          )}
        </div>
      </div>
    </>
  );
}