import { motion } from "framer-motion";
import { Plug } from "lucide-react";
import Favicon from "./Favicon";
import AuthModeBadge from "./AuthModeBadge";
import ConnectorCardActions from "./ConnectorCardActions";

const STATUS = {
  connected: { label: "Connected", tone: "--hudby-success-rgb" },
  error: { label: "Error", tone: "--hudby-danger-rgb" },
  expired: { label: "Expired", tone: "--hudby-warning-rgb" },
  pending: { label: "Pending", tone: "--hudby-warning-rgb" },
  none: { label: "Not connected", tone: "--hudby-muted-rgb" },
};

export default function ConnectorCard(props) {
  const { provider, connection, audit } = props;
  const status = connection ? STATUS[connection.status] || STATUS.pending : STATUS.none;
  const scopes = audit?.scopes || [];

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="relative flex flex-col rounded-xl border border-[rgb(var(--hudby-surface-3-rgb))] bg-[rgb(var(--hudby-surface-rgb))] p-4 transition-colors duration-300 hover:border-[rgb(var(--hudby-border-rgb))] hover:bg-[rgb(var(--hudby-surface-2-rgb))]"
    >
      <div className="flex items-start justify-between">
        <Favicon domain={provider?.domain} url={provider?.favicon_url || connection?.favicon_url} size={36} />
        <span className="rounded-full px-2 py-0.5 text-[10.5px] font-medium"
          style={{ background: `rgba(var(${status.tone}),0.1)`, color: `rgb(var(${status.tone}))` }}>
          {status.label}
        </span>
      </div>

      <div className="mt-3 flex-1">
        <h3 className="hudby-text-bright text-[14px] font-semibold">{provider?.name || connection?.provider_name}</h3>
        <p className="hudby-muted mt-1 line-clamp-2 text-[12px] leading-relaxed">
          {provider?.description || connection?.description || "Custom MCP connector"}
        </p>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[11px]">
        {provider?.category && <span className="hudby-muted rounded-md hudby-surface-3 px-1.5 py-0.5">{provider.category}</span>}
        {provider?.id && <AuthModeBadge audit={audit} />}
        {connection?.tools?.length > 0 && (
          <span className="hudby-muted flex items-center gap-1"><Plug size={10} /> {connection.tools.length} tools</span>
        )}
      </div>

      {scopes.length > 0 && (
        <p className="hudby-muted mt-2 truncate text-[11px]" title={scopes.join(", ")}>
          Permissions: {scopes.slice(0, 3).join(", ")}{scopes.length > 3 ? ` +${scopes.length - 3}` : ""}
        </p>
      )}
      {connection?.status === "error" && connection.error_message && (
        <p className="mt-2 line-clamp-2 text-[11px]" style={{ color: "rgb(var(--hudby-danger-rgb))" }}>{connection.error_message}</p>
      )}

      <div className="mt-3">
        <ConnectorCardActions {...props} />
      </div>
    </motion.div>
  );
}