import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Search,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  MessageSquare,
  Code2,
  Users,
  Pin,
  Circle,
  Sparkles,
  ChevronDown,
  Sun,
  Moon,
  Trash2,
  MessageCircle,
} from "lucide-react";
import EchoLogo from "./EchoLogo";
import { useTheme } from "./ThemeProvider";

const navItems = [
  { label: "Chat", icon: MessageSquare },
  { label: "API", icon: Code2 },
  { label: "Community", icon: Users },
];

function groupConversations(conversations) {
  const groups = { Pinned: [], Today: [], Yesterday: [], Earlier: [] };
  const now = new Date();
  const startOf = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const today = startOf(now);
  const yest = today - 86400000;
  const week = today - 7 * 86400000;
  (conversations || []).forEach((c) => {
    const t = new Date(c.created_date || c.updated_date || Date.now()).getTime();
    if (c.pinned) groups.Pinned.push(c);
    else if (t >= today) groups.Today.push(c);
    else if (t >= yest) groups.Yesterday.push(c);
    else if (t >= week) groups.Earlier.push(c);
  });
  return groups;
}

export default function Sidebar({
  collapsed,
  onToggle,
  onNewChat,
  activeNav,
  onSelectNav,
  conversations,
  activeId,
  onSelectConversation,
  onDeleteConversation,
  loading,
}) {
  const { theme, toggle } = useTheme();
  const groups = groupConversations(conversations);
  const hasAny = (conversations || []).length > 0;

  return (
    <motion.aside
      initial={false}
      animate={{ width: collapsed ? 72 : 288 }}
      transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
      className="echo-aside relative z-20 flex h-full shrink-0 flex-col border-r echo-border"
    >
      {/* Top row */}
      <div className="flex items-center gap-2 px-4 pt-5">
        <AnimatePresence>
          {!collapsed && (
            <motion.div
              initial={{ opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -8 }}
              className="flex items-center gap-2"
            >
              <EchoLogo size={26} animated glow />
              <span className="echo-text text-[17px] font-semibold tracking-tight">Echo</span>
            </motion.div>
          )}
        </AnimatePresence>
        <div className={`flex items-center gap-1 ${collapsed ? "mx-auto" : "ml-auto"}`}>
          <IconBtn label="Search">
            <Search size={16} />
          </IconBtn>
          <IconBtn label="Toggle theme" onClick={toggle}>
            <AnimatePresence mode="wait" initial={false}>
              {theme === "dark" ? (
                <motion.span key="sun" initial={{ rotate: -90, opacity: 0 }} animate={{ rotate: 0, opacity: 1 }} exit={{ rotate: 90, opacity: 0 }}>
                  <Sun size={16} />
                </motion.span>
              ) : (
                <motion.span key="moon" initial={{ rotate: 90, opacity: 0 }} animate={{ rotate: 0, opacity: 1 }} exit={{ rotate: -90, opacity: 0 }}>
                  <Moon size={16} />
                </motion.span>
              )}
            </AnimatePresence>
          </IconBtn>
          <IconBtn label="Toggle sidebar" onClick={onToggle}>
            {collapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
          </IconBtn>
        </div>
      </div>

      {/* New chat */}
      <div className="px-3 pt-4">
        <motion.button
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          onClick={onNewChat}
          className={`group relative flex items-center gap-2 rounded-2xl border echo-border echo-surface px-3.5 py-2.5 text-sm font-medium echo-text transition-all hover:border-[rgba(var(--echo-accent-rgb),0.4)] hover:shadow-[0_4px_20px_-8px_rgba(var(--echo-accent-rgb),0.5)] ${
            collapsed ? "mx-auto w-11 justify-center px-0" : "w-full"
          }`}
        >
          <Plus size={17} style={{ color: "rgb(var(--echo-accent-rgb))" }} />
          {!collapsed && <span>New Chat</span>}
          {!collapsed && (
            <span className="ml-auto rounded-md border echo-border px-1.5 py-0.5 text-[10px] echo-muted">
              ⌘K
            </span>
          )}
        </motion.button>
      </div>

      {/* Nav */}
      <nav className="px-3 pt-4">
        {navItems.map((it) => (
          <NavRow
            key={it.label}
            icon={it.icon}
            label={it.label}
            collapsed={collapsed}
            active={activeNav === it.label}
            onClick={() => onSelectNav?.(it.label)}
          />
        ))}
      </nav>

      {/* History */}
      <div className="echo-scroll mt-4 flex-1 overflow-y-auto px-3 pb-2">
        <AnimatePresence mode="wait">
          {!collapsed &&
            (loading ? (
              <motion.div key="loading" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="space-y-2 px-2 pt-2">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="h-7 animate-pulse rounded-lg" style={{ background: "rgba(var(--echo-accent-rgb),0.08)", width: `${80 - i * 15}%` }} />
                ))}
              </motion.div>
            ) : hasAny ? (
              <motion.div key="list" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                {Object.entries(groups).map(([section, items]) =>
                  items.length ? (
                    <div key={section} className="mb-3">
                      <div className="flex items-center gap-1.5 px-2 pb-1.5 text-[11px] font-medium uppercase tracking-wider echo-muted">
                        {section === "Pinned" && <Pin size={11} />}
                        {section}
                      </div>
                      {items.map((c) => (
                        <ConvRow
                          key={c.id}
                          conv={c}
                          active={activeId === c.id}
                          onSelect={onSelectConversation}
                          onDelete={onDeleteConversation}
                        />
                      ))}
                    </div>
                  ) : null
                )}
              </motion.div>
            ) : (
              <motion.div
                key="empty"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="mx-2 mt-3 rounded-2xl border echo-border echo-surface px-3.5 py-5 text-center"
              >
                <div className="mx-auto mb-2 flex h-9 w-9 items-center justify-center rounded-full" style={{ background: "rgba(var(--echo-accent-rgb),0.12)" }}>
                  <MessageCircle size={16} style={{ color: "rgb(var(--echo-accent-rgb))" }} />
                </div>
                <p className="text-[12.5px] echo-muted leading-relaxed">
                  No conversations yet.<br />Start a new chat to begin.
                </p>
              </motion.div>
            ))}
        </AnimatePresence>
      </div>

      {/* Upgrade card */}
      <div className="px-3 pb-3">
        <AnimatePresence>
          {!collapsed && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              className="relative overflow-hidden rounded-2xl border p-3.5"
              style={{ borderColor: "rgba(var(--echo-accent-rgb),0.25)", background: "linear-gradient(135deg, rgba(179,136,255,0.12), rgba(124,77,255,0.05))" }}
            >
              <div className="absolute -right-6 -top-6 h-20 w-20 rounded-full blur-2xl" style={{ background: "rgba(var(--echo-accent-rgb),0.25)" }} />
              <div className="relative flex items-center gap-2">
                <Sparkles size={15} style={{ color: "rgb(var(--echo-accent-rgb))" }} />
                <span className="text-[13px] font-semibold echo-text">Upgrade to Pro</span>
              </div>
              <p className="echo-muted relative mt-1 text-[11.5px] leading-relaxed">
                Unlock advanced models, longer memory & priority speed.
              </p>
              <motion.button
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.97 }}
                className="relative mt-2.5 w-full rounded-lg py-2 text-[12.5px] font-semibold text-white"
                style={{ background: "linear-gradient(90deg, rgb(var(--echo-accent-rgb)), rgb(var(--echo-accent-deep-rgb)))", boxShadow: "0 4px 16px -4px rgba(124,77,255,0.6)" }}
              >
                Upgrade to Pro
              </motion.button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* User profile */}
      <div className="echo-border border-t px-3 py-3">
        <motion.button
          whileHover={{ backgroundColor: "rgba(var(--echo-accent-rgb),0.06)" }}
          className={`flex w-full items-center gap-2.5 rounded-lg p-2 ${collapsed ? "justify-center" : ""}`}
        >
          <div className="relative h-8 w-8 shrink-0 overflow-hidden rounded-full" style={{ boxShadow: "0 0 0 2px rgba(var(--echo-accent-rgb),0.3)" }}>
            <UserAvatar />
          </div>
          {!collapsed && (
            <>
              <div className="flex-1 text-left">
                <div className="echo-text text-[13px] font-medium">You</div>
                <div className="echo-muted text-[11px]">Free plan</div>
              </div>
              <ChevronDown size={15} className="echo-muted" />
            </>
          )}
        </motion.button>
      </div>
    </motion.aside>
  );
}

function UserAvatar() {
  // Real avatar from the logged-in user; graceful fallback to a monogram.
  const [src, setSrc] = useState(null);
  return src ? (
    <img src={src} alt="You" className="h-full w-full object-cover" onError={() => setSrc(null)} />
  ) : (
    <div className="flex h-full w-full items-center justify-center text-[13px] font-semibold text-white" style={{ background: "linear-gradient(135deg, rgb(var(--echo-accent-rgb)), rgb(var(--echo-accent-deep-rgb)))" }}>
      U
    </div>
  );
}

function IconBtn({ children, label, onClick }) {
  return (
    <motion.button
      whileHover={{ scale: 1.08 }}
      whileTap={{ scale: 0.94 }}
      onClick={onClick}
      aria-label={label}
      title={label}
      className="echo-muted flex h-8 w-8 items-center justify-center rounded-lg transition-colors hover:bg-[rgba(var(--echo-accent-rgb),0.08)] hover:echo-text"
    >
      {children}
    </motion.button>
  );
}

function NavRow({ icon: Icon, label, collapsed, active, onClick }) {
  return (
    <motion.button
      whileHover={{ x: collapsed ? 0 : 2 }}
      onClick={onClick}
      className={`relative flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-[13.5px] transition-colors ${
        active ? "echo-text" : "echo-muted hover:echo-text"
      } ${collapsed ? "justify-center" : ""}`}
    >
      {active && (
        <motion.div
          layoutId="navActive"
          className="absolute inset-0 rounded-lg"
          style={{ background: "rgba(var(--echo-accent-rgb),0.1)", boxShadow: "inset 0 0 0 1px rgba(var(--echo-accent-rgb),0.3)" }}
          transition={{ type: "spring", stiffness: 400, damping: 32 }}
        />
      )}
      <Icon size={16} className="relative z-10" style={active ? { color: "rgb(var(--echo-accent-rgb))" } : undefined} />
      {!collapsed && <span className="relative z-10">{label}</span>}
    </motion.button>
  );
}

function ConvRow({ conv, active, onSelect, onDelete }) {
  const [hover, setHover] = useState(false);
  return (
    <motion.div
      onHoverStart={() => setHover(true)}
      onHoverEnd={() => setHover(false)}
      onClick={() => onSelect?.(conv)}
      className={`group relative flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-[13px] transition-colors ${
        active ? "echo-text" : "echo-muted hover:echo-text"
      }`}
      style={active ? { background: "rgba(var(--echo-accent-rgb),0.08)" } : undefined}
    >
      {active && (
        <motion.span layoutId="convActiveBar" className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-full" style={{ background: "rgb(var(--echo-accent-rgb))" }} />
      )}
      <Circle size={9} className="shrink-0" style={{ color: active ? "rgb(var(--echo-accent-rgb))" : "rgba(var(--echo-muted-rgb),0.5)" }} />
      <span className="echo-text flex-1 truncate">{conv.title || "New chat"}</span>
      <AnimatePresence>
        {hover && (
          <motion.button
            initial={{ opacity: 0, scale: 0.6 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.6 }}
            onClick={(e) => { e.stopPropagation(); onDelete?.(conv); }}
            className="echo-muted hover:text-red-400 -mr-1 flex h-6 w-6 items-center justify-center rounded-md hover:bg-red-500/10"
            title="Delete conversation"
          >
            <Trash2 size={13} />
          </motion.button>
        )}
      </AnimatePresence>
    </motion.div>
  );
}