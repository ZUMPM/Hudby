import { useState } from "react";
import { motion } from "framer-motion";
import { Check, X, Loader2, ShieldCheck, Wrench } from "lucide-react";
import Favicon from "./Favicon";

// Simple approval card: favicon + connector + tool name, approve button, cancel below.
// onAlwaysAllow sets the connector to approve_all so it never asks again.
export default function ToolApprovalCard({ toolCall, connection, onApprove, onDeny, onAlwaysAllow }) {
  const [status, setStatus] = useState("pending"); // pending | executing | approved | denied | error
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);

  const handleApprove = async () => {
    setStatus("executing");
    try {
      const res = await onApprove();
      setResult(res);
      setStatus("approved");
    } catch (e) {
      setError(e?.message || "Tool execution failed");
      setStatus("error");
    }
  };

  const handleAlwaysAllow = async () => {
    setStatus("executing");
    try {
      if (onAlwaysAllow) await onAlwaysAllow();
      const res = await onApprove();
      setResult(res);
      setStatus("approved");
    } catch (e) {
      setError(e?.message || "Tool execution failed");
      setStatus("error");
    }
  };

  const handleDeny = () => {
    setStatus("denied");
    onDeny?.();
  };

  // ── Resolved states ──
  if (status === "approved") {
    return (
      <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
        className="hudby-border hudby-surface-2 my-3 rounded-xl border p-3.5">
        <div className="flex items-center gap-2.5">
          <Favicon domain="" url={connection?.favicon_url} size={24} />
          <div className="min-w-0 flex-1">
            <span className="hudby-text-bright text-[12.5px] font-semibold">{toolCall.name}</span>
            <span className="hudby-muted ml-1.5 text-[11px]">via {connection?.provider_name}</span>
          </div>
          <span className="flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-medium"
            style={{ background: "rgb(var(--hudby-success-rgb) / 0.1)", color: "rgb(var(--hudby-success-rgb))" }}>
            <Check size={10} /> Executed
          </span>
        </div>
        {result && (
          <div className="mt-2.5 rounded-lg p-2.5" style={{ background: "rgb(var(--hudby-success-rgb) / 0.06)" }}>
            <pre className="hudby-text hudby-mono hudby-scroll overflow-x-auto text-[11px] leading-relaxed max-h-40">
              {typeof result === "string" ? result : JSON.stringify(result, null, 2)}
            </pre>
          </div>
        )}
      </motion.div>
    );
  }

  if (status === "denied") {
    return (
      <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
        className="hudby-border hudby-surface-2 my-3 rounded-xl border p-3.5">
        <div className="flex items-center gap-2.5">
          <Favicon domain="" url={connection?.favicon_url} size={24} />
          <div className="min-w-0 flex-1">
            <span className="hudby-text-bright text-[12.5px] font-semibold">{toolCall.name}</span>
            <span className="hudby-muted ml-1.5 text-[11px]">via {connection?.provider_name}</span>
          </div>
          <span className="flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-medium"
            style={{ background: "rgb(var(--hudby-danger-rgb) / 0.1)", color: "rgb(var(--hudby-danger-rgb))" }}>
            <X size={10} /> Denied
          </span>
        </div>
      </motion.div>
    );
  }

  if (status === "error") {
    return (
      <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
        className="hudby-border hudby-surface-2 my-3 rounded-xl border p-3.5">
        <div className="flex items-center gap-2.5">
          <Favicon domain="" url={connection?.favicon_url} size={24} />
          <div className="min-w-0 flex-1">
            <span className="hudby-text-bright text-[12.5px] font-semibold">{toolCall.name}</span>
            <span className="hudby-muted ml-1.5 text-[11px]">via {connection?.provider_name}</span>
          </div>
          <span className="flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-medium"
            style={{ background: "rgb(var(--hudby-danger-rgb) / 0.1)", color: "rgb(var(--hudby-danger-rgb))" }}>
            <X size={10} /> Error
          </span>
        </div>
        {error && (
          <div className="mt-2.5 rounded-lg p-2.5 text-[11px]" style={{ background: "rgb(var(--hudby-danger-rgb) / 0.06)", color: "rgb(var(--hudby-danger-rgb))" }}>
            {error}
          </div>
        )}
      </motion.div>
    );
  }

  // ── Pending / executing — the simple card ──
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="hudby-border hudby-surface-2 my-3 rounded-xl border p-4"
    >
      {/* Favicon + connector + tool name */}
      <div className="flex items-center gap-3">
        <Favicon domain="" url={connection?.favicon_url} size={32} />
        <div className="min-w-0 flex-1">
          <div className="hudby-text-bright text-[13.5px] font-semibold">{connection?.provider_name}</div>
          <div className="hudby-muted flex items-center gap-1 text-[11.5px]">
            <Wrench size={10} /> {toolCall.name}
          </div>
        </div>
        <span className="flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-medium"
          style={{ background: "rgb(var(--hudby-warning-rgb) / 0.1)", color: "rgb(var(--hudby-warning-rgb))" }}>
          <ShieldCheck size={10} /> Approval
        </span>
      </div>

      {/* Arguments preview */}
      {toolCall.arguments && Object.keys(toolCall.arguments).length > 0 && (
        <div className="hudby-surface-3 mt-3 rounded-lg p-2.5">
          <div className="hudby-muted mb-1 text-[10px] font-medium uppercase tracking-wider">Task</div>
          <pre className="hudby-text hudby-mono overflow-x-auto text-[11px] leading-relaxed">
            {JSON.stringify(toolCall.arguments, null, 2)}
          </pre>
        </div>
      )}

      {/* Approve button (glass style) */}
      <button
        onClick={handleApprove}
        disabled={status === "executing"}
        className="hudby-glass-btn group mt-3 w-full py-2.5 text-[13px] disabled:opacity-50"
      >
        {status === "executing" ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
        Approve
      </button>

      {/* Always allow — sets connector to approve_all */}
      {onAlwaysAllow && (
        <button
          onClick={handleAlwaysAllow}
          disabled={status === "executing"}
          className="hudby-muted hover:hudby-text mt-2 w-full py-1.5 text-[12px] font-medium transition-colors disabled:opacity-50"
        >
          Approve and always allow
        </button>
      )}

      {/* Cancel below */}
      <button
        onClick={handleDeny}
        disabled={status === "executing"}
        className="hudby-muted hover:hudby-text mt-1 w-full py-1.5 text-[12px] font-medium transition-colors disabled:opacity-50"
      >
        Cancel
      </button>
    </motion.div>
  );
}