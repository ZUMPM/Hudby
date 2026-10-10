import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X, Loader2, Globe, KeyRound, ExternalLink, ShieldCheck } from "lucide-react";

export default function ConnectorAuthModal({ provider, authInfo, onClose, onConnect }) {
  const [clientId, setClientId] = useState("");
  const [clientSecret, setClientSecret] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [serverUrl, setServerUrl] = useState("");
  const [customScopes, setCustomScopes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const isOAuth = authInfo?.auth_type === "oauth";
  const isApiKey = authInfo?.auth_type === "api_key";
  const needsUrl = authInfo?.needs_server_url;
  const redirectUri = `${window.location.origin}/connectors`;

  const handleConnect = async () => {
    setBusy(true);
    setError(null);
    try {
      const params = { provider_id: provider?.id };
      if (needsUrl) {
        if (!serverUrl) { setError("MCP server URL is required"); setBusy(false); return; }
        params.provider_url = serverUrl;
      }
      if (isOAuth) {
        if (!clientId) { setError("Client ID is required"); setBusy(false); return; }
        params.client_id = clientId;
        params.client_secret = clientSecret;
        if (customScopes) params.scopes = customScopes;
      }
      if (isApiKey) {
        if (!apiKey) { setError("API key is required"); setBusy(false); return; }
        params.api_key = apiKey;
      }
      await onConnect(params);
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
            <h2 className="hudby-text-bright text-[15px] font-semibold">Connect {provider?.name}</h2>
            <button onClick={onClose} className="hudby-muted hover:hudby-text flex h-8 w-8 items-center justify-center rounded-md hover:bg-[rgba(var(--hudby-accent-rgb),0.08)]">
              <X size={16} />
            </button>
          </div>

          <div className="hudby-scroll max-h-[70vh] space-y-4 overflow-y-auto px-5 py-5">
            {/* Description */}
            {provider?.description && (
              <p className="hudby-muted text-[12.5px] leading-relaxed">{provider.description}</p>
            )}

            {/* Setup instructions */}
            {authInfo?.setup_instructions && (
              <div className="rounded-lg border p-3 text-[12px] leading-relaxed" style={{
                borderColor: "rgba(var(--hudby-accent-rgb),0.2)",
                background: "rgba(var(--hudby-accent-rgb),0.04)",
                color: "rgb(var(--hudby-text-rgb))",
              }}>
                {authInfo.setup_instructions}
              </div>
            )}

            {/* Docs link */}
            {authInfo?.docs_url && (
              <a href={authInfo.docs_url} target="_blank" rel="noopener noreferrer"
                className="flex items-center gap-1.5 text-[12.5px] font-medium hover:underline" style={{ color: "rgb(var(--hudby-accent-rgb))" }}>
                <ExternalLink size={13} /> View {provider?.name} documentation
              </a>
            )}

            {/* Server URL (for providers without a remote MCP server) */}
            {needsUrl && (
              <div>
                <label className="hudby-muted mb-1 block text-[11.5px] font-medium">MCP Server URL</label>
                <div className="hudby-border hudby-surface-2 flex items-center rounded-lg border px-3">
                  <Globe size={14} className="hudby-muted shrink-0" />
                  <input value={serverUrl} onChange={(e) => setServerUrl(e.target.value)}
                    placeholder="https://your-mcp-server.com/mcp"
                    className="hudby-text hudby-surface-2 w-full bg-transparent px-2 py-2 text-[13px] focus:outline-none" />
                </div>
              </div>
            )}

            {/* OAuth fields */}
            {isOAuth && (
              <>
                <div>
                  <label className="hudby-muted mb-1 block text-[11.5px] font-medium">OAuth Client ID</label>
                  <input value={clientId} onChange={(e) => setClientId(e.target.value)}
                    placeholder="Your registered OAuth client ID"
                    className="hudby-border hudby-surface-2 hudby-text hudby-mono w-full rounded-lg border px-3 py-2 text-[12px] focus:outline-none focus:border-[rgb(var(--hudby-accent-rgb))]" />
                </div>
                <div>
                  <label className="hudby-muted mb-1 block text-[11.5px] font-medium">OAuth Client Secret</label>
                  <input value={clientSecret} onChange={(e) => setClientSecret(e.target.value)}
                    type="password" placeholder="Your OAuth client secret"
                    className="hudby-border hudby-surface-2 hudby-text hudby-mono w-full rounded-lg border px-3 py-2 text-[12px] focus:outline-none focus:border-[rgb(var(--hudby-accent-rgb))]" />
                </div>
                {authInfo?.oauth_metadata?.scopes?.length > 0 && (
                  <div>
                    <label className="hudby-muted mb-1 block text-[11.5px] font-medium">Scopes (optional — defaults shown)</label>
                    <input value={customScopes} onChange={(e) => setCustomScopes(e.target.value)}
                      placeholder={authInfo.oauth_metadata.scopes.join(" ") || "openid profile"}
                      className="hudby-border hudby-surface-2 hudby-text w-full rounded-lg border px-3 py-2 text-[12px] focus:outline-none focus:border-[rgb(var(--hudby-accent-rgb))]" />
                  </div>
                )}
                <div className="rounded-lg border p-2.5" style={{ borderColor: "rgba(var(--hudby-border-rgb),0.6)", background: "rgba(var(--hudby-muted-rgb),0.04)" }}>
                  <p className="hudby-muted text-[10.5px] leading-relaxed">
                    Register an OAuth application with {provider?.name} and set the redirect URI to:
                  </p>
                  <div className="hudby-mono mt-1.5 flex items-center gap-1.5 rounded bg-[rgba(var(--hudby-muted-rgb),0.1)] px-2 py-1.5 text-[10px] text-[rgb(var(--hudby-text-rgb))]">
                    <ShieldCheck size={11} className="shrink-0" style={{ color: "rgb(var(--hudby-accent-rgb))" }} />
                    {redirectUri}
                  </div>
                </div>
              </>
            )}

            {/* API key field */}
            {isApiKey && (
              <div>
                <label className="hudby-muted mb-1 block text-[11.5px] font-medium">
                  {needsUrl ? "API Key / Access Token" : "API Key / Personal Access Token"}
                </label>
                <textarea value={apiKey} onChange={(e) => setApiKey(e.target.value)}
                  placeholder="Paste your API key or access token here..."
                  rows={3}
                  className="hudby-border hudby-surface-2 hudby-text hudby-mono w-full rounded-lg border px-3 py-2 text-[12px] focus:outline-none focus:border-[rgb(var(--hudby-accent-rgb))]" />
                <p className="hudby-muted mt-1 text-[10.5px] leading-relaxed">
                  The key is stored securely on the backend and never exposed to the browser after saving.
                </p>
              </div>
            )}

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
            <button onClick={handleConnect} disabled={busy}
              className="flex w-full items-center justify-center gap-2 rounded-lg py-2.5 text-[13px] font-semibold text-white transition-all disabled:opacity-50"
              style={{ background: "linear-gradient(135deg, rgb(var(--hudby-accent-rgb)), rgb(var(--hudby-accent-deep-rgb)))" }}>
              {busy ? <><Loader2 size={14} className="animate-spin" /> Connecting...</> : "Connect"}
            </button>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}