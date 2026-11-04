import { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Bot as BotIcon, Check, X, Loader2, Search } from "lucide-react";
import { base44 } from "@/api/base44Client";
import BotAvatar from "@/components/bots/BotAvatar";
import { useChatPalette } from "./chatPalette";

// Palette provided by useChatPalette() below.

// Bot picker for the chat composer. Created = your own bots; Discover = public directory.
// Selecting a bot routes the conversation through that bot's persona; unselecting reverts.
export default function BotPicker({ botContext, onSelect, onClear }) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState("created");
  const [search, setSearch] = useState("");
  const [bots, setBots] = useState([]);
  const [loading, setLoading] = useState(true);
  const [meId, setMeId] = useState(null);
  const ref = useRef(null);
  const active = !!botContext;
  const C = useChatPalette();

  useEffect(() => {
    base44.auth.me().then((u) => setMeId(u?.id || null)).catch(() => setMeId(null));
  }, []);

  const load = async () => {
    setLoading(true);
    try {
      if (tab === "created") {
        if (!meId) { setBots([]); setLoading(false); return; }
        const page = await base44.entities.Bot.filter(
          { user_id: meId },
          { sort: "-created_date", limit: 100, fields: ["name", "description", "image_url"] }
        );
        setBots(page.items || []);
      } else {
        const res = await base44.functions.invoke("botDirectory", { action: "discover", limit: 50 });
        setBots(res.data?.bots || []);
      }
    } catch { setBots([]); }
    finally { setLoading(false); }
  };

  useEffect(() => { if (open && (tab !== "created" || meId)) load(); }, [open, tab, meId]);

  useEffect(() => {
    const h = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);

  const q = search.toLowerCase();
  const filtered = q
    ? bots.filter((b) => (b.name || "").toLowerCase().includes(q) || (b.description || "").toLowerCase().includes(q))
    : bots;

  return (
    <div className="relative" ref={ref}>
      <motion.button
        whileHover={{ scale: 1.1 }} whileTap={{ scale: 0.9 }}
        onClick={() => setOpen((o) => !o)}
        title="Bot" aria-label="Bot"
        className="flex h-8 w-8 items-center justify-center rounded-lg transition-colors"
        style={{
          color: active ? C.sparkle : C.icon,
          background: active ? "rgba(139,92,246,0.18)" : "transparent",
        }}
      >
        <BotIcon size={16} />
      </motion.button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 8, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.96 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className="hudby-popover-panel absolute bottom-full left-0 z-40 mb-2 w-72 overflow-hidden rounded-xl border shadow-2xl"
            style={{ background: C.bg, borderColor: C.border }}
          >
            {/* Active bot banner */}
            {active && (
              <div className="flex items-center gap-2.5 border-b px-2.5 py-2" style={{ borderColor: C.border, background: "rgba(139,92,246,0.1)" }}>
                <BotAvatar image_url={botContext.image} name={botContext.name} size={26} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[12px] font-semibold" style={{ color: C.text }}>{botContext.name}</div>
                  <div className="text-[10px]" style={{ color: C.muted }}>Active in this chat</div>
                </div>
                <button
                  onClick={() => { onClear?.(); }}
                  className="flex h-6 w-6 items-center justify-center rounded-md transition-colors hover:bg-[rgba(248,113,113,0.15)]"
                  style={{ color: C.muted }}
                  title="Unselect bot"
                >
                  <X size={13} />
                </button>
              </div>
            )}

            {/* Tabs */}
            <div className="hudby-popup-tabs flex gap-1 px-2 pt-2">
              {[
                    { id: "created", label: "Created" },
                    { id: "discover", label: "Discover" },
                  ].map((t) => (
                <button
                  key={t.id}
                  onClick={() => setTab(t.id)}
                  className="flex-1 rounded-lg py-1.5 text-[12px] font-medium transition-colors"
                  style={{
                    color: tab === t.id ? C.text : C.muted,
                    background: tab === t.id ? "rgba(139,92,246,0.18)" : "transparent",
                  }}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {/* Search */}
            <div className="px-2 py-2">
              <div className="relative">
                <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2" style={{ color: C.muted }} />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search bots…"
                  className="hudby-search-input w-full rounded-lg border bg-transparent py-1.5 pl-7 pr-3 text-[12px] outline-none"
                  style={{ borderColor: C.border, color: C.text }}
                />
              </div>
            </div>

            {/* List */}
            <div className="max-h-56 overflow-y-auto px-1.5 pb-1.5 [scrollbar-width:thin]">
              {loading ? (
                <div className="flex items-center justify-center py-5">
                  <Loader2 size={16} className="animate-spin" style={{ color: C.muted }} />
                </div>
              ) : filtered.length === 0 ? (
                <p className="px-2 py-4 text-center text-[12px]" style={{ color: C.muted }}>
                  {tab === "created" ? "You haven't created any bots yet." : "No bots found."}
                </p>
              ) : (
                filtered.map((b) => {
                  const selected = botContext?.id === b.id;
                  return (
                    <button
                      key={b.id}
                      onClick={() => onSelect?.({ id: b.id, name: b.name, image_url: b.image_url, description: b.description })}
                      className="flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left transition-colors hover:bg-[rgba(74,56,117,0.25)]"
                    >
                      <BotAvatar image_url={b.image_url} name={b.name} size={24} />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[12.5px] font-medium" style={{ color: C.text }}>{b.name}</div>
                        {b.description && <div className="truncate text-[10.5px]" style={{ color: C.muted }}>{b.description}</div>}
                      </div>
                      {selected && <Check size={14} style={{ color: C.sparkle }} />}
                    </button>
                  );
                })
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}