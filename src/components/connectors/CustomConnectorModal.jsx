import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X, Loader2, Globe, KeyRound, Link2 } from "lucide-react";

export default function CustomConnectorModal({ onClose, onConnectOAuth, onConnectToken }) {
  const [tab, setTab] = useState("token"); // "token" | "oauth"
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [serverUrl, setServerUrl] = useState("");
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const handleConnect = async () => {
    if (!serverUrl) { setError("Server URL is required"); return; }
    setBusy(true); setError(null);
    try {
      if (tab === "token") {
        if (!token) { setError("Token is required"); setBusy(false); return; }
        await onConnectToken({ server_url: serverUrl, token, display_name: name || "Custom Connector", description });
      } else {
        await onConnectOAuth({ provider_url: serverUrl, display_name: name || "Custom Connector", description });
      }
      onClose();
    } catch (e) {
      setError(e?.response?.data?.error || e?.message || "Connection failed");
    } finally { setBusy(false); }
  };

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
        onClick={onClose}
      >
        <motion.div
          initial={{ scale: 0.96, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.96, opacity: 0 }}
          transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
          className="hudby-surface hudby-border relative w-full max-w-md rounded-2xl border shadow-2xl"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="hudby-border flex items-center justify-between border-b px-5 py-4">
            <h2 className="hudby-text-bright text-[15px] font-semibold">Add Custom Connector</h2>
            <button onClick={onClose} className="hudby-muted hover:hudby-text flex h-8 w-8 items-center justify-center rounded-md hover:bg-[rgba(var(--hudby-accent-rgb),0.08)]">
              <X size={16} />
            </button>
          </div>

          <div className="space-y-4 px-5 py-5">
            {/* Tab switcher */}
            <div className="grid grid-cols-2 gap-1.5">
              <button
                onClick={() => setTab("token")}
                className="flex items-center justify-center gap-1.5 rounded-lg border py-2 text-[12.5px] font-medium transition-all"
                style={tab === "token" ? {
                  borderColor: "rgb(var(--hudby-accent-rgb))",
                  background: "rgba(var(--hudby-accent-rgb),0.08)",
                  color: "rgb(var(--hudby-accent-rgb))",
                } : { borderColor: "rgb(var(--hudby-border-rgb))", color: "rgb(var(--hudby-muted-rgb))" }}
              >
                <KeyRound size={13} /> Access Token
              </button>
              <button
                onClick={() => setTab("oauth")}
                className="flex items-center justify-center gap-1.5 rounded-lg border py-2 text-[12.5px] font-medium transition-all"
                style={tab === "oauth" ? {
                  borderColor: "rgb(var(--hudby-accent-rgb))",
                  background: "rgba(var(--hudby-accent-rgb),0.08)",
                  color: "rgb(var(--hudby-accent-rgb))",
                } : { borderColor: "rgb(var(--hudby-border-rgb))", color: "rgb(var(--hudby-muted-rgb))" }}
              >
                <Link2 size={13} /> OAuth
              </button>
            </div>

            {/* Display name */}
            <div>
              <label className="hudby-muted mb-1 block text-[11.5px] font-medium">Display Name</label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="My MCP Server"
                className="hudby-border hudby-surface-2 hudby-text w-full rounded-lg border px-3 py-2 text-[13px] focus:outline-none focus:border-[rgb(var(--hudby-accent-rgb))]"
              />
            </div>

            {/* Server URL */}
            <div>
              <label className="hudby-muted mb-1 block text-[11.5px] font-medium">Server URL</label>
              <div className="hudby-border hudby-surface-2 flex items-center rounded-lg border px-3">
                <Globe size={14} className="hudby-muted shrink-0" />
                <input
                  value={serverUrl}
                  onChange={(e) => setServerUrl(e.target.value)}
                  placeholder="https://example.com/mcp"
                  className="hudby-text hudby-surface-2 w-full bg-transparent px-2 py-2 text-[13px] focus:outline-none"
                />
              </div>
            </div>

            {/* Token (only for token tab) */}
            {tab === "token" && (
              <div>
                <label className="hudby-muted mb-1 block text-[11.5px] font-medium">Access Token</label>
                <textarea
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  placeholder="Paste your bearer token here..."
                  rows={3}
                  className="hudby-border hudby-surface-2 hudby-text hudby-mono w-full rounded-lg border px-3 py-2 text-[12px] focus:outline-none focus:border-[rgb(var(--hudby-accent-rgb))]"
                />
                <p className="hudby-muted mt-1 text-[10.5px] leading-relaxed">
                  The token is stored securely on the backend and never exposed to the browser after saving.
                </p>
              </div>
            )}

            {/* Description */}
            <div>
              <label className="hudby-muted mb-1 block text-[11.5px] font-medium">Description (optional)</label>
              <input
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="What does this connector do?"
                className="hudby-border hudby-surface-2 hudby-text w-full rounded-lg border px-3 py-2 text-[13px] focus:outline-none focus:border-[rgb(var(--hudby-accent-rgb))]"
              />
            </div>

            {/* Error */}
            {error && (
              <div className="rounded-lg border p-2.5 text-[12px]" style={{
                borderColor: "rgba(var(--hudby-danger-rgb),0.3)",
                background: "rgba(var(--hudby-danger-rgb),0.06)",
                color: "rgb(var(--hudby-danger-rgb))",
              }}>
                {error}
              </div>
            )}

            {/* Connect button */}
            <button
              onClick={handleConnect}
              disabled={busy || !serverUrl}
              className="flex w-full items-center justify-center gap-2 rounded-lg py-2.5 text-[13px] font-semibold text-white transition-all disabled:opacity-50"
              style={{ background: "linear-gradient(135deg, rgb(var(--hudby-accent-rgb)), rgb(var(--hudby-accent-deep-rgb)))" }}
            >
              {busy ? <><Loader2 size={14} className="animate-spin" /> Connecting...</> : "Connect"}
            </button>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}