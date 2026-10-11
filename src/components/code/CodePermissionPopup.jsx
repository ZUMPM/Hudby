import { motion } from "framer-motion";
import { Shield, ShieldAlert } from "lucide-react";

// In-chat permission popup — shown when the AI needs a connector permission
// that hasn't been granted yet. The user approves or denies, and the workflow resumes.
export default function CodePermissionPopup({ request, onApprove, onDeny }) {
  if (!request) return null;
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex justify-start"
    >
      <div
        className="max-w-[90%] rounded-2xl rounded-bl-md border p-3.5"
        style={{
          background: "rgba(var(--hudby-surface-rgb))",
          borderColor: "rgba(var(--hudby-warning-rgb),0.3)",
        }}
      >
        <div className="flex items-center gap-2 mb-2">
          <div
            className="flex h-7 w-7 items-center justify-center rounded-lg"
            style={{ background: "rgba(var(--hudby-warning-rgb),0.1)" }}
          >
            <ShieldAlert size={14} style={{ color: "rgb(var(--hudby-warning-rgb))" }} />
          </div>
          <span className="hudby-text-bright text-[13px] font-semibold">Permission required</span>
        </div>
        <div className="space-y-1.5 text-[12.5px] leading-relaxed hudby-muted">
          <p>
            <span className="hudby-text font-medium">{request.connector}</span> — {request.action}
          </p>
          <p>{request.reason}</p>
          {request.scope && (
            <p className="text-[11.5px]">
              Scope: <code className="hudby-mono hudby-text">{request.scope}</code>
            </p>
          )}
        </div>
        <div className="mt-3 flex gap-2">
          <button
            onClick={onApprove}
            className="rounded-lg px-3 py-1.5 text-[12.5px] font-medium text-white transition-opacity hover:opacity-90"
            style={{ background: "linear-gradient(135deg, rgb(var(--hudby-accent-rgb)), rgb(var(--hudby-accent-deep-rgb)))" }}
          >
            <Shield size={13} className="mr-1 inline" /> Approve
          </button>
          <button
            onClick={onDeny}
            className="hudby-border hudby-muted rounded-lg border px-3 py-1.5 text-[12.5px] font-medium transition-colors hover:opacity-80"
          >
            Deny
          </button>
        </div>
      </div>
    </motion.div>
  );
}