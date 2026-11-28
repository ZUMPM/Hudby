import { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Link } from "react-router-dom";
import { Search, ChevronDown, Check, Loader2, Plug, ArrowRight } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { CATALOG } from "@/lib/connectorCatalog";
import { openAuthUrl } from "@/lib/openAuthUrl";
import Favicon from "@/components/connectors/Favicon";

// Minimal top-bar dropdown for browsing and connecting any connector.
// GitHub + Netlify are prompted on the right-side onboarding panel; this is for everything else.
export default function CodeConnectorsDropdown() {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [connections, setConnections] = useState({});
  const [connecting, setConnecting] = useState(null);
  const [error, setError] = useState(null);
  const ref = useRef(null);

  const loadConnections = async () => {
    try {
      const page = await base44.entities.ConnectorConnection.filter(
        { status: "connected" },
        { limit: 200, fields: ["provider_id", "provider_name"] }
      );
      const map = {};
      (page.items || []).forEach((c) => { map[c.provider_id] = c; });
      setConnections(map);
    } catch { setConnections({}); }
  };

  useEffect(() => {
    if (open) loadConnections();
  }, [open]);

  useEffect(() => {
    const handler = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const handleConnect = async (provider) => {
    setConnecting(provider.id);
    setError(null);
    try {
      const res = await base44.functions.invoke("mcpConnect", { provider_id: provider.id });
      const data = res.data || res;
      if (data.authorization_url) {
        if (openAuthUrl(data.authorization_url, "/code") === "tab") window.addEventListener("focus", () => loadConnections(), { once: true });
        return;
      }
      if (data.success) {
        loadConnections();
        return;
      }
      if (data.setup_required) {
        setError(`${provider.name} needs manual setup — visit the Connectors page.`);
      } else {
        setError(data.error || `Failed to connect ${provider.name}`);
      }
    } catch (e) {
      setError(e?.response?.data?.error || e?.message || "Failed to connect");
    } finally {
      setConnecting(null);
    }
  };

  const filtered = CATALOG.filter((p) => {
    const q = search.toLowerCase();
    if (!q) return true;
    return p.name.toLowerCase().includes(q) || p.description.toLowerCase().includes(q) || p.category.toLowerCase().includes(q);
  }).slice(0, 40);

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen(!open)}
        className="hudby-muted hover:hudby-text flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12.5px] font-medium transition-colors hover:bg-[rgba(var(--hudby-accent-rgb),0.06)]"
      >
        <Plug size={14} /> Connectors
        <ChevronDown size={13} className={`transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.15 }}
            className="hudby-overlay-surface hudby-surface hudby-border absolute right-0 top-full z-50 mt-2 w-80 overflow-hidden rounded-xl border shadow-2xl"
            style={{ boxShadow: "0 12px 40px rgba(0,0,0,0.3)" }}
          >
            {/* Search */}
            <div className="hudby-border border-b p-2.5">
              <div className="relative">
                <Search size={14} className="hudby-muted absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search 200+ connectors…"
                  autoFocus
                  className="hudby-surface-2 hudby-border hudby-text w-full rounded-lg border py-2 pl-8 pr-3 text-[12.5px] outline-none focus:border-[rgb(var(--hudby-accent-rgb))]"
                />
              </div>
            </div>

            {/* List */}
            <div className="hudby-scroll max-h-80 overflow-y-auto p-1.5">
              {filtered.map((p) => {
                const conn = connections[p.id];
                const isConnecting = connecting === p.id;
                return (
                  <button
                    key={p.id}
                    onClick={() => !conn && !isConnecting && handleConnect(p)}
                    disabled={!!conn || isConnecting}
                    className={`flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left transition-colors ${
                      conn ? "cursor-default" : "hover:bg-[rgba(var(--hudby-accent-rgb),0.06)]"
                    }`}
                  >
                    <Favicon domain={p.domain} size={24} />
                    <div className="min-w-0 flex-1">
                      <div className="hudby-text-bright truncate text-[12.5px] font-medium">{p.name}</div>
                      <div className="hudby-muted truncate text-[10.5px]">{p.category}</div>
                    </div>
                    {conn ? (
                      <span className="flex items-center gap-1 text-[10.5px] font-semibold" style={{ color: "rgb(var(--hudby-success-rgb))" }}>
                        <Check size={12} />
                      </span>
                    ) : isConnecting ? (
                      <Loader2 size={14} className="animate-spin" style={{ color: "rgb(var(--hudby-accent-rgb))" }} />
                    ) : null}
                  </button>
                );
              })}
              {filtered.length === 0 && (
                <p className="hudby-muted px-3 py-6 text-center text-[12px]">No connectors match "{search}"</p>
              )}
            </div>

            {/* Footer */}
            <div className="hudby-border border-t p-2">
              <Link
                to="/connectors"
                onClick={() => setOpen(false)}
                className="hudby-muted hover:hudby-text flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-[12px] font-medium transition-colors hover:bg-[rgba(var(--hudby-accent-rgb),0.06)]"
              >
                Browse all connectors <ArrowRight size={12} />
              </Link>
            </div>

            {error && (
              <div className="hudby-border border-t px-3 py-2">
                <p className="text-[11px]" style={{ color: "rgb(var(--hudby-danger-rgb))" }}>{error}</p>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}