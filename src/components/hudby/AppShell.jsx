import { useState, useEffect } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { useQuery } from "@tanstack/react-query";
import {
  MessageSquare,
  Code2,
  Bot,
  Plug,
  KeyRound,
  Wallet,
  Sparkles,
  BookOpen,
  Settings,
  PanelLeftClose,
  Sun,
  Moon,
  Menu,
  X,
  Users,
  Gift,
  Search,
  ArrowRight,
  FileText,
  RefreshCw,
  Clapperboard,
  Image as ImageIcon,
} from "lucide-react";
import HudbyLogo from "./HudbyLogo";
import LanguageSwitcher from "./LanguageSwitcher";
import LanguageInitializer from "@/components/hudby/LanguageInitializer";
import { useTheme } from "./ThemeProvider";
import { base44 } from "@/api/base44Client";
import { supabase } from "@/lib/supabaseClient";
import { dicebearAvatarUrl, randomAvatarSeed } from "@/lib/dicebearAvatars";
import { useT } from "@/lib/i18n";
import { preloadRoute } from "@/lib/routePreload";

const SIDEBAR_STORAGE_KEY = "hudby:sidebar-collapsed";
const EMPTY_COMMAND_DATA = { chats: [], projects: [], sources: [], connectors: [] };

const mainNav = [
  { to: "/chat", key: "nav.chat", label: "Chat", icon: MessageSquare },
  { to: "/code", key: "nav.code", label: "Code", icon: Code2 },
  { to: "/image", key: "nav.image", label: "Image", icon: ImageIcon },
  { to: "/video", key: "nav.video", label: "Video", icon: Clapperboard },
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

function readStoredCollapsed() {
  try {
    const stored = localStorage.getItem(SIDEBAR_STORAGE_KEY);
    if (stored === "1") return true;
    if (stored === "0") return false;
  } catch { /* storage unavailable */ }
  return window.innerWidth < 1100;
}

export default function AppShell({ children }) {
  // The user's own sidebar choice is remembered across sessions; until they choose, it follows screen width.
  const [collapsed, setCollapsed] = useState(readStoredCollapsed);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [commandQuery, setCommandQuery] = useState("");
  const [commandActiveIndex, setCommandActiveIndex] = useState(0);
  const { theme, toggle } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const [profileAvatarUrl, setProfileAvatarUrl] = useState("");
  const [avatarSaving, setAvatarSaving] = useState(false);
  const [walletBalance, setWalletBalance] = useState(null);
  const [walletLoaded, setWalletLoaded] = useState(false);

  const toggleCollapsed = () => {
    const next = !collapsed;
    setCollapsed(next);
    try { localStorage.setItem(SIDEBAR_STORAGE_KEY, next ? "1" : "0"); } catch { /* storage unavailable */ }
  };

  // Personal records for the Command-K overlay. Loaded only while it is open and cached for a minute,
  // so reopening it no longer re-runs five queries. The cache is keyed by user id so one account's
  // chat titles can never be shown to another account in the same tab.
  const { data: commandData = EMPTY_COMMAND_DATA } = useQuery({
    queryKey: ["hudby-command-data", user?.id],
    enabled: commandOpen && !!user?.id,
    staleTime: 60_000,
    queryFn: async () => {
      const [chats, projects, sources, linkProjects, connectors] = await Promise.all([
        base44.entities.Conversation.filter({ status: { $ne: "deleted" } }, { sort: "-updated_date", limit: 100, fields: ["title"] }).catch(() => ({ items: [] })),
        base44.entities.CodeProject.filter({}, { sort: "-updated_date", limit: 200, fields: ["title", "mode", "status"] }).catch(() => ({ items: [] })),
        supabase.from("user_sources").select("id,title,source_type,source_url").order("created_at", { ascending: false }).limit(500).then((result) => result.data || []).catch(() => []),
        base44.entities.LinkProject.filter({}, { sort: "-created_date", limit: 200 }).catch(() => ({ items: [] })),
        base44.entities.ConnectorConnection.filter({ status: { $ne: "deleted" } }, { sort: "-created_date", limit: 100 }).catch(() => ({ items: [] })),
      ]);
      const legacySources = (linkProjects.items || []).flatMap((project) => (project.links || []).filter((link) => link.url).map((link) => ({
        id: "legacy-link:" + project.id + ":" + link.url,
        title: link.title || link.label || link.url,
        source_type: "link",
        source_url: link.url,
      })));
      return { chats: chats.items || [], projects: projects.items || [], sources: [...(sources || []), ...legacySources], connectors: connectors.items || [] };
    },
  });

  const commandItems = [...mainNav, ...accountNav, { to: "/settings?section=sources", label: "Sources", icon: FileText }]
    .filter((item) => !item.adminOnly || user?.role === "admin")
    .filter((item) => (item.label + " " + item.to).toLowerCase().includes(commandQuery.trim().toLowerCase()));
  const query = commandQuery.trim().toLowerCase();
  const matches = (value) => String(value || "").toLowerCase().includes(query);
  const commandResults = query ? [
    ...commandData.chats.filter((item) => matches(item.title)).map((item) => ({ kind: "Chats", label: item.title || "New chat", detail: "Conversation", icon: MessageSquare, to: "/chat?conversation=" + encodeURIComponent(item.id) })),
    ...commandData.projects.filter((item) => matches(item.title)).map((item) => ({ kind: "Projects", label: item.title || "Untitled project", detail: item.mode === "builder" ? "Webapp project" : "Code project", icon: Code2, to: "/code?project=" + encodeURIComponent(item.id) + "&mode=" + (item.mode === "builder" ? "builder" : "code") + (item.mode === "builder" ? "#VIBE" : "") })),
    ...commandData.sources.filter((item) => matches(item.title) || matches(item.source_type) || matches(item.source_url)).map((item) => ({ kind: "Sources", label: item.title || "Untitled source", detail: (item.source_type || "source") + " · Manage in Settings", icon: FileText, to: "/settings?section=sources&source=" + encodeURIComponent(item.id) })),
    ...commandData.connectors.filter((item) => matches(item.provider_name) || matches(item.description) || matches(item.category)).map((item) => ({ kind: "Connectors", label: item.provider_name || "Connector", detail: "Connected service · Manage connector", icon: Plug, to: "/connectors?manage=" + encodeURIComponent(item.id) })),
  ] : [];
  const selectableCount = commandItems.length + commandResults.length;

  // Resolve the profile first so role-based navigation (Admin) is never held up by the avatar lookup.
  useEffect(() => {
    let active = true;
    base44.auth.me().then((currentUser) => {
      if (active) setUser(currentUser);
    }).catch(() => {});
    supabase.auth.getUser().then(async (authResult) => {
      if (!active) return;
      const authUser = authResult.data?.user;
      let avatarUrl = authUser?.user_metadata?.avatar_url;
      if (!avatarUrl) {
        avatarUrl = dicebearAvatarUrl("voxel-art", randomAvatarSeed());
        setProfileAvatarUrl(avatarUrl);
        if (authUser) {
          const { error } = await supabase.auth.updateUser({ data: { avatar_url: avatarUrl } });
          if (error) console.error("Could not save default profile avatar:", error);
        }
      } else {
        setProfileAvatarUrl(avatarUrl);
      }
    }).catch(() => {});
    return () => { active = false; };
  }, []);

  const regenerateProfileAvatar = async () => {
    if (avatarSaving) return;
    setAvatarSaving(true);
    const nextUrl = dicebearAvatarUrl("voxel-art", randomAvatarSeed());
    try {
      const { error } = await supabase.auth.updateUser({ data: { avatar_url: nextUrl } });
      if (error) throw error;
      setProfileAvatarUrl(nextUrl);
    } catch (error) {
      console.error("Could not update profile avatar:", error);
    } finally { setAvatarSaving(false); }
  };

  useEffect(() => {
    let mounted = true;
    const refreshWallet = async () => {
      // Skip background polling while the tab is hidden; it refreshes again when the user returns.
      if (document.visibilityState === "hidden") return;
      try {
        const page = await base44.entities.Wallet.filter({}, { limit: 1 });
        if (!mounted) return;
        setWalletBalance(Number(page.items?.[0]?.balance || 0));
        setWalletLoaded(true);
      } catch {
        // Avoid showing an unverified out-of-credits state.
      }
    };
    const handleWalletUpdate = (event) => {
      const nextBalance = Number(event.detail?.balance);
      if (Number.isFinite(nextBalance)) {
        setWalletBalance(nextBalance);
        setWalletLoaded(true);
      } else {
        refreshWallet();
      }
    };
    refreshWallet();
    window.addEventListener("hudby-wallet-updated", handleWalletUpdate);
    window.addEventListener("focus", refreshWallet);
    document.addEventListener("visibilitychange", refreshWallet);
    const refreshInterval = window.setInterval(refreshWallet, 60000);
    return () => {
      mounted = false;
      window.removeEventListener("hudby-wallet-updated", handleWalletUpdate);
      window.removeEventListener("focus", refreshWallet);
      document.removeEventListener("visibilitychange", refreshWallet);
      window.clearInterval(refreshInterval);
    };
  }, []);

  useEffect(() => { setMobileOpen(false); }, [location.pathname]);

  // Global command search is available on every authenticated page.
  useEffect(() => {
    const handleGlobalSearch = (event) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setCommandQuery("");
        setCommandActiveIndex(0);
        setCommandOpen(true);
      }
      if (event.key === "Escape") {
        setCommandOpen(false);
        setMobileOpen(false);
      }
    };
    window.addEventListener("keydown", handleGlobalSearch);
    return () => window.removeEventListener("keydown", handleGlobalSearch);
  }, []);

  return (
    // 100dvh tracks the visible viewport on mobile browsers (100vh hides the bottom under the address bar);
    // h-screen stays as the fallback for browsers without dvh support.
    <div className="hudby-bg flex h-screen w-full overflow-hidden" style={{ height: "100dvh" }}>
      <LanguageInitializer />
      {/* Desktop sidebar */}
      <aside
        style={{ width: collapsed ? 64 : 240, transition: "width 300ms cubic-bezier(0.22, 1, 0.36, 1)" }}
        className="hudby-aside relative z-30 hidden h-full shrink-0 flex-col border-r hudby-border motion-reduce:!transition-none md:flex"
      >
        <SidebarContent collapsed={collapsed} onToggle={toggleCollapsed} theme={theme} toggleTheme={toggle} user={user} profileAvatarUrl={profileAvatarUrl} onRegenerateAvatar={regenerateProfileAvatar} avatarSaving={avatarSaving} />
      </aside>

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
              role="dialog" aria-modal="true" aria-label="Navigation"
              initial={{ x: -280 }} animate={{ x: 0 }} exit={{ x: -280 }}
              transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
              className="hudby-aside fixed left-0 top-0 z-50 flex h-full w-[240px] flex-col border-r hudby-border md:hidden"
            >
              <SidebarContent collapsed={false} onToggle={() => setMobileOpen(false)} theme={theme} toggleTheme={toggle} user={user} profileAvatarUrl={profileAvatarUrl} onRegenerateAvatar={regenerateProfileAvatar} avatarSaving={avatarSaving} mobile />
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {/* Main */}
      <div className="relative flex h-full min-w-0 flex-1 flex-col">
        {/* Mobile top bar */}
        <div className="hudby-glass hudby-border flex items-center justify-between border-b px-4 py-3 md:hidden">
          <button onClick={() => setMobileOpen(true)} aria-label="Open navigation menu" className="hudby-muted hover:hudby-text transition-colors">
            <Menu size={20} />
          </button>
          <div className="flex items-center gap-2">
            <HudbyLogo size={22} />
            <span className="hudby-text-bright text-[15px] font-semibold tracking-tight">HUDby</span>
          </div>
          <button onClick={toggle} aria-label="Toggle theme" className="hudby-muted hover:hudby-text transition-colors">
            {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
          </button>
        </div>
        <AnimatePresence initial={false}>
          {walletLoaded && walletBalance <= 0 && (
            <motion.div
              key="out-of-credits-banner"
              initial={{ opacity: 0, height: 0, y: -6 }}
              animate={{ opacity: 1, height: "auto", y: 0 }}
              exit={{ opacity: 0, height: 0, y: -6 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="relative z-20 shrink-0 overflow-hidden border-b"
              style={{
                borderColor: "rgb(var(--hudby-accent-rgb) / .22)",
                background: "linear-gradient(105deg, rgb(var(--hudby-accent-rgb) / .16) 0%, rgb(var(--hudby-accent-rgb) / .085) 48%, rgb(var(--hudby-surface-rgb) / .82) 100%)",
                boxShadow: "inset 0 1px 0 rgb(255 255 255 / .055), 0 8px 30px -24px rgb(var(--hudby-accent-rgb) / .55)",
                backdropFilter: "blur(18px) saturate(145%)",
              }}
              role="status"
              aria-live="polite"
            >
              <div className="mx-auto flex max-w-[1440px] flex-col items-stretch gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="relative flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-[14px] border"
                    style={{
                      borderColor: "rgb(var(--hudby-accent-rgb) / .34)",
                      background: "linear-gradient(145deg, rgb(var(--hudby-accent-rgb) / .28), rgb(var(--hudby-accent-rgb) / .10) 58%, rgb(255 255 255 / .045))",
                      boxShadow: "inset 0 1px 0 rgb(255 255 255 / .22), 0 5px 18px -8px rgb(var(--hudby-accent-rgb) / .65)",
                    }}>
                    <div className="absolute inset-0 opacity-70" style={{ background: "radial-gradient(circle at 28% 18%, rgb(255 255 255 / .24), transparent 56%)" }} />
                    <Sparkles size={21} strokeWidth={1.8} className="relative drop-shadow-[0_1px_5px_rgb(139_92_246_/_0.45)]" style={{ color: "rgb(var(--hudby-accent-bright-rgb))" }} />
                    <span className="absolute -right-0.5 -top-0.5 h-3 w-3 rounded-full border-2" style={{ borderColor: "rgb(var(--hudby-bg-rgb))", background: "rgb(var(--hudby-accent-bright-rgb))", boxShadow: "0 0 10px rgb(var(--hudby-accent-rgb) / .8)" }} />
                  </div>
                  <div className="min-w-0">
                    <div className="hudby-text-bright text-[13px] font-semibold tracking-tight">You're out of credits</div>
                    <div className="hudby-muted mt-0.5 text-[11.5px] leading-snug">Purchase credits to continue using Hudby AI.</div>
                  </div>
                </div>
                <NavLink
                  to="/billing"
                  className="group inline-flex min-h-9 shrink-0 items-center justify-center gap-2 rounded-lg border px-4 py-2 text-[12px] font-semibold text-white transition-all duration-150 hover:-translate-y-px hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/70 focus-visible:ring-offset-2"
                  style={{
                    borderColor: "rgb(var(--hudby-accent-rgb) / .42)",
                    background: "linear-gradient(135deg, rgb(var(--hudby-accent-bright-rgb)), rgb(var(--hudby-accent-rgb)))",
                    boxShadow: "0 5px 18px -8px rgb(var(--hudby-accent-rgb) / .85), inset 0 1px 0 rgb(255 255 255 / .22)",
                  }}
                >
                  Buy credits
                  <ArrowRight size={14} className="transition-transform group-hover:translate-x-0.5" />
                </NavLink>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        <div className="hudby-scroll min-h-0 flex-1 overflow-hidden">{children}</div>
      </div>
      <AnimatePresence>
        {commandOpen && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] flex items-start justify-center bg-black/55 px-4 pt-[12vh] backdrop-blur-sm"
            onMouseDown={(event) => { if (event.target === event.currentTarget) setCommandOpen(false); }}>
            <motion.div role="dialog" aria-modal="true" aria-label="Search" initial={{ opacity: 0, y: -10, scale: 0.985 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -8, scale: 0.985 }}
              transition={{ duration: 0.16 }} className="hudby-border hudby-surface w-full max-w-[560px] overflow-hidden rounded-2xl border shadow-2xl">
              <div className="flex items-center gap-3 border-b px-4 py-3.5 hudby-border">
                <Search size={17} className="hudby-muted shrink-0" />
                <input autoFocus value={commandQuery}
                  placeholder="Search pages and settings…" aria-label="Search pages"
                  onChange={(event) => { setCommandQuery(event.target.value); setCommandActiveIndex(0); }}
                  onKeyDown={(event) => {
                    if (event.key === "ArrowDown" && selectableCount) { event.preventDefault(); setCommandActiveIndex((index) => (index + 1) % selectableCount); }
                    if (event.key === "ArrowUp" && selectableCount) { event.preventDefault(); setCommandActiveIndex((index) => (index - 1 + selectableCount) % selectableCount); }
                    if (event.key === "Enter" && selectableCount) { event.preventDefault(); const target = [...commandItems, ...commandResults][commandActiveIndex] || [...commandItems, ...commandResults][0]; navigate(target.to); setCommandOpen(false); }
                  }}
                  className="hudby-text min-w-0 flex-1 bg-transparent text-[14px] outline-none placeholder:text-[rgb(var(--hudby-muted-rgb)/.8)]" />
                <kbd className="hudby-search-shortcut">ESC</kbd>
                <button type="button" onClick={() => setCommandOpen(false)} aria-label="Close search" className="hudby-muted flex h-7 w-7 items-center justify-center rounded-md hover:hudby-text"><X size={14} /></button>
              </div>
              <div className="hudby-scroll max-h-[min(58vh,480px)] overflow-y-auto p-2">
                {commandItems.length > 0 && <>
                  <div className="px-2 pb-2 pt-1 text-[9px] font-semibold uppercase tracking-[0.12em] hudby-muted">Navigate</div>
                  {commandItems.map((item, index) => (
                    <NavLink key={item.to} to={item.to} onClick={() => setCommandOpen(false)} onMouseEnter={() => { setCommandActiveIndex(index); preloadRoute(item.to); }}
                      className={"group flex items-center gap-3 rounded-lg px-3 py-2.5 text-[12.5px] transition-colors " + (commandActiveIndex === index ? "bg-[rgb(var(--hudby-surface-2-rgb))]" : "hover:bg-[rgb(var(--hudby-surface-2-rgb))]")}>
                      <span className="flex h-8 w-8 items-center justify-center rounded-lg hudby-surface-2 hudby-muted"><item.icon size={15} /></span>
                      <span className="hudby-text min-w-0 flex-1 font-medium">{item.label}</span>
                      <ArrowRight size={13} className="hudby-muted opacity-0 transition-opacity group-hover:opacity-100" />
                    </NavLink>
                  ))}
                </>}
                {commandResults.length > 0 && <>
                  <div className="px-2 pb-2 pt-3 text-[9px] font-semibold uppercase tracking-[0.12em] hudby-muted">Your workspace</div>
                  {commandResults.map((item, index) => {
                    const activeIndex = commandItems.length + index;
                    return <button key={item.kind + ":" + item.to} type="button" onClick={() => { navigate(item.to); setCommandOpen(false); }}
                      onMouseEnter={() => setCommandActiveIndex(activeIndex)}
                      className={"group flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-[12.5px] transition-colors " + (commandActiveIndex === activeIndex ? "bg-[rgb(var(--hudby-surface-2-rgb))]" : "hover:bg-[rgb(var(--hudby-surface-2-rgb))]")}>
                      <span className="flex h-8 w-8 items-center justify-center rounded-lg hudby-surface-2 hudby-muted"><item.icon size={15} /></span>
                      <span className="min-w-0 flex-1"><span className="hudby-text block truncate font-medium">{item.label}</span><span className="hudby-muted block truncate text-[10.5px]">{item.kind} · {item.detail}</span></span>
                      <ArrowRight size={13} className="hudby-muted opacity-0 transition-opacity group-hover:opacity-100" />
                    </button>;
                  })}
                </>}
                {selectableCount === 0 && (
                  <div className="px-3 py-8 text-center">
                    <div className="hudby-text text-[12px] font-medium">{query ? "No matching results" : "Search your workspace"}</div>
                    <div className="hudby-muted mt-1 text-[10.5px]">{query ? "Try a different search." : "Find pages, chats, projects, sources and connectors."}</div>
                  </div>
                )}
              </div>
              <div className="flex items-center justify-between border-t px-4 py-2.5 hudby-border">
                <span className="hudby-muted text-[10px]">↑ ↓ navigate · ↵ open · esc close</span>
                <span className="hudby-muted flex items-center gap-1 text-[10px]"><kbd className="hudby-search-shortcut">⌘</kbd><kbd className="hudby-search-shortcut">K</kbd> to open</span>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function SidebarContent({ collapsed, onToggle, theme, toggleTheme, user, profileAvatarUrl, onRegenerateAvatar, avatarSaving, mobile }) {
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
      <nav aria-label="Main" className="flex-1 space-y-1 px-2.5 pt-4">
        {mainNav.filter((it) => !it.adminOnly || user?.role === "admin").map((it) => (
          <NavLink
            key={it.to}
            to={it.to}
            title={collapsed ? t(it.key) : undefined}
            aria-label={collapsed ? t(it.key) : undefined}
            onMouseEnter={() => preloadRoute(it.to)}
            onFocus={() => preloadRoute(it.to)}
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
                aria-label="Toggle theme"
              >
                {theme === "dark" ? <Moon size={14} /> : <Sun size={14} />}
              </button>
              <NavLink
                to="/billing"
                onMouseEnter={() => preloadRoute("/billing")}
                className="hudby-glass-btn flex h-8 w-full items-center justify-center px-0 py-0"
                title={t("nav.billing")}
                aria-label={t("nav.billing")}
              >
                <Wallet size={14} />
              </NavLink>
              {accountNav.filter((it) => !it.button).map((it) => (
                <NavLink
                  key={it.to}
                  to={it.to}
                  onMouseEnter={() => preloadRoute(it.to)}
                  className={({ isActive }) =>
                    `flex h-8 w-full items-center justify-center rounded-lg transition-colors ${
                      isActive ? "hudby-text-bright" : "hudby-muted hover:hudby-text"
                    }`
                  }
                  title={t(it.key)}
                  aria-label={t(it.key)}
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
                  aria-label="Toggle theme"
                >
                  {theme === "dark" ? <Moon size={14} /> : <Sun size={14} />}
                </button>
              </div>
              <NavLink
                to="/billing"
                onMouseEnter={() => preloadRoute("/billing")}
                className="hudby-glass-btn flex w-full items-center justify-center gap-1.5 px-3 py-2 text-[12.5px]"
              >
                <Wallet size={14} /> <span>{t("nav.billing")}</span>
              </NavLink>
              {accountNav.filter((it) => !it.button).map((it) => (
                <NavLink
                  key={it.to}
                  to={it.to}
                  onMouseEnter={() => preloadRoute(it.to)}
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
          <div className="group relative h-8 w-8 shrink-0">
            <img src={profileAvatarUrl || dicebearAvatarUrl("voxel-art", user?.id || "hudby-user")} alt="Your profile avatar" className="h-8 w-8 rounded-full object-cover" />
            <button type="button" onClick={onRegenerateAvatar} disabled={avatarSaving} title="Generate a new profile picture" aria-label="Generate a new profile picture" className="absolute inset-0 flex items-center justify-center rounded-full bg-black/65 text-white opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 disabled:cursor-wait">
              <RefreshCw size={13} className={avatarSaving ? "animate-spin" : ""} />
            </button>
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
