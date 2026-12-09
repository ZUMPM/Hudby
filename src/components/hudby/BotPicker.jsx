import { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Bot as BotIcon, Check, X, Loader2, Search, ChevronLeft, ChevronRight } from "lucide-react";
import { base44 } from "@/api/base44Client";
import BotAvatar from "@/components/bots/BotAvatar";
import { useChatPalette } from "./chatPalette";

// Palette provided by useChatPalette() below.

// Bot picker for the chat composer. Created = your own bots; Discover = public directory.
// Selecting a bot routes the conversation through that bot's persona; unselecting reverts.
export default function BotPicker({ botContext, onSelect, onClear, menuItem = false, panel = false, onBack }) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState("created");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const [bots, setBots] = useState([]);
  const [loading, setLoading] = useState(true);
  const [meId, setMeId] = useState(null);
  const ref = useRef(null);
  const active = !!botContext;
  const C = useChatPalette();

  useEffect(() => {
    base44.auth.me().then((u) => setMeId(u?.id || null)).catch(() => { setMeId(null); setLoading(false); });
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

  useEffect(() => { if ((open || panel) && (tab !== "created" || meId)) load(); }, [open, panel, tab, meId]);

  useEffect(() => {
    const h = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);

  const q = search.toLowerCase();
  const filtered = q
    ? bots.filter((b) => (b.name || "").toLowerCase().includes(q) || (b.description || "").toLowerCase().includes(q))
    : bots;
  const pageCount = Math.max(1, Math.ceil(filtered.length / 15));
  const visibleBots = filtered.slice(page * 15, (page + 1) * 15);

  if (panel) {
    const selected = (bot) => botContext?.id === bot?.id;
    const toggleBot = (bot) => selected(bot)
      ? onClear?.()
      : onSelect?.({ id: bot.id, name: bot.name, image_url: bot.image_url, description: bot.description });
    const renderBot = (bot) => {
      const on = selected(bot);
      return (
        <div key={bot.id} className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 transition-colors hover:bg-[rgba(139,92,246,0.08)]">
          <BotAvatar image_url={bot.image_url || bot.image} name={bot.name} size={21} />
          <div className="min-w-0 flex-1">
            <div className="truncate text-[11.5px] font-medium" style={{ color: C.text }}>{bot.name || "Untitled bot"}</div>
            {bot.description && <div className="truncate text-[9.5px]" style={{ color: C.muted }}>{bot.description}</div>}
          </div>
          <button type="button" role="switch" aria-checked={on} aria-label={`Use ${bot.name || "bot"} in this chat`} onClick={() => toggleBot(bot)}
            className="relative h-[18px] w-[31px] shrink-0 rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/60"
            style={{ background: on ? C.sparkle : "rgba(127,127,127,0.28)" }}>
            <span className="absolute top-[3px] h-3 w-3 rounded-full bg-white shadow-sm transition-transform" style={{ left: 3, transform: on ? "translateX(13px)" : "translateX(0)" }} />
          </button>
        </div>
      );
    };
    return (
      <div className="min-w-0">
        <div className="flex items-center gap-2 border-b px-2 pb-2.5 pt-1" style={{ borderColor: C.border }}>
          <button type="button" onClick={onBack} aria-label="Back to tools" className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-colors hover:bg-[rgba(139,92,246,0.12)]" style={{ color: C.icon }}><ChevronLeft size={15} /></button>
          <div className="min-w-0 flex-1">
            <div className="text-[12px] font-semibold" style={{ color: C.text }}>Bots</div>
            <div className="text-[10px]" style={{ color: C.muted }}>Choose one bot for this chat</div>
          </div>
          {botContext && <span className="rounded-md px-1.5 py-1 text-[10px] font-medium" style={{ color: C.sparkle, background: "rgba(139,92,246,0.10)" }}>1 on</span>}
        </div>
        {botContext && <div className="border-b px-1 py-1" style={{ borderColor: C.border }}>
          {renderBot({ id: botContext.id, name: botContext.name, image_url: botContext.image || botContext.image_url, description: botContext.description })}
        </div>}
        <div className="hudby-popup-tabs flex gap-1 px-2 pt-2">
          {[{ id: "created", label: "My bots" }, { id: "discover", label: "Discover" }].map((item) => (
            <button key={item.id} type="button" onClick={() => { setTab(item.id); setPage(0); }}
              className="flex-1 rounded-lg py-1.5 text-[11px] font-medium transition-colors"
              style={{ color: tab === item.id ? C.text : C.muted, background: tab === item.id ? "rgba(139,92,246,0.16)" : "transparent" }}>{item.label}</button>
          ))}
        </div>
        <div className="hudby-popup-search"><Search size={13} /><input value={search} onChange={(event) => { setSearch(event.target.value); setPage(0); }} placeholder="Find a bot…" aria-label="Find a bot" className="hudby-search-input" />{search && <button type="button" onClick={() => setSearch("")} aria-label="Clear search"><X size={12} /></button>}</div>
        <div className="hudby-scroll max-h-[min(42vh,320px)] overflow-y-auto px-1 pb-1">
          {loading ? <div className="flex justify-center py-6"><Loader2 size={15} className="animate-spin" style={{ color: C.muted }} /></div> :
            filtered.length === 0 ? <div className="px-3 py-7 text-center text-[11px]" style={{ color: C.muted }}>{tab === "created" ? "You haven't created any bots yet." : "No bots found."}</div> :
            <>
              <div className="px-2.5 pb-1 pt-2 text-[9px] font-semibold uppercase tracking-[0.12em]" style={{ color: C.placeholder }}>{tab === "created" ? "Your bots" : "Community bots"}</div>
              {visibleBots.filter((bot) => !selected(bot)).map(renderBot)}
              {visibleBots.filter(selected).map(renderBot)}
            </>
          }
        </div>
      </div>
    );
  }

  return (
    <div className="relative" ref={ref}>
      <motion.button
        whileHover={menuItem ? undefined : { scale: 1.1 }} whileTap={menuItem ? undefined : { scale: 0.9 }}
        onClick={() => setOpen((o) => !o)}
        title="Bot" aria-label="Bot"
        className={menuItem ? "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[12px] transition-colors hover:bg-[rgba(139,92,246,0.11)]" : "flex h-8 w-8 items-center justify-center rounded-lg transition-colors"}
        style={{ color: active ? C.sparkle : C.icon, background: active ? "rgba(139,92,246,0.08)" : "transparent" }}
      >
        <BotIcon size={15} />{menuItem && <><span className="flex-1 text-left" style={{ color: C.text }}>Choose a bot</span><span className="text-[10px]" style={{ color: C.muted }}>{active ? "Active" : "Optional"}</span></>}
      </motion.button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 8, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.96 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className="hudby-popover-panel absolute bottom-full left-0 z-40 mb-2 w-[min(360px,calc(100vw-28px))] max-h-[min(82vh,680px)] overflow-hidden rounded-xl border shadow-2xl"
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
                  onClick={() => { setTab(t.id); setPage(0); }}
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
            <div className="hudby-popup-search">
              <Search size={13} className="shrink-0" />
              <input value={search} onChange={(event) => { setSearch(event.target.value); setPage(0); }} placeholder="Search bots…" aria-label="Search bots" className="hudby-search-input" />
              {search && <button type="button" onClick={() => setSearch("")} aria-label="Clear search"><X size={12} /></button>}
            </div>

            {/* List */}
            <div className="hudby-scroll max-h-[min(58vh,520px)] overflow-y-auto px-1.5 pb-1.5">
              {loading ? (
                <div className="flex items-center justify-center py-5">
                  <Loader2 size={16} className="animate-spin" style={{ color: C.muted }} />
                </div>
              ) : filtered.length === 0 ? (
                <p className="px-2 py-4 text-center text-[12px]" style={{ color: C.muted }}>
                  {tab === "created" ? "You haven't created any bots yet." : "No bots found."}
                </p>
              ) : (
                visibleBots.map((b) => {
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
            {!loading && filtered.length > 15 && (
              <div className="flex items-center justify-between border-t px-3 py-2" style={{ borderColor: C.border }}>
                <span className="text-[9px]" style={{ color: C.muted }}>{page * 15 + 1}–{Math.min((page + 1) * 15, filtered.length)} of {filtered.length}</span>
                <div className="flex items-center gap-1">
                  <button type="button" onClick={() => setPage((p) => Math.max(0, p - 1))} disabled={page === 0} className="flex items-center gap-1 px-1.5 py-1 text-[9px] disabled:opacity-30" style={{ color: C.muted }}><ChevronLeft size={11} /> Prev</button>
                  <span className="px-1 text-[9px]" style={{ color: C.muted }}>{page + 1}/{pageCount}</span>
                  <button type="button" onClick={() => setPage((p) => Math.min(pageCount - 1, p + 1))} disabled={page >= pageCount - 1} className="flex items-center gap-1 px-1.5 py-1 text-[9px] disabled:opacity-30" style={{ color: C.muted }}>Next <ChevronRight size={11} /></button>
                </div>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}