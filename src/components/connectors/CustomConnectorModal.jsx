import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X, Loader2, Globe, KeyRound, Link2, Sparkles, ShieldCheck } from "lucide-react";
import SecretInput from "./SecretInput";

const METHODS = [
  { id: "token", label: "Access Token", icon: KeyRound, hint: "Paste a bearer token or API key" },
  { id: "oauth", label: "OAuth", icon: Link2, hint: "Sign in through the provider — we discover tools automatically" },
];

export default function CustomConnectorModal({ onClose, onConnectOAuth, onConnectToken }) {
  const [method, setMethod] = useState("token");
  const [name, setName] = useState("");
  const [serverUrl, setServerUrl] = useState("");
  const [token, setToken] = useState("");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const canSubmit = serverUrl.trim() && (method === "oauth" || token.trim());

  const handleConnect = async () => {
    if (!serverUrl.trim()) { setError("Server URL is required"); return; }
    setBusy(true); setError(null);
    try {
      const label = name.trim() || "Custom Connector";
      if (method === "token") {
        if (!token.trim()) { setError("Access token is required"); setBusy(false); return; }
        await onConnectToken({ server_url: serverUrl.trim(), token: token.trim(), display_name: label, description: description.trim() });
      } else {
        await onConnectOAuth({ provider_url: serverUrl.trim(), display_name: label, description: description.trim() });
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
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg" style={{ background: "rgba(var(--hudby-accent-rgb),0.1)" }}>
                <Sparkles size={15} style={{ color: "rgb(var(--hudby-accent-rgb))" }} />
              </div>
              <h2 className="hudby-text-bright text-[15px] font-semibold">Add Custom Connector</h2>
            </div>
            <button onClick={onClose} className="hudby-muted hover:hudby-text flex h-8 w-8 items-center justify-center rounded-md hover:bg-[rgba(var(--hudby-accent-rgb),0.08)]">
              <X size={16} />
            </button>
          </div>

          <div className="hudby-scroll max-h-[72vh] space-y-4 overflow-y-auto px-5 py-5">
            {/* Display name */}
            <div>
              <label className="hudby-muted mb-1 block text-[11.5px] font-medium">Name</label>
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
              <div className="hudby-border hudby-surface-2 flex items-center rounded-lg border px-3 focus-within:border-[rgb(var(--hudby-accent-rgb))]">
                <Globe size={14} className="hudby-muted shrink-0" />
                <input
                  value={serverUrl}
                  onChange={(e) => setServerUrl(e.target.value)}
                  placeholder="https://example.com/mcp"
                  className="hudby-text hudby-mono w-full bg-transparent px-2 py-2 text-[12.5px] focus:outline-none"
                />
              </div>
            </div>

            {/* Auth method */}
            <div>
              <label className="hudby-muted mb-1.5 block text-[11.5px] font-medium">Authentication</label>
              <div className="grid grid-cols-2 gap-1.5">
                {METHODS.map((m) => {
                  const Icon = m.icon;
                  const active = method === m.id;
                  return (
                    <button
                      key={m.id}
                      onClick={() => setMethod(m.id)}
                      className="flex items-center justify-center gap-1.5 rounded-lg border py-2 text-[12.5px] font-medium transition-all"
                      style={active ? {
                        borderColor: "rgba(var(--hudby-accent-rgb),0.5)",
                        background: "rgba(var(--hudby-accent-rgb),0.08)",
                        color: "rgb(var(--hudby-accent-rgb))",
                      } : { borderColor: "rgb(var(--hudby-border-rgb))", color: "rgb(var(--hudby-muted-rgb))" }}
                    >
                      <Icon size={13} /> {m.label}
                    </button>
                  );
                })}
              </div>
              <p className="hudby-muted mt-1.5 text-[10.5px] leading-relaxed">
                {METHODS.find((m) => m.id === method).hint}
              </p>
            </div>

            {/* Secret (token method only) */}
            {method === "token" && (
              <div>
                <label className="hudby-muted mb-1 block text-[11.5px] font-medium">Access Token</label>
                <SecretInput value={token} onChange={setToken} placeholder="Paste your bearer token or API key..." />
              </div>
            )}

            {/* OAuth hint */}
            {method === "oauth" && (
              <div className="flex gap-2 rounded-lg border p-3 text-[11.5px] leading-relaxed" style={{
                borderColor: "rgba(var(--hudby-accent-rgb),0.2)", background: "rgba(var(--hudby-accent-rgb),0.04)", color: "rgb(var(--hudby-text-rgb))",
              }}>
                <ShieldCheck size={14} className="mt-0.5 shrink-0" style={{ color: "rgb(var(--hudby-accent-rgb))" }} />
                <span>We'll probe the server and redirect you to sign in. For public servers needing no auth, tools are discovered instantly.</span>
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
                borderColor: "rgba(var(--hudby-danger-rgb),0.3)", background: "rgba(var(--hudby-danger-rgb),0.06)", color: "rgb(var(--hudby-danger-rgb))",
              }}>
                {error}
              </div>
            )}

            {/* Connect button */}
            <button
              onClick={handleConnect}
              disabled={busy || !canSubmit}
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