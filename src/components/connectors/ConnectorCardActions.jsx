import { useState } from "react";
import { Loader2, Settings, Unplug, Lock } from "lucide-react";

const gradient = { background: "linear-gradient(135deg, rgb(var(--hudby-accent-rgb)), rgb(var(--hudby-accent-deep-rgb)))" };

export default function ConnectorCardActions({ provider, connection, audit, isAdmin, onConnect, onConfigure, onDisconnect, busy }) {
  const [disconnecting, setDisconnecting] = useState(false);
  const needsApp = audit?.readiness === "needs_app";

  const disconnect = async () => {
    setDisconnecting(true);
    try { await onDisconnect(connection.id); } finally { setDisconnecting(false); }
  };

  if (connection) {
    return (
      <div className="flex gap-2">
        <button onClick={() => onConfigure(connection)}
          className="hudby-border hudby-text flex flex-1 items-center justify-center gap-1.5 rounded-lg border py-2 text-[12.5px] font-medium transition-colors hover:bg-[rgba(var(--hudby-accent-rgb),0.06)]">
          <Settings size={13} /> Configure
        </button>
        <button onClick={disconnect} disabled={disconnecting}
          className="flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-[12.5px] font-medium transition-colors hover:bg-[rgba(var(--hudby-danger-rgb),0.06)] disabled:opacity-50"
          style={{ borderColor: "rgba(var(--hudby-danger-rgb),0.3)", color: "rgb(var(--hudby-danger-rgb))" }}>
          {disconnecting ? <Loader2 size={13} className="animate-spin" /> : <Unplug size={13} />} Disconnect
        </button>
      </div>
    );
  }

  if (needsApp && !isAdmin) {
    return (
      <button disabled title={audit?.missing}
        className="hudby-border hudby-muted flex w-full cursor-not-allowed items-center justify-center gap-1.5 rounded-lg border py-2 text-[12.5px] font-medium">
        <Lock size={12} /> Admin setup required
      </button>
    );
  }

  return (
    <button onClick={() => onConnect(provider)} disabled={busy}
      className="flex w-full items-center justify-center gap-1.5 rounded-lg py-2 text-[12.5px] font-semibold text-white transition-all disabled:opacity-50"
      style={gradient}>
      {busy ? <><Loader2 size={13} className="animate-spin" /> Connecting...</> : needsApp ? "Set up app" : "Connect"}
    </button>
  );
}