import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Check, X, Loader2, Wrench, ShieldCheck, ShieldOff } from "lucide-react";
import Favicon from "./Favicon";

export default function ToolApprovalCard({ toolCall, connection, onApprove, onDeny }) {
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

  const handleDeny = () => {
    setStatus("denied");
    onDeny?.();
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="hudby-border hudby-surface-2 my-3 rounded-xl border p-3.5"
    >
      {/* Header */}
      <div className="flex items-center gap-2.5">
        <Favicon domain="" url={connection?.favicon_url} size={24} />
        <div className="flex-1">
          <div className="flex items-center gap-1.5">
            <Wrench size={12} className="hudby-muted" />
            <span className="hudby-text-bright text-[12.5px] font-semibold">{toolCall.name}</span>
            <span className="hudby-muted text-[11px]">via {connection?.provider_name}</span>
          </div>
        </div>
        {/* Status badge */}
        {status === "pending" && (
          <span className="hudby-muted flex items-center gap-1 rounded-full bg-[rgba(var(--hudby-warning-rgb),0.1)] px-2 py-0.5 text-[10.5px] font-medium"
            style={{ color: "rgb(var(--hudby-warning-rgb))" }}>
            <ShieldCheck size={10} /> Needs approval
          </span>
        )}
        {status === "executing" && (
          <span className="hudby-muted flex items-center gap-1 text-[10.5px]">
            <Loader2 size={11} className="animate-spin" /> Executing...
          </span>
        )}
        {status === "approved" && (
          <span className="flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-medium"
            style={{ background: "rgba(var(--hudby-success-rgb),0.1)", color: "rgb(var(--hudby-success-rgb))" }}>
            <Check size={10} /> Executed
          </span>
        )}
        {status === "denied" && (
          <span className="flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-medium"
            style={{ background: "rgba(var(--hudby-danger-rgb),0.1)", color: "rgb(var(--hudby-danger-rgb))" }}>
            <ShieldOff size={10} /> Denied
          </span>
        )}
        {status === "error" && (
          <span className="flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-medium"
            style={{ background: "rgba(var(--hudby-danger-rgb),0.1)", color: "rgb(var(--hudby-danger-rgb))" }}>
            <X size={10} /> Error
          </span>
        )}
      </div>

      {/* Arguments */}
      {toolCall.arguments && Object.keys(toolCall.arguments).length > 0 && (
        <div className="hudby-surface-3 mt-2.5 rounded-lg p-2.5">
          <div className="hudby-muted mb-1 text-[10px] font-medium uppercase tracking-wider">Arguments</div>
          <pre className="hudby-text hudby-mono overflow-x-auto text-[11px] leading-relaxed">
            {JSON.stringify(toolCall.arguments, null, 2)}
          </pre>
        </div>
      )}

      {/* Result */}
      {status === "approved" && result && (
        <div className="mt-2.5 rounded-lg p-2.5" style={{ background: "rgba(var(--hudby-success-rgb),0.06)" }}>
          <div className="hudby-muted mb-1 text-[10px] font-medium uppercase tracking-wider">Result</div>
          <pre className="hudby-text hudby-mono hudby-scroll overflow-x-auto text-[11px] leading-relaxed max-h-40">
            {typeof result === "string" ? result : JSON.stringify(result, null, 2)}
          </pre>
        </div>
      )}

      {/* Error */}
      {status === "error" && error && (
        <div className="mt-2.5 rounded-lg p-2.5 text-[11px]" style={{ background: "rgba(var(--hudby-danger-rgb),0.06)", color: "rgb(var(--hudby-danger-rgb))" }}>
          {error}
        </div>
      )}

      {/* Action buttons */}
      {status === "pending" && (
        <div className="mt-3 flex gap-2">
          <button
            onClick={handleApprove}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-lg py-2 text-[12px] font-semibold text-white transition-all"
            style={{ background: "linear-gradient(135deg, rgb(var(--hudby-success-rgb)), rgb(16,185,129))" }}
          >
            <Check size={13} /> Approve once
          </button>
          <button
            onClick={handleDeny}
            className="hudby-border hudby-text flex flex-1 items-center justify-center gap-1.5 rounded-lg border py-2 text-[12px] font-medium transition-colors hover:bg-[rgba(var(--hudby-danger-rgb),0.06)]"
          >
            <X size={13} /> Deny
          </button>
        </div>
      )}
    </motion.div>
  );
}