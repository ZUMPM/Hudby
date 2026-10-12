import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X, Loader2, Globe, KeyRound, Link2, Sparkles, ShieldCheck, ArrowRight } from "lucide-react";
import SecretInput from "./SecretInput";

const METHODS = [
  { id: "token", label: "Access Token", icon: KeyRound, hint: "Paste a bearer token or API key — fastest way to connect a private server." },
  { id: "oauth", label: "OAuth", icon: Link2, hint: "Sign in through the provider — we discover tools automatically." },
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
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-md"
        onClick={onClose}
      >
        <motion.div
          initial={{ scale: 0.96, opacity: 0, y: 8 }} animate={{ scale: 1, opacity: 1, y: 0 }} exit={{ scale: 0.96, opacity: 0, y: 8 }}
          transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
          className="relative w-full max-w-md overflow-hidden rounded-2xl border shadow-2xl"
          style={{ background: "rgb(var(--hudby-surface-rgb))", borderColor: "rgba(var(--hudby-border-rgb),0.7)" }}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header with gradient accent */}
          <div className="relative flex items-center justify-between border-b px-5 py-4" style={{ borderColor: "rgba(var(--hudby-border-rgb),0.6)" }}>
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl" style={{ background: "linear-gradient(135deg, rgba(var(--hudby-accent-rgb),0.2), rgba(var(--hudby-accent-deep-rgb),0.1))", boxShadow: "0 4px 12px -4px rgba(var(--hudby-accent-rgb),0.3)" }}>
                <Sparkles size={16} style={{ color: "rgb(var(--hudby-accent-rgb))" }} />
              </div>
              <div>
                <h2 className="hudby-text-bright text-[15px] font-semibold leading-tight">Add Custom Connector</h2>
                <p className="hudby-muted text-[11.5px]">Connect any MCP server to your AI</p>
              </div>
            </div>
            <button onClick={onClose} className="hudby-muted hover:hudby-text flex h-8 w-8 items-center justify-center rounded-lg transition-colors hover:bg-[rgba(var(--hudby-accent-rgb),0.08)]">
              <X size={16} />
            </button>
          </div>

          <div className="hudby-scroll max-h-[72vh] space-y-4 overflow-y-auto px-5 py-5">
            {/* Display name */}
            <div>
              <label className="hudby-muted mb-1.5 block text-[11.5px] font-medium">Name</label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="My MCP Server"
                className="w-full rounded-xl border px-3.5 py-2.5 text-[13px] transition-colors focus:outline-none"
                style={{ background: "rgb(var(--hudby-surface-2-rgb))", borderColor: "rgba(var(--hudby-border-rgb),0.6)", color: "rgb(var(--hudby-text-rgb))" }}
              />
            </div>

            {/* Server URL */}
            <div>
              <label className="hudby-muted mb-1.5 block text-[11.5px] font-medium">Server URL</label>
              <div className="flex items-center rounded-xl border px-3.5 transition-colors focus-within:border-[rgba(var(--hudby-accent-rgb),0.5)]" style={{ background: "rgb(var(--hudby-surface-2-rgb))", borderColor: "rgba(var(--hudby-border-rgb),0.6)" }}>
                <Globe size={14} className="hudby-muted shrink-0" />
                <input
                  value={serverUrl}
                  onChange={(e) => setServerUrl(e.target.value)}
                  placeholder="https://example.com/mcp"
                  className="hudby-text hudby-mono w-full bg-transparent px-2.5 py-2.5 text-[12.5px] focus:outline-none"
                />
              </div>
            </div>

            {/* Auth method — card selector */}
            <div>
              <label className="hudby-muted mb-2 block text-[11.5px] font-medium">Authentication</label>
              <div className="grid grid-cols-2 gap-2">
                {METHODS.map((m) => {
                  const Icon = m.icon;
                  const active = method === m.id;
                  return (
                    <button
                      key={m.id}
                      onClick={() => setMethod(m.id)}
                      className="flex flex-col items-center gap-1.5 rounded-xl border p-3 text-center transition-all duration-200"
                      style={active ? {
                        borderColor: "rgba(var(--hudby-accent-rgb),0.5)",
                        background: "linear-gradient(135deg, rgba(var(--hudby-accent-rgb),0.1), rgba(var(--hudby-accent-deep-rgb),0.04))",
                        color: "rgb(var(--hudby-accent-bright-rgb))",
                        boxShadow: "0 0 0 1px rgba(var(--hudby-accent-rgb),0.2), 0 4px 12px -6px rgba(var(--hudby-accent-rgb),0.3)",
                      } : { borderColor: "rgba(var(--hudby-border-rgb),0.6)", background: "rgb(var(--hudby-surface-2-rgb))", color: "rgb(var(--hudby-muted-rgb))" }}
                    >
                      <Icon size={16} />
                      <span className="text-[12px] font-semibold">{m.label}</span>
                    </button>
                  );
                })}
              </div>
              <p className="hudby-muted mt-2 flex items-start gap-1.5 text-[11px] leading-relaxed">
                {METHODS.find((m) => m.id === method).hint}
              </p>
            </div>

            {/* Secret (token method only) */}
            {method === "token" && (
              <div>
                <label className="hudby-muted mb-1.5 block text-[11.5px] font-medium">Access Token</label>
                <SecretInput value={token} onChange={setToken} placeholder="Paste your bearer token or API key..." />
              </div>
            )}

            {/* OAuth hint */}
            {method === "oauth" && (
              <div className="flex gap-2.5 rounded-xl border p-3 text-[11.5px] leading-relaxed" style={{
                borderColor: "rgba(var(--hudby-accent-rgb),0.2)", background: "linear-gradient(135deg, rgba(var(--hudby-accent-rgb),0.06), rgba(var(--hudby-accent-deep-rgb),0.02))", color: "rgb(var(--hudby-text-rgb))",
              }}>
                <ShieldCheck size={14} className="mt-0.5 shrink-0" style={{ color: "rgb(var(--hudby-accent-rgb))" }} />
                <span>We'll probe the server and redirect you to sign in. For public servers needing no auth, tools are discovered instantly.</span>
              </div>
            )}

            {/* Description */}
            <div>
              <label className="hudby-muted mb-1.5 block text-[11.5px] font-medium">Description <span className="opacity-60">(optional)</span></label>
              <input
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="What does this connector do?"
                className="w-full rounded-xl border px-3.5 py-2.5 text-[13px] transition-colors focus:outline-none"
                style={{ background: "rgb(var(--hudby-surface-2-rgb))", borderColor: "rgba(var(--hudby-border-rgb),0.6)", color: "rgb(var(--hudby-text-rgb))" }}
              />
            </div>

            {/* Error */}
            {error && (
              <div className="flex items-center gap-2 rounded-xl border p-3 text-[12px]" style={{
                borderColor: "rgba(var(--hudby-danger-rgb),0.3)", background: "rgba(var(--hudby-danger-rgb),0.06)", color: "rgb(var(--hudby-danger-rgb))",
              }}>
                <span>{error}</span>
              </div>
            )}

            {/* Connect button — premium glassmorphism */}
            <button
              onClick={handleConnect}
              disabled={busy || !canSubmit}
              className="group relative flex w-full items-center justify-center gap-2 overflow-hidden rounded-xl py-3 text-[13px] font-semibold text-white transition-all disabled:opacity-50"
              style={{ background: "linear-gradient(135deg, rgb(var(--hudby-accent-rgb)), rgb(var(--hudby-accent-deep-rgb)))", boxShadow: "0 8px 24px -8px rgba(var(--hudby-accent-rgb),0.5)" }}
            >
              <span className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100" style={{ background: "linear-gradient(115deg, rgba(255,255,255,0) 40%, rgba(255,255,255,0.15) 50%, rgba(255,255,255,0) 60%)" }} />
              {busy ? <><Loader2 size={15} className="animate-spin" /> Connecting...</> : <>Connect <ArrowRight size={14} className="transition-transform group-hover:translate-x-0.5" /></>}
            </button>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}