import { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Search, Check, Loader2, Bot as BotIcon, X } from "lucide-react";
import { base44 } from "@/api/base44Client";
import BotAvatar from "@/components/bots/BotAvatar";

export default function BotPicker({ value, onChange }) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState("mine"); // "mine" | "discover"
  const [search, setSearch] = useState("");
  const [mine, setMine] = useState([]);
  const [discover, setDiscover] = useState([]);
  const [loading, setLoading] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    const handler = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const loadMine = async () => {
    setLoading(true);
    try {
      const page = await base44.entities.Bot.filter({}, { sort: "-created_date", limit: 50, fields: ["name", "description", "image_url", "visibility"] });
      setMine(page.items || []);
    } catch { setMine([]); }
    finally { setLoading(false); }
  };

  const loadDiscover = async (q) => {
    setLoading(true);
    try {
      const res = await base44.functions.invoke("botDirectory", { action: "discover", search: q, limit: 50 });
      setDiscover(res.data?.bots || []);
    } catch { setDiscover([]); }
    finally { setLoading(false); }
  };

  useEffect(() => {
    if (!open) return;
    if (tab === "mine" && mine.length === 0) loadMine();
    if (tab === "discover" && discover.length === 0) loadDiscover(search);
  }, [open, tab]); // eslint-disable-line

  const onSearch = (q) => {
    setSearch(q);
    if (tab === "discover") loadDiscover(q);
  };

  const switchTab = (t) => {
    setTab(t);
    setSearch("");
    if (t === "mine" && mine.length === 0) loadMine();
    if (t === "discover" && discover.length === 0) loadDiscover("");
  };

  const list = tab === "mine" ? mine : discover;
  const selectedBot = value ? (mine.find((b) => b.id === value) || discover.find((b) => b.id === value)) : null;

  return (
    <div className="relative" ref={ref}>
      {/* Selected bot chip or trigger */}
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="hudby-border hudby-surface-2 hudby-text flex w-full items-center gap-2.5 rounded-lg border px-3 py-2.5 text-left transition-colors hover:border-[rgba(var(--hudby-accent-rgb),0.4)]"
      >
        {selectedBot ? (
          <>
            <BotAvatar image_url={selectedBot.image_url} name={selectedBot.name} size={24} />
            <span className="flex-1 truncate text-[13.5px] font-medium">{selectedBot.name}</span>
            <span
              onClick={(e) => { e.stopPropagation(); onChange(null); }}
              className="hudby-muted hover:text-[rgb(var(--hudby-danger-rgb))] flex h-5 w-5 items-center justify-center rounded"
            >
              <X size={13} />
            </span>
          </>
        ) : (
          <>
            <BotIcon size={16} className="hudby-muted" />
            <span className="hudby-muted flex-1 text-[13.5px]">Optional — attach a bot to this key</span>
          </>
        )}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }}
            className="hudby-surface hudby-border absolute z-50 mt-1.5 w-full overflow-hidden rounded-xl border shadow-2xl"
          >
            {/* Search */}
            <div className="hudby-border border-b p-2.5">
              <div className="relative">
                <Search size={13} className="hudby-muted absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  autoFocus
                  value={search}
                  onChange={(e) => onSearch(e.target.value)}
                  placeholder="Search bots..."
                  className="hudby-text hudby-surface-2 hudby-border w-full rounded-lg border py-1.5 pl-8 pr-3 text-[13px] focus:outline-none focus:border-[rgba(var(--hudby-accent-rgb),0.4)]"
                />
              </div>
            </div>

            {/* Tab switcher */}
            <div className="hudby-border flex border-b">
              {[
                { id: "mine", label: "Your Bots" },
                { id: "discover", label: "Discover" },
              ].map((t) => (
                <button
                  key={t.id}
                  onClick={() => switchTab(t.id)}
                  className={`flex-1 py-2 text-[12.5px] font-medium transition-colors ${
                    tab === t.id ? "hudby-text-bright" : "hudby-muted hover:hudby-text"
                  }`}
                  style={tab === t.id ? { borderBottom: "2px solid rgb(var(--hudby-accent-rgb))" } : { borderBottom: "2px solid transparent" }}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {/* List */}
            <div className="hudby-scroll max-h-[240px] overflow-y-auto">
              {loading ? (
                <div className="flex items-center justify-center gap-2 py-8 hudby-muted text-[12px]">
                  <Loader2 size={14} className="animate-spin" /> Loading...
                </div>
              ) : list.length === 0 ? (
                <div className="py-8 text-center hudby-muted text-[12px]">
                  {tab === "mine" ? "You haven't created any bots yet." : "No bots found."}
                </div>
              ) : (
                list.map((b) => (
                  <button
                    key={b.id}
                    onClick={() => { onChange({ id: b.id, name: b.name }); setOpen(false); }}
                    className="hudby-border flex w-full items-center gap-2.5 border-b px-3 py-2.5 text-left transition-colors last:border-0 hover:bg-[rgba(var(--hudby-accent-rgb),0.04)]"
                  >
                    <BotAvatar image_url={b.image_url} name={b.name} size={28} />
                    <div className="min-w-0 flex-1">
                      <div className="hudby-text-bright truncate text-[13px] font-medium">{b.name}</div>
                      <div className="hudby-muted truncate text-[11px]">{b.description || "No description"}</div>
                    </div>
                    {value === b.id && <Check size={15} style={{ color: "rgb(var(--hudby-accent-rgb))" }} />}
                  </button>
                ))
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}