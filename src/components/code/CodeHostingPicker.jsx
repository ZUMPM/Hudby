import { motion } from "framer-motion";
import { Check } from "lucide-react";
import Favicon from "@/components/connectors/Favicon";
import CodeConnectButton from "./CodeConnectButton";

const PROVIDERS = [
  { id: "netlify", name: "Netlify", domain: "netlify.com", description: "Global edge network with automatic builds from Git" },
  { id: "cloudflare", name: "Cloudflare Pages", domain: "cloudflare.com", description: "Global CDN with Git-integrated deploys" },
];

// Hosting provider cards — both always visible so the user can pick or switch
// at any time. Borders use the platform's standard hairline style.
export default function CodeHostingPicker({ connections, selected, onSelect, onConnected }) {
  return (
    <div className="space-y-3">
      {PROVIDERS.map((p, i) => {
        const conn = connections?.[p.id];
        const isConnected = !!conn;
        const isSelected = selected === p.id;
        return (
          <motion.div
            key={p.id}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 + i * 0.08 }}
            className="relative flex flex-col rounded-xl p-4 transition-colors duration-300"
            style={{
              border: `1px solid ${isSelected ? "rgba(var(--hudby-accent-rgb),0.35)" : "rgba(var(--hudby-border-rgb),0.6)"}`,
              background: isSelected ? "rgb(var(--hudby-surface-2-rgb))" : "rgb(var(--hudby-surface-rgb))",
            }}
          >
            <div className="flex items-start justify-between">
              <button onClick={() => onSelect(p.id)} className="flex flex-1 items-start gap-3 text-left">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg" style={{ background: "rgb(var(--hudby-surface-3-rgb))" }}>
                  <Favicon domain={p.domain} size={18} />
                </div>
                <div className="flex-1">
                  <h3 className="hudby-text-bright text-[14px] font-semibold">{p.name}</h3>
                  <p className="hudby-muted mt-1 line-clamp-2 text-[12px] leading-relaxed">{p.description}</p>
                </div>
              </button>
              <div className="flex items-center gap-2">
                {isConnected && (
                  <span className="flex items-center gap-1.5 text-[10.5px] font-medium" style={{ color: "rgb(var(--hudby-success-rgb))" }}>
                    <span className="h-1.5 w-1.5 rounded-full" style={{ background: "rgb(var(--hudby-success-rgb))" }} />
                    Connected
                  </span>
                )}
                {isSelected && (
                  <span className="flex h-5 w-5 items-center justify-center rounded-full" style={{ background: "rgb(var(--hudby-accent-rgb))" }}>
                    <Check size={12} className="text-white" />
                  </span>
                )}
              </div>
            </div>
            {!isConnected && (
              <div className="mt-3">
                <CodeConnectButton providerId={p.id} connected={false} onConnected={onConnected} label={`Connect ${p.name}`} />
              </div>
            )}
          </motion.div>
        );
      })}
    </div>
  );
}