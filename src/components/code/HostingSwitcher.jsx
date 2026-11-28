import { useState, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Check, ChevronDown, Loader2 } from "lucide-react";
import Favicon from "@/components/connectors/Favicon";
import { codeBuilder } from "@/lib/codePipeline";
import CodeConnectButton from "./CodeConnectButton";

const PROVIDERS = [
  { id: "cloudflare", name: "Cloudflare Pages", domain: "cloudflare.com" },
];

// Compact dropdown for switching a project's hosting provider.
// Shown in the preview panel top bar so users can switch after deployment.
export default function HostingSwitcher({ project, connections, onSwitched, onConnected }) {
  const [open, setOpen] = useState(false);
  const [switching, setSwitching] = useState(false);
  const [error, setError] = useState(null);
  const ref = useRef(null);

  const current = project?.hosting_provider || "cloudflare";
  const currentProvider = PROVIDERS.find((p) => p.id === current);
  const currentName = currentProvider?.name || "Legacy Netlify";

  useEffect(() => {
    if (!open) return;
    const handler = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open]);

  const handleSwitch = async (providerId) => {
    if (providerId === current || switching) return;
    const conn = connections?.[providerId];
    if (!conn) {
      setError("Connect Cloudflare Pages first.");
      return;
    }
    setSwitching(true);
    setError(null);
    try {
      await codeBuilder("switch_hosting", { project_id: project.id, provider: providerId });
      setOpen(false);
      onSwitched?.();
    } catch (e) {
      setError(e.message || "Failed to switch");
    } finally {
      setSwitching(false);
    }
  };

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        disabled={switching}
        className="hudby-surface-2 hudby-border flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-[12px] font-medium hudby-text transition-colors hover:opacity-80 disabled:opacity-50"
      >
        {switching ? (
          <Loader2 size={13} className="animate-spin" style={{ color: "rgb(var(--hudby-accent-rgb))" }} />
        ) : (
          currentProvider ? <Favicon domain={currentProvider.domain} url={undefined} size={14} style={{}} /> : <span className="hudby-muted text-[10px]">Legacy</span>
        )}
        <span>{currentName}</span>
        <ChevronDown size={12} className="hudby-muted" />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.15 }}
            className="hudby-surface hudby-border absolute left-0 top-full z-50 mt-1 w-56 rounded-xl border p-1.5 shadow-xl"
          >
            <div className="hudby-muted px-2 py-1.5 text-[10px] font-semibold uppercase tracking-wider">Switch hosting</div>
            {PROVIDERS.map((p) => {
              const isConnected = !!connections?.[p.id];
              const isCurrent = p.id === current;
              return (
                <div key={p.id} className="flex items-center gap-2 rounded-lg px-2 py-2 hover:bg-[rgba(var(--hudby-accent-rgb),0.06)]">
                  <Favicon domain={p.domain} size={16} />
                  <div className="min-w-0 flex-1">
                    <div className="hudby-text text-[12.5px] font-medium">{p.name}</div>
                    <div className="text-[10px]" style={{ color: isConnected ? "rgb(var(--hudby-success-rgb))" : "rgb(var(--hudby-warning-rgb))" }}>
                      {isConnected ? "Connected" : "Not connected"}
                    </div>
                  </div>
                  {isConnected ? (
                    <button type="button" onClick={() => handleSwitch(p.id)} disabled={isCurrent || switching} className="rounded-md px-2 py-1 text-[10.5px] font-medium hudby-text disabled:opacity-40">
                      {isCurrent ? <Check size={13} /> : "Switch"}
                    </button>
                  ) : (
                    <CodeConnectButton providerId={p.id} connected={false} onConnected={onConnected} label="Connect" />
                  )}
                </div>
              );
            })}
            {error && (
              <div className="mt-1 px-2 py-1.5 text-[11px]" style={{ color: "rgb(var(--hudby-danger-rgb))" }}>
                {error}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}