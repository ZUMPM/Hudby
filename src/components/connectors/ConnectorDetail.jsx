import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  X, Trash2, RefreshCw, Loader2, Check, AlertCircle, Wrench, Eye, Pencil, Plug,
} from "lucide-react";
import Favicon from "./Favicon";
import PermissionSwitcher from "./PermissionSwitcher";

export default function ConnectorDetail({ connection, onClose, onUpdate, onDisconnect }) {
  const [permissionMode, setPermissionMode] = useState(connection.permission_mode || "ask");
  const [toolOverrides, setToolOverrides] = useState(connection.tool_overrides || {});
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState(null);
  const [disconnecting, setDisconnecting] = useState(false);
  const [updatingPerm, setUpdatingPerm] = useState(false);

  const handlePermissionChange = async (mode) => {
    setPermissionMode(mode);
    setUpdatingPerm(true);
    try {
      await onUpdate("update_permission", { connection_id: connection.id, permission_mode: mode });
    } finally { setUpdatingPerm(false); }
  };

  const handleToolOverride = async (toolName, permission) => {
    const newOverrides = { ...toolOverrides };
    if (permission === "deny") newOverrides[toolName] = "deny";
    else if (permission === "allow") newOverrides[toolName] = "allow";
    else delete newOverrides[toolName];
    setToolOverrides(newOverrides);
    try {
      await onUpdate("update_tool_override", { connection_id: connection.id, tool_name: toolName, permission });
    } catch {}
  };

  const handleTest = async () => {
    setTesting(true); setTestResult(null);
    try {
      const res = await onUpdate("test", { connection_id: connection.id });
      setTestResult(res.success ? "success" : "failed");
    } catch { setTestResult("failed"); }
    finally { setTesting(false); }
  };

  const handleDisconnect = async () => {
    setDisconnecting(true);
    try { await onDisconnect(connection.id); onClose(); }
    finally { setDisconnecting(false); }
  };

  const tools = connection.tools || [];

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        className="connector-modal-overlay fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
        onClick={onClose}
      >
        <motion.div
          initial={{ scale: 0.96, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.96, opacity: 0 }}
          transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
          className="connector-modal-panel hudby-surface hudby-border hudby-scroll relative max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-2xl border shadow-2xl"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="hudby-border flex items-center justify-between border-b px-5 py-4">
            <div className="flex items-center gap-3">
              <Favicon domain="" url={connection.favicon_url} size={32} />
              <div>
                <h2 className="hudby-text-bright text-[16px] font-semibold">{connection.provider_name}</h2>
                <div className="flex items-center gap-2">
                  <span className="hudby-muted text-[11.5px]">{connection.provider_url}</span>
                </div>
              </div>
            </div>
            <button onClick={onClose} className="hudby-muted hover:hudby-text flex h-8 w-8 items-center justify-center rounded-md hover:bg-[rgb(var(--hudby-accent-rgb)/0.08)]">
              <X size={16} />
            </button>
          </div>

          <div className="space-y-5 px-5 py-5">
            {/* Status + test */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                {connection.status === "connected" ? (
                  <span className="flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[12px] font-medium"
                    style={{ background: "rgb(var(--hudby-success-rgb) / 0.1)", color: "rgb(var(--hudby-success-rgb))" }}>
                    <Check size={12} /> Connected
                  </span>
                ) : (
                  <span className="flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[12px] font-medium"
                    style={{ background: "rgb(var(--hudby-warning-rgb) / 0.1)", color: "rgb(var(--hudby-warning-rgb))" }}>
                    <AlertCircle size={12} /> {connection.status}
                  </span>
                )}
                {testResult === "success" && (
                  <span className="text-[12px] font-medium" style={{ color: "rgb(var(--hudby-success-rgb))" }}>Test passed</span>
                )}
                {testResult === "failed" && (
                  <span className="text-[12px] font-medium" style={{ color: "rgb(var(--hudby-danger-rgb))" }}>Test failed</span>
                )}
              </div>
              <button
                onClick={handleTest}
                disabled={testing}
                className="hudby-border hudby-text flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[12px] font-medium transition-colors hover:bg-[rgb(var(--hudby-accent-rgb)/0.06)] disabled:opacity-50"
              >
                {testing ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} />}
                Test
              </button>
            </div>

            {/* Permission mode */}
            <div>
              <label className="hudby-text-bright mb-2 block text-[12.5px] font-medium">Permission Mode</label>
              <PermissionSwitcher mode={permissionMode} onChange={handlePermissionChange} />
              {updatingPerm && <p className="hudby-muted mt-1.5 text-[11px]">Saving...</p>}
            </div>

            {/* Tools */}
            <div>
              <label className="hudby-text-bright mb-2 flex items-center gap-1.5 text-[12.5px] font-medium">
                <Wrench size={13} /> Available Tools ({tools.length})
              </label>
              {tools.length === 0 ? (
                <p className="hudby-muted rounded-lg hudby-surface-3 px-3 py-4 text-center text-[12px]">
                  No tools discovered. Try refreshing the connection.
                </p>
              ) : (
                <div className="hudby-scroll max-h-[300px] space-y-1.5 overflow-y-auto">
                  {tools.map((tool, i) => {
                    const isReadOnly = tool.annotations?.readOnlyHint;
                    const override = toolOverrides[tool.name];
                    return (
                      <div key={i} className="hudby-border hudby-surface-2 rounded-lg border p-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap 1.5">
                              <span className="hudby-text-bright text-[12.5px] font-medium">{tool.name}</span>
                              {isReadOnly ? (
                                <span className="flex items-center gap-0.5 rounded px-1 py-0.5 text-[9.5px] font-medium"
                                  style={{ background: "rgb(var(--hudby-success-rgb) / 0.1)", color: "rgb(var(--hudby-success-rgb))" }}>
                                  <Eye size={8} /> Read
                                </span>
                              ) : (
                                <span className="flex items-center gap-0.5 rounded px-1 py-0.5 text-[9.5px] font-medium"
                                  style={{ background: "rgb(var(--hudby-warning-rgb) / 0.1)", color: "rgb(var(--hudby-warning-rgb))" }}>
                                  <Pencil size={8} /> Write
                                </span>
                              )}
                            </div>
                            <p className="hudby-muted mt-0.5 line-clamp-2 text-[11px] leading-relaxed">
                              {tool.description || "No description available"}
                            </p>
                          </div>
                          {/* Per-tool override */}
                          <select
                            value={override || "inherit"}
                            onChange={(e) => handleToolOverride(tool.name, e.target.value === "inherit" ? null : e.target.value)}
                            className="hudby-border hudby-surface-3 hudby-text shrink-0 rounded-md border px-1.5 py-1 text-[10.5px] focus:outline-none"
                          >
                            <option value="inherit">Inherit</option>
                            <option value="allow">Allow</option>
                            <option value="deny">Deny</option>
                          </select>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Disconnect */}
            <button
              onClick={handleDisconnect}
              disabled={disconnecting}
              className="flex w-full items-center justify-center gap-1.5 rounded-lg border py-2.5 text-[12.5px] font-medium transition-colors disabled:opacity-50"
              style={{ borderColor: "rgb(var(--hudby-danger-rgb) / 0.3)", color: "rgb(var(--hudby-danger-rgb))", background: "rgb(var(--hudby-danger-rgb) / 0.04)" }}
            >
              {disconnecting ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />}
              Disconnect
            </button>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}