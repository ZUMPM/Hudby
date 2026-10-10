import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Search, Plus, MessageCircle, Pin, Trash2, Circle, Edit3, Check, X,
} from "lucide-react";
import { base44 } from "@/api/base44Client";
import BotAvatar from "@/components/bots/BotAvatar";

function groupConversations(conversations) {
  const groups = { Pinned: [], Today: [], Yesterday: [], Earlier: [] };
  const now = new Date();
  const startOf = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const today = startOf(now);
  const yest = today - 86400000;
  (conversations || []).forEach((c) => {
    const t = new Date(c.updated_date || c.created_date || Date.now()).getTime();
    if (c.pinned) groups.Pinned.push(c);
    else if (t >= today) groups.Today.push(c);
    else if (t >= yest) groups.Yesterday.push(c);
    else groups.Earlier.push(c);
  });
  return groups;
}

export default function ChatSidebar({ conversations, activeId, onSelect, onNew, onDelete, onRename, loading, search, onSearch }) {
  const groups = groupConversations(conversations);
  const hasAny = (conversations || []).length > 0;

  return (
    <div className="flex h-full flex-col">
      {/* New chat */}
      <div className="px-3 pt-3">
        <motion.button
          whileHover={{ scale: 1.01 }} whileTap={{ scale: 0.99 }}
          onClick={onNew}
          className="hudby-text hudby-border hudby-surface flex w-full items-center gap-2 rounded-xl border px-3 py-2.5 text-[13.5px] font-medium transition-all hover:border-[rgba(var(--hudby-accent-rgb),0.35)] hover:shadow-[0_4px_16px_-8px_rgba(var(--hudby-accent-rgb),0.4)]"
        >
          <Plus size={16} style={{ color: "rgb(var(--hudby-accent-rgb))" }} />
          New Chat
        </motion.button>
      </div>

      {/* Search */}
      <div className="px-3 pt-3">
        <div className="relative">
          <Search size={14} className="hudby-muted absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => onSearch(e.target.value)}
            placeholder="Search conversations"
            className="hudby-text hudby-border hudby-surface-2 w-full rounded-lg border py-2 pl-8 pr-3 text-[13px] placeholder:text-[rgba(var(--hudby-muted-rgb),0.6)] focus:outline-none focus:border-[rgba(var(--hudby-accent-rgb),0.4)]"
          />
        </div>
      </div>

      {/* History */}
      <div className="hudby-scroll mt-3 flex-1 overflow-y-auto px-2 pb-2">
        <AnimatePresence mode="wait">
          {loading ? (
            <motion.div key="loading" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="space-y-2 px-2 pt-2">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-7 animate-pulse rounded-lg" style={{ background: "rgba(var(--hudby-accent-rgb),0.06)", width: `${85 - i * 12}%` }} />
              ))}
            </motion.div>
          ) : hasAny ? (
            <motion.div key="list" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              {Object.entries(groups).map(([section, items]) =>
                items.length ? (
                  <div key={section} className="mb-2">
                    <div className="hudby-muted flex items-center gap-1.5 px-2 pb-1 pt-2 text-[10.5px] font-semibold uppercase tracking-wider">
                      {section === "Pinned" && <Pin size={10} />}
                      {section}
                    </div>
                    {items.map((c) => (
                      <ConvRow key={c.id} conv={c} active={activeId === c.id} onSelect={onSelect} onDelete={onDelete} onRename={onRename} />
                    ))}
                  </div>
                ) : null
              )}
            </motion.div>
          ) : (
            <motion.div
              key="empty" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
              className="hudby-border hudby-surface mx-2 mt-3 rounded-xl border px-3.5 py-5 text-center"
            >
              <div className="mx-auto mb-2 flex h-8 w-8 items-center justify-center rounded-full" style={{ background: "rgba(var(--hudby-accent-rgb),0.1)" }}>
                <MessageCircle size={15} style={{ color: "rgb(var(--hudby-accent-rgb))" }} />
              </div>
              <p className="hudby-muted text-[12px] leading-relaxed">No conversations yet.<br />Start a new chat to begin.</p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

function ConvRow({ conv, active, onSelect, onDelete, onRename }) {
  const [hover, setHover] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState(conv.title);

  const commit = () => { setRenaming(false); if (name.trim() && name !== conv.title) onRename?.(conv, name.trim()); };

  return (
    <motion.div
      onHoverStart={() => setHover(true)} onHoverEnd={() => setHover(false)}
      onClick={() => !renaming && onSelect?.(conv)}
      className={`hudby-border group relative flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[13px] transition-colors ${
        active ? "hudby-text-bright border" : "border-transparent hudby-muted hover:hudby-text"
      }`}
      style={active ? { background: "rgba(var(--hudby-accent-rgb),0.07)" } : undefined}
    >
      {active && <motion.span layoutId="convBar" className="absolute left-0 top-1/2 h-4 w-[2.5px] -translate-y-1/2 rounded-full" style={{ background: "rgb(var(--hudby-accent-rgb))" }} />}
      {conv.bot_image ? (
        <BotAvatar image_url={conv.bot_image} name={conv.bot_name} size={20} />
      ) : (
        <Circle size={8} className="shrink-0" style={{ color: active ? "rgb(var(--hudby-accent-rgb))" : "rgba(var(--hudby-muted-rgb),0.4)" }} />
      )}
      {renaming ? (
        <div className="flex flex-1 items-center gap-1">
          <input
            autoFocus value={name} onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && commit()}
            onClick={(e) => e.stopPropagation()}
            className="hudby-text hudby-surface-3 w-full rounded border hudby-border bg-transparent px-1.5 py-0.5 text-[13px] focus:outline-none"
          />
          <button onClick={(e) => { e.stopPropagation(); commit(); }} className="text-[rgb(var(--hudby-success-rgb))]"><Check size={13} /></button>
          <button onClick={(e) => { e.stopPropagation(); setRenaming(false); setName(conv.title); }} className="hudby-muted"><X size={13} /></button>
        </div>
      ) : (
        <span className="flex-1 truncate">{conv.bot_name || conv.title || "New chat"}</span>
      )}
      <AnimatePresence>
        {hover && !renaming && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex items-center gap-0.5">
            <button onClick={(e) => { e.stopPropagation(); setRenaming(true); }} className="hudby-muted hover:hudby-text flex h-6 w-6 items-center justify-center rounded-md hover:bg-[rgba(var(--hudby-accent-rgb),0.1)]" title="Rename">
              <Edit3 size={12} />
            </button>
            <button onClick={(e) => { e.stopPropagation(); onDelete?.(conv); }} className="hudby-muted hover:text-[rgb(var(--hudby-danger-rgb))] flex h-6 w-6 items-center justify-center rounded-md hover:bg-[rgba(var(--hudby-danger-rgb),0.1)]" title="Delete">
              <Trash2 size={12} />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}