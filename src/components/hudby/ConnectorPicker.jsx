import { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Link } from "react-router-dom";
import { Plug, Check, ArrowRight, Loader2 } from "lucide-react";
import { base44 } from "@/api/base44Client";
import Favicon from "@/components/connectors/Favicon";

const C = {
  bg: "#16131c", border: "#2c2738", borderLit: "#3d3550",
  text: "#e0dce8", muted: "#7b7585", sparkle: "#a695c5",
  icon: "#8b839b", iconActive: "#a695c5",
};

// Plug toggle for the chat composer. Lists the user's connected connectors with
// on/off switches; toggled-on connectors are passed to the AI for that message.
// Highlights purple when at least one connector is active.
export default function ConnectorPicker({ activeConnectors, onToggle }) {
  const [open, setOpen] = useState(false);
  const [connections, setConnections] = useState([]);
  const [loading, setLoading] = useState(true);
  const ref = useRef(null);
  const active = !!activeConnectors && activeConnectors.size > 0;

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

  useEffect(() => { if (open) load(); }, [open]);

  useEffect(() => {
    const h = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);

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
            className="absolute bottom-full left-0 z-40 mb-2 w-72 overflow-hidden rounded-xl border shadow-2xl"
            style={{ background: C.bg, borderColor: C.border }}
          >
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
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}