import { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Link } from "react-router-dom";
import { Plug, Check, ArrowRight, Loader2, Search, X, ChevronLeft, ChevronRight } from "lucide-react";
import { base44 } from "@/api/base44Client";
import Favicon from "@/components/connectors/Favicon";
import { useChatPalette } from "./chatPalette";

// Plug toggle for the chat composer. Lists the user's connected connectors with
// on/off switches; toggled-on connectors are passed to the AI for that message.
// When no connectors are connected, shows a simple empty-state message.
export default function ConnectorPicker({ activeConnectors, onToggle, menuItem = false, panel = false, onBack = () => {} }) {
  const [open, setOpen] = useState(false);
  const [connections, setConnections] = useState([]);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const ref = useRef(null);
  const active = !!activeConnectors && activeConnectors.size > 0;
  const filteredConnections = connections.filter((connection) => (connection.provider_name || "").toLowerCase().includes(search.toLowerCase()));
  const pageCount = Math.max(1, Math.ceil(filteredConnections.length / 15));
  const visibleConnections = filteredConnections.slice(page * 15, (page + 1) * 15);
  const C = useChatPalette();

  const load = async () => {
    setLoading(true);
    try {
      const page = await base44.entities.ConnectorConnection.filter(
        { status: "connected" },
        { limit: 100, fields: ["provider_id", "provider_name", "favicon_url", "provider_url"] }
      );
      setConnections(page.items || []);
    } catch { setConnections([]); }
    finally { setLoading(false); }
  };

  useEffect(() => { if (open || panel) load(); }, [open, panel]);

  useEffect(() => {
    const h = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);

  if (panel) {
    const enabled = connections.filter((connection) => activeConnectors?.has(connection.id));
    const available = connections.filter((connection) => !activeConnectors?.has(connection.id));
    const renderConnector = (connection) => {
      const on = !!activeConnectors?.has(connection.id);
      let domain = "";
      try { domain = connection.provider_url ? new URL(connection.provider_url).hostname : ""; } catch {}
      return (
        <div key={connection.id} className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 transition-colors hover:bg-[rgba(139,92,246,0.08)]">
          <Favicon domain={domain} url={connection.favicon_url} size={19} />
          <span className="min-w-0 flex-1 truncate text-[12px] font-medium" style={{ color: C.text }}>{connection.provider_name || "Connected service"}</span>
          <button type="button" role="switch" aria-checked={on} aria-label={`Use ${connection.provider_name || "connector"} in this chat`} onClick={() => onToggle?.(connection.id)}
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
            <div className="text-[12px] font-semibold" style={{ color: C.text }}>Connected services</div>
            <div className="text-[10px]" style={{ color: C.muted }}>Choose what Hudby can use in this chat</div>
          </div>
          <span className="rounded-md px-1.5 py-1 text-[10px] font-medium tabular-nums" style={{ color: C.sparkle, background: "rgba(139,92,246,0.10)" }}>{enabled.length} on</span>
        </div>
        <div className="hudby-popup-search mt-1"><Search size={13} /><input className="hudby-search-input" value={search} onChange={(event) => { setSearch(event.target.value); setPage(0); }} placeholder="Find a connector…" />{search && <button type="button" onClick={() => setSearch("")} aria-label="Clear search"><X size={12} /></button>}</div>
        <div className="hudby-scroll max-h-[min(48vh,360px)] overflow-y-auto px-1 pb-1">
          {loading ? <div className="flex justify-center py-6"><Loader2 size={15} className="animate-spin" style={{ color: C.muted }} /></div> :
            connections.filter((connection) => (connection.provider_name || "").toLowerCase().includes(search.toLowerCase())).length === 0 ?
              <div className="px-3 py-7 text-center text-[11px]" style={{ color: C.muted }}>No connected services found. Browse connectors to add one.</div> :
              <>
                {enabled.length > 0 && <><div className="px-2.5 pb-1 pt-2 text-[9px] font-semibold uppercase tracking-[0.12em]" style={{ color: C.placeholder }}>Enabled</div>{enabled.filter((connection) => (connection.provider_name || "").toLowerCase().includes(search.toLowerCase())).map(renderConnector)}</>}
                {available.filter((connection) => (connection.provider_name || "").toLowerCase().includes(search.toLowerCase())).length > 0 && <><div className="px-2.5 pb-1 pt-2 text-[9px] font-semibold uppercase tracking-[0.12em]" style={{ color: C.placeholder }}>{enabled.length ? "Available" : "Connectors"}</div>{available.filter((connection) => (connection.provider_name || "").toLowerCase().includes(search.toLowerCase())).map(renderConnector)}</>}
              </>
          }
        </div>
        <div className="border-t px-2 pt-1.5" style={{ borderColor: C.border }}>
          <Link to="/connectors" onClick={onBack} className="flex items-center justify-center gap-1.5 rounded-lg py-2 text-[11px] font-medium transition-colors hover:bg-[rgba(139,92,246,0.10)]" style={{ color: C.muted }}>Browse all connectors <ArrowRight size={12} /></Link>
        </div>
      </div>
    );
  }

  return (
    <div className="relative" ref={ref}>
      <motion.button
        whileHover={menuItem ? undefined : { scale: 1.1 }} whileTap={menuItem ? undefined : { scale: 0.9 }}
        onClick={() => setOpen((o) => !o)}
        title="Connector" aria-label="Connector"
        className={menuItem ? "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[12px] transition-colors hover:bg-[rgba(139,92,246,0.11)]" : "flex h-8 w-8 items-center justify-center rounded-lg transition-colors"}
        style={{ color: active ? C.sparkle : C.icon, background: active ? "rgba(139,92,246,0.08)" : "transparent" }}
      >
        <Plug size={15} />{menuItem && <><span className="flex-1" style={{ color: C.text }}>Connected services</span><span className="text-[10px]" style={{ color: C.muted }}>{active ? (activeConnectors?.size || 0) + " active" : "Choose"}</span></>}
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
            <div className="hudby-popup-header px-3 py-2.5">
              <p className="text-[10.5px] font-semibold uppercase tracking-wide" style={{ color: C.muted }}>
                Connected services
              </p>
              <p className="mt-0.5 text-[9.5px]" style={{ color: C.muted }}>Choose which services Hudby can use in this chat</p>
            </div>
            <div className="hudby-popup-search"><Search size={13} /><input className="hudby-search-input" value={search} onChange={(event) => { setSearch(event.target.value); setPage(0); }} placeholder="Search connectors…" />{search && <button type="button" onClick={() => setSearch("")} aria-label="Clear search"><X size={12} /></button>}</div>

            <div className="hudby-scroll max-h-[min(58vh,520px)] overflow-y-auto px-1.5 pb-1.5">
              {loading ? (
                <div className="flex items-center justify-center py-5">
                  <Loader2 size={16} className="animate-spin" style={{ color: C.muted }} />
                </div>
              ) : filteredConnections.length === 0 ? (
                <div className="px-2 py-5 text-center">
                  <p className="text-[12px]" style={{ color: C.muted }}>
                    You have no connectors connected.
                  </p>
                </div>
              ) : (
                visibleConnections.map((c) => {
                  const on = !!activeConnectors?.has(c.id);
                  let domain = "";
                  try { domain = c.provider_url ? new URL(c.provider_url).hostname : ""; } catch {}
                  return (
                    <button
                      key={c.id}
                      onClick={() => onToggle?.(c.id)}
                      className="flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left transition-colors hover:bg-[rgba(74,56,117,0.25)]"
                    >
                      <Favicon domain={domain} url={c.favicon_url} size={22} />
                      <span className="flex-1 truncate text-[12.5px] font-medium" style={{ color: C.text }}>
                        {c.provider_name}
                      </span>
                      <span
                        className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full border transition-colors"
                        style={{
                          borderColor: on ? C.sparkle : C.border,
                          background: on ? C.sparkle : "transparent",
                        }}
                      >
                        {on && <Check size={10} className="text-white" />}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
            {!loading && filteredConnections.length > 15 && (
              <div className="flex items-center justify-between border-t px-3 py-2" style={{ borderColor: C.border }}>
                <span className="text-[9px]" style={{ color: C.muted }}>{page * 15 + 1}–{Math.min((page + 1) * 15, filteredConnections.length)} of {filteredConnections.length}</span>
                <div className="flex items-center gap-1">
                  <button type="button" onClick={() => setPage((p) => Math.max(0, p - 1))} disabled={page === 0} className="flex items-center gap-1 px-1.5 py-1 text-[9px] disabled:opacity-30" style={{ color: C.muted }}><ChevronLeft size={11} /> Prev</button>
                  <span className="px-1 text-[9px]" style={{ color: C.muted }}>{page + 1}/{pageCount}</span>
                  <button type="button" onClick={() => setPage((p) => Math.min(pageCount - 1, p + 1))} disabled={page >= pageCount - 1} className="flex items-center gap-1 px-1.5 py-1 text-[9px] disabled:opacity-30" style={{ color: C.muted }}>Next <ChevronRight size={11} /></button>
                </div>
              </div>
            )}
            <div className="border-t p-1.5" style={{ borderColor: C.border }}>
              <Link
                to="/connectors"
                onClick={() => setOpen(false)}
                className="flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-[12px] font-medium transition-colors hover:bg-[rgba(74,56,117,0.25)]"
                style={{ color: C.muted }}
              >
                Browse & add connectors <ArrowRight size={12} />
              </Link>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}