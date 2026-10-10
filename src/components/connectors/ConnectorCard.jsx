import { motion } from "framer-motion";
import { Check, Loader2, Settings, AlertCircle, Plug } from "lucide-react";
import Favicon from "./Favicon";

export default function ConnectorCard({ provider, connection, onConnect, onConfigure, busy }) {
  const isConnected = !!connection;
  const isSetupRequired = provider?.setup_required;
  const status = connection?.status;

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="hudby-surface hudby-border relative flex flex-col rounded-xl border p-4 transition-all hover:border-[rgba(var(--hudby-accent-rgb),0.3)]"
    >
      {/* Top row: favicon + status */}
      <div className="flex items-start justify-between">
        <Favicon domain={provider?.domain} url={provider?.favicon_url || connection?.favicon_url} size={36} />
        {isConnected && (
          <div className="flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-medium"
            style={{
              background: status === "connected" ? "rgba(var(--hudby-success-rgb),0.1)" : "rgba(var(--hudby-warning-rgb),0.1)",
              color: status === "connected" ? "rgb(var(--hudby-success-rgb))" : "rgb(var(--hudby-warning-rgb))",
            }}>
            {status === "connected" ? <Check size={10} /> : <AlertCircle size={10} />}
            {status === "connected" ? "Connected" : status}
          </div>
        )}
        {isSetupRequired && !isConnected && (
          <div className="hudby-muted rounded-full bg-[rgba(var(--hudby-muted-rgb),0.1)] px-2 py-0.5 text-[10.5px] font-medium">
            Setup required
          </div>
        )}
      </div>

      {/* Name + description */}
      <div className="mt-3 flex-1">
        <h3 className="hudby-text-bright text-[14px] font-semibold">{provider?.name || connection?.provider_name}</h3>
        <p className="hudby-muted mt-1 line-clamp-2 text-[12px] leading-relaxed">
          {provider?.description || connection?.description || "Custom MCP connector"}
        </p>
      </div>

      {/* Category + tools count */}
      <div className="mt-3 flex items-center gap-2 text-[11px]">
        {provider?.category && (
          <span className="hudby-muted rounded-md hudby-surface-3 px-1.5 py-0.5">{provider.category}</span>
        )}
        {connection?.tools?.length > 0 && (
          <span className="hudby-muted flex items-center gap-1">
            <Plug size={10} /> {connection.tools.length} tools
          </span>
        )}
      </div>

      {/* Action button */}
      <div className="mt-3">
        {isConnected ? (
          <button
            onClick={() => onConfigure(connection)}
            className="hudby-border hudby-text flex w-full items-center justify-center gap-1.5 rounded-lg border py-2 text-[12.5px] font-medium transition-colors hover:bg-[rgba(var(--hudby-accent-rgb),0.06)]"
          >
            <Settings size={13} /> Configure
          </button>
        ) : isSetupRequired ? (
          <a
            href={provider?.docs_url}
            target="_blank"
            rel="noopener noreferrer"
            className="hudby-muted hudby-border flex w-full items-center justify-center gap-1.5 rounded-lg border py-2 text-[12.5px] font-medium transition-colors hover:bg-[rgba(var(--hudby-muted-rgb),0.06)]"
          >
            View docs
          </a>
        ) : (
          <button
            onClick={() => onConnect(provider)}
            disabled={busy}
            className="flex w-full items-center justify-center gap-1.5 rounded-lg py-2 text-[12.5px] font-semibold text-white transition-all disabled:opacity-50"
            style={{
              background: "linear-gradient(135deg, rgb(var(--hudby-accent-rgb)), rgb(var(--hudby-accent-deep-rgb)))",
            }}
          >
            {busy ? <><Loader2 size={13} className="animate-spin" /> Connecting...</> : <>Connect</>}
          </button>
        )}
      </div>
    </motion.div>
  );
}