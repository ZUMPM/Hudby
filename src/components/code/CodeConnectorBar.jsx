import { useState } from "react";
import { Link } from "react-router-dom";
import { Github, Cloud, Server, Database, CreditCard, Zap, ChevronDown, ChevronUp, Plus } from "lucide-react";
import { base44 } from "@/api/base44Client";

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

  const requiredConnected = PROVIDERS.filter(p => p.required).every(p => getStatus(p.key).connected);
  const optionalConnected = PROVIDERS.filter(p => !p.required).filter(p => getStatus(p.key).connected);

  const visibleProviders = expanded ? PROVIDERS : PROVIDERS.slice(0, 5);

  return (
    <div className="hudby-border flex items-center gap-2 border-b px-4 py-2.5">
      <div className="flex items-center gap-1.5">
        {visibleProviders.map((p) => {
          const status = getStatus(p.key);
          const Icon = p.icon;
          return (
            <div
              key={p.key}
              className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[12px] font-medium ${
                status.connected
                  ? "hudby-surface-2 hudby-text"
                  : "hudby-muted"
              }`}
              style={!status.connected ? { border: "1px dashed rgba(var(--hudby-border-rgb),0.5)" } : undefined}
              title={status.connected ? `${p.label} connected` : `${p.label} not connected`}
            >
              <Icon size={13} style={status.connected ? { color: "rgb(var(--hudby-success-rgb))" } : undefined} />
              <span>{p.label}</span>
              {status.connected && (
                <span className="h-1.5 w-1.5 rounded-full" style={{ background: "rgb(var(--hudby-success-rgb))" }} />
              )}
            </div>
          );
        })}
        {!expanded && optionalConnected.length > 0 && (
          <span className="hudby-muted text-[11px]">+{optionalConnected.length} more</span>
        )}
        <button
          onClick={() => setExpanded(e => !e)}
          className="hudby-muted hover:hudby-text flex items-center gap-0.5 rounded-lg px-2 py-1.5 text-[11px] transition-colors hover:bg-[rgba(var(--hudby-accent-rgb),0.06)]"
        >
          {expanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
        </button>
      </div>
      <div className="ml-auto flex items-center gap-2">
        {!requiredConnected && (
          <Link
            to="/connectors"
            className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12px] font-semibold text-white transition-opacity hover:opacity-90"
            style={{ background: "linear-gradient(135deg, rgb(var(--hudby-accent-rgb)), rgb(var(--hudby-accent-deep-rgb)))" }}
          >
            <Plus size={13} /> Connect services
          </Link>
        )}
        <Link
          to="/connectors"
          className="hudby-muted hover:hudby-text text-[12px] font-medium transition-colors"
        >
          Browse all
        </Link>
      </div>
    </div>
  );
}