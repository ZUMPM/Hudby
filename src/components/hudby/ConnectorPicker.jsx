import { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Link } from "react-router-dom";
import { Plug, Check, ArrowRight, Loader2, Search } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { CATALOG } from "@/lib/connectorCatalog";
import { openAuthUrl } from "@/lib/openAuthUrl";
import Favicon from "@/components/connectors/Favicon";
import { useChatPalette } from "./chatPalette";

// Plug toggle for the chat composer. Lists the user's connected connectors with
// on/off switches; toggled-on connectors are passed to the AI for that message.
// When enableConnect is true and no connectors are connected, shows an inline
// browse + connect list so the user can add one right from the popup.
export default function ConnectorPicker({ activeConnectors, onToggle, enableConnect = false }) {
  const [open, setOpen] = useState(false);
  const [connections, setConnections] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [connecting, setConnecting] = useState(null);
  const [connectError, setConnectError] = useState(null);
  const ref = useRef(null);
  const active = !!activeConnectors && activeConnectors.size > 0;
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

  useEffect(() => { if (open) { load(); setConnectError(null); } }, [open]);

  useEffect(() => {
    const h = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);

  const handleConnect = async (provider) => {
    setConnecting(provider.id);
    setConnectError(null);
    try {
      const res = await base44.functions.invoke("mcpConnect", { provider_id: provider.id });
      const data = res.data || res;
      if (data.authorization_url) {
        openAuthUrl(data.authorization_url, window.location.pathname);
        return;
      }
      if (data.success) { load(); return; }
      if (data.setup_required) {
        setConnectError(`${provider.name} needs manual setup — visit the Connectors page.`);
      } else {
        setConnectError(data.error || `Failed to connect ${provider.name}`);
      }
    } catch (e) {
      setConnectError(e?.response?.data?.error || e?.message || "Failed to connect");
    } finally {
      setConnecting(null);
    }
  };

  const filteredCatalog = CATALOG.filter((p) => {
    const q = search.toLowerCase();
    if (!q) return true;
    return p.name.toLowerCase().includes(q) || p.description.toLowerCase().includes(q) || p.category.toLowerCase().includes(q);
  }).slice(0, 30);

  const showConnectList = enableConnect && !loading && connections.length === 0;

  return (
    <div className="relative" ref={ref}>
      <motion.button
        whileHover={{ scale: 1.1 }} whileTap={{ scale: 0.9 }}
        onClick={() => setOpen((o) => !o)}
        title="Connector" aria-label="Connector"
        className="flex h-8 w-8 items-center justify-center rounded-lg transition-colors"
        style={{
          color: active ? C.sparkle : C.icon,
          background: active ? "rgba(139,92,246,0.18)" : "transparent",
        }}
      >
        <Plug size={16} />
      </motion.button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 8, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.96 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className="absolute bottom-full left-0 z-40 mb-2 w-80 overflow-hidden rounded-xl border shadow-2xl"
            style={{ background: C.bg, borderColor: C.border }}
          >
            {showConnectList ? (
              <>
                {/* Inline connect list */}
                <div className="px-2.5 py-2">
                  <p className="text-[10.5px] font-semibold uppercase tracking-wide" style={{ color: C.muted }}>
                    Connect a service
                  </p>
                </div>
                <div className="px-2 pb-1.5">
                  <div className="relative">
                    <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2" style={{ color: C.muted }} />
                    <input
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Search 200+ connectors…"
                      autoFocus
                      className="w-full rounded-lg border bg-transparent py-1.5 pl-7 pr-3 text-[12px] outline-none"
                      style={{ borderColor: C.border, color: C.text }}
                    />
                  </div>
                </div>
                <div className="max-h-64 overflow-y-auto px-1.5 pb-1.5 [scrollbar-width:thin]">
                  {filteredCatalog.map((p) => {
                    const isConnecting = connecting === p.id;
                    return (
                      <button
                        key={p.id}
                        onClick={() => !isConnecting && handleConnect(p)}
                        disabled={isConnecting}
                        className="flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left transition-colors hover:bg-[rgba(74,56,117,0.25)] disabled:opacity-50"
                      >
                        <Favicon domain={p.domain} size={22} />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-[12.5px] font-medium" style={{ color: C.text }}>{p.name}</div>
                          <div className="truncate text-[10.5px]" style={{ color: C.muted }}>{p.category}</div>
                        </div>
                        {isConnecting && <Loader2 size={14} className="animate-spin" style={{ color: C.sparkle }} />}
                      </button>
                    );
                  })}
                  {filteredCatalog.length === 0 && (
                    <p className="px-3 py-4 text-center text-[12px]" style={{ color: C.muted }}>No connectors match "{search}"</p>
                  )}
                </div>
                {connectError && (
                  <div className="border-t px-3 py-2" style={{ borderColor: C.border }}>
                    <p className="text-[11px]" style={{ color: "rgb(var(--hudby-danger-rgb))" }}>{connectError}</p>
                  </div>
                )}
                <div className="border-t p-1.5" style={{ borderColor: C.border }}>
                  <Link
                    to="/connectors"
                    onClick={() => setOpen(false)}
                    className="flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-[12px] font-medium transition-colors hover:bg-[rgba(74,56,117,0.25)]"
                    style={{ color: C.muted }}
                  >
                    Browse all connectors <ArrowRight size={12} />
                  </Link>
                </div>
              </>
            ) : (
              <>
                <div className="px-2.5 py-2">
                  <p className="text-[10.5px] font-semibold uppercase tracking-wide" style={{ color: C.muted }}>
                    Your connectors
                  </p>
                </div>

                <div className="max-h-64 overflow-y-auto px-1.5 pb-1.5 [scrollbar-width:thin]">
                  {loading ? (
                    <div className="flex items-center justify-center py-5">
                      <Loader2 size={16} className="animate-spin" style={{ color: C.muted }} />
                    </div>
                  ) : connections.length === 0 ? (
                    <div className="px-2 py-4 text-center">
                      <p className="text-[12px]" style={{ color: C.muted }}>
                        No connectors connected yet.
                      </p>
                      <p className="mt-1 text-[11px]" style={{ color: C.muted }}>
                        Add one to let the AI work with your accounts.
                      </p>
                    </div>
                  ) : (
                    connections.map((c) => {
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
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}