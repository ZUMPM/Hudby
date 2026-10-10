import { useState } from "react";
import { Link } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { Github, Cloud, Server, Database, CreditCard, Zap, ChevronDown, Plus, Check, AlertCircle } from "lucide-react";

const PROVIDERS = [
  { key: "github", label: "GitHub", icon: Github, required: true },
  { key: "netlify", label: "Netlify", icon: Cloud, required: true },
  { key: "aws", label: "AWS Amplify", icon: Server, required: false },
  { key: "supabase", label: "Supabase", icon: Database, required: false },
  { key: "stripe", label: "Stripe", icon: CreditCard, required: false },
  { key: "paypal", label: "PayPal", icon: CreditCard, required: false },
  { key: "zapier", label: "Zapier", icon: Zap, required: false },
];

export default function CodeConnectorBar({ connections, onRefresh }) {
  const [expanded, setExpanded] = useState(false);

  const getStatus = (key) => {
    const c = connections?.[key];
    return c ? { connected: true, id: c.id, name: c.name } : { connected: false };
  };

  const githubConnected = !!connections?.github;
  const hostingConnected = !!connections?.netlify || !!connections?.aws;
  const allRequiredConnected = githubConnected && hostingConnected;
  const optionalConnected = PROVIDERS.filter(p => !p.required).filter(p => getStatus(p.key).connected);
  const visibleProviders = expanded ? PROVIDERS : PROVIDERS.slice(0, 5);

  return (
    <div className="hudby-border border-b">
      {/* Status banner when not ready */}
      <AnimatePresence>
        {!allRequiredConnected && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden"
          >
            <div
              className="flex items-center gap-3 px-4 py-2.5"
              style={{
                background: "linear-gradient(90deg, rgba(245,158,11,0.06), rgba(245,158,11,0.02))",
                borderBottom: "1px solid rgba(245,158,11,0.15)",
              }}
            >
              <AlertCircle size={15} style={{ color: "rgb(var(--hudby-warning-rgb))" }} className="shrink-0" />
              <span className="text-[12.5px] font-medium" style={{ color: "rgb(var(--hudby-warning-rgb))" }}>
                {!githubConnected && !hostingConnected
                  ? "Connect GitHub and a hosting provider to start building"
                  : !githubConnected
                  ? "Connect GitHub to start building"
                  : "Connect Netlify or AWS to deploy your apps"}
              </span>
              <Link
                to="/connectors"
                className="ml-auto flex items-center gap-1.5 rounded-lg px-3 py-1 text-[12px] font-semibold text-white transition-opacity hover:opacity-90"
                style={{ background: "linear-gradient(135deg, rgb(var(--hudby-accent-rgb)), rgb(var(--hudby-accent-deep-rgb)))" }}
              >
                <Plus size={12} /> Connect now
              </Link>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Provider chips */}
      <div className="flex items-center gap-2 px-4 py-2.5">
        <div className="flex items-center gap-1.5 overflow-x-auto hudby-scroll">
          {visibleProviders.map((p) => {
            const status = getStatus(p.key);
            const Icon = p.icon;
            return (
              <div
                key={p.key}
                className={`flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[12px] font-medium transition-all ${
                  status.connected ? "hudby-surface-2 hudby-text" : "hudby-muted"
                }`}
                style={
                  status.connected
                    ? { border: "1px solid rgba(var(--hudby-success-rgb),0.2)" }
                    : p.required
                    ? { border: "1px dashed rgba(var(--hudby-warning-rgb),0.35)" }
                    : { border: "1px dashed rgba(var(--hudby-border-rgb),0.5)" }
                }
                title={status.connected ? `${p.label} connected` : `${p.label} not connected`}
              >
                <Icon size={13} style={{ color: status.connected ? "rgb(var(--hudby-success-rgb))" : undefined }} />
                <span>{p.label}</span>
                {status.connected ? (
                  <span className="h-1.5 w-1.5 rounded-full" style={{ background: "rgb(var(--hudby-success-rgb))" }} />
                ) : p.required ? (
                  <span className="h-1.5 w-1.5 rounded-full" style={{ background: "rgb(var(--hudby-warning-rgb))" }} />
                ) : null}
              </div>
            );
          })}
          {!expanded && optionalConnected.length > 0 && (
            <span className="hudby-muted shrink-0 text-[11px]">+{optionalConnected.length} more</span>
          )}
          <button
            onClick={() => setExpanded(e => !e)}
            className="hudby-muted hover:hudby-text flex shrink-0 items-center gap-0.5 rounded-lg px-2 py-1.5 text-[11px] transition-colors hover:bg-[rgba(var(--hudby-accent-rgb),0.06)]"
          >
            <ChevronDown size={13} className={`transition-transform ${expanded ? "rotate-180" : ""}`} />
          </button>
        </div>
        <div className="ml-auto flex items-center gap-2 shrink-0">
          {allRequiredConnected && (
            <div className="flex items-center gap-1.5 text-[12px] font-medium" style={{ color: "rgb(var(--hudby-success-rgb))" }}>
              <Check size={13} /> Ready
            </div>
          )}
          <Link
            to="/connectors"
            className="hudby-muted hover:hudby-text text-[12px] font-medium transition-colors"
          >
            Browse all
          </Link>
        </div>
      </div>
    </div>
  );
}