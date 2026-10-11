import { motion } from "framer-motion";
import { Check } from "lucide-react";
import Favicon from "@/components/connectors/Favicon";
import CodeConnectButton from "./CodeConnectButton";

const PROVIDERS = [
  { id: "netlify", name: "Netlify", domain: "netlify.com", description: "Global edge network with automatic builds from Git" },
  { id: "cloudflare", name: "Cloudflare Pages", domain: "cloudflare.com", description: "Global CDN with Git-integrated deploys" },
];

// Hosting provider selection cards — always shows both providers.
// Both cards are always selectable (even if not connected yet).
// When the user tries to build with an unconnected provider, the validation catches it.
export default function CodeHostingPicker({ connections, selected, onSelect, onConnected }) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {PROVIDERS.map((p, i) => {
        const conn = connections?.[p.id];
        const isConnected = !!conn;
        const isSelected = selected === p.id;
        return (
          <motion.div key={p.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 + i * 0.08 }}>
            <button
              onClick={() => onSelect(p.id)}
              className="relative w-full overflow-hidden rounded-2xl border p-4 text-left transition-all"
              style={{
                borderColor: isSelected
                  ? "rgba(var(--hudby-accent-rgb),0.4)"
                  : "rgba(var(--hudby-border-rgb),0.5)",
                background: isSelected
                  ? "linear-gradient(135deg, rgba(139,92,246,0.06), rgba(109,40,217,0.02))"
                  : "rgba(var(--hudby-surface-rgb),0.5)",
                boxShadow: isSelected ? "0 0 24px -4px rgba(139,92,246,0.15)" : "none",
              }}
            >
              {isSelected && (
                <motion.div
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  className="absolute right-3 top-3 flex h-5 w-5 items-center justify-center rounded-full"
                  style={{ background: "rgb(var(--hudby-accent-rgb))" }}
                >
                  <Check size={12} className="text-white" />
                </motion.div>
              )}
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl" style={{ background: "rgba(var(--hudby-surface-2-rgb),0.8)" }}>
                  <Favicon domain={p.domain} size={24} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="hudby-text-bright text-[13px] font-semibold">{p.name}</div>
                  <div className="hudby-muted truncate text-[11px] leading-tight">{p.description}</div>
                </div>
              </div>
              <div className="mt-3 flex items-center gap-2">
                {isConnected ? (
                  <span className="flex items-center gap-1.5 text-[10.5px] font-semibold" style={{ color: "rgb(var(--hudby-success-rgb))" }}>
                    <span className="h-1.5 w-1.5 rounded-full" style={{ background: "rgb(var(--hudby-success-rgb))" }} />
                    Connected
                  </span>
                ) : (
                  <span className="flex items-center gap-1.5 text-[10.5px] font-medium" style={{ color: "rgb(var(--hudby-warning-rgb))" }}>
                    <span className="h-1.5 w-1.5 rounded-full" style={{ background: "rgb(var(--hudby-warning-rgb))" }} />
                    Not connected
                  </span>
                )}
              </div>
            </button>
            {!isConnected && (
              <div className="mt-2">
                <CodeConnectButton providerId={p.id} connected={false} onConnected={onConnected} label={`Connect ${p.name}`} />
              </div>
            )}
          </motion.div>
        );
      })}
    </div>
  );
}