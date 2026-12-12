import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X, Loader2, Globe, ExternalLink, AlertTriangle, Sparkles } from "lucide-react";
import AppCredentialsFields from "./AppCredentialsFields";
import GlassButton from "./GlassButton";

const inputCls = "hudby-border hudby-surface-2 hudby-text hudby-mono w-full rounded-lg border px-3 py-2 text-[12px] focus:outline-none focus:border-[rgb(var(--hudby-accent-rgb))]";

export default function ConnectorAuthModal({ provider, authInfo, onClose, onConnect, onSaveApp }) {
  const canRegisterApp = !!authInfo?.app_registration && !!authInfo?.is_admin;
  const [mode, setMode] = useState(authInfo?.auth_type === "oauth_app" && !provider?.managed ? "app" : "key");
  const [clientId, setClientId] = useState("");
  const [clientSecret, setClientSecret] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [serverUrl, setServerUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const needsUrl = authInfo?.needs_server_url;
  const urlOnly = needsUrl && authInfo?.auth_type === "oauth";
  const blocked = mode === "app" && !canRegisterApp;
  const unavailable = !!authInfo?.unavailable
    || authInfo?.auth_type === "oauth_app"
    || /rejected automatic app registration|doesn't support automatic app registration|OAuth app has to be registered once/i.test(authInfo?.missing || "");
  const mcpUrl = authInfo?.mcp_url || provider?.mcp_url || authInfo?.provider_url || "";

  const handleSubmit = async () => {
    if (blocked) { onClose(); return; }
    setBusy(true);
    setError(null);
    try {
      if (mode === "app") {
        if (!clientId.trim()) throw new Error("Client ID is required");
        await onSaveApp({ provider_id: provider?.id, client_id: clientId.trim(), client_secret: clientSecret.trim() });
      } else {
        const params = provider?.managed
          ? { provider_url: provider.mcp_url, display_name: provider.name, description: provider.description }
          : { provider_id: provider?.id };
        if (needsUrl) {
          if (!serverUrl.trim()) throw new Error("MCP server URL is required");
          params.provider_url = serverUrl.trim();
        }
        if (!urlOnly) {
          if (!apiKey.trim()) throw new Error("API key is required");
          params.api_key = apiKey.trim();
        }
        await onConnect(params);
      }
    } catch (e) {
      setError(e?.response?.data?.error || e?.message || "Connection failed");
    } finally { setBusy(false); }
  };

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
          className="connector-modal-panel hudby-surface hudby-border relative w-full max-w-md rounded-2xl border shadow-2xl"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="hudby-border flex items-center justify-between border-b px-5 py-4">
            <h2 className="hudby-text-bright text-[15px] font-semibold">
              {unavailable ? "We're working on it" : mode === "app" ? `Set up ${provider?.name}` : `Connect ${provider?.name}`}
            </h2>
            <button onClick={onClose} className="hudby-muted hover:hudby-text flex h-8 w-8 items-center justify-center rounded-md hover:bg-[rgb(var(--hudby-accent-rgb)/0.08)]">
              <X size={16} />
            </button>
          </div>

          <div className="hudby-scroll max-h-[70vh] space-y-4 overflow-y-auto px-5 py-5">
            {unavailable ? (
              <div className="space-y-4">
                <div className="flex items-start gap-3 rounded-xl border p-4" style={{
                  borderColor: "rgb(var(--hudby-accent-rgb) / 0.25)",
                  background: "linear-gradient(135deg, rgb(var(--hudby-accent-rgb) / 0.08), rgb(var(--hudby-accent-deep-rgb) / 0.03))",
                }}>
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl" style={{ background: "rgb(var(--hudby-accent-rgb) / 0.12)" }}>
                    <Sparkles size={17} style={{ color: "rgb(var(--hudby-accent-rgb))" }} />
                  </div>
                  <div>
                    <p className="hudby-text-bright text-[13px] font-semibold">Sorry, this connector isn't available just yet.</p>
                    <p className="hudby-muted mt-1 text-[12px] leading-relaxed">We're working on expanding HUDBY's connector support and hope to have it ready soon. Thanks for your patience!</p>
                  </div>
                </div>
                <p className="hudby-muted text-[11.5px] leading-relaxed">Please double-check that the MCP server URL below is correct.</p>
                {mcpUrl && <p className="hudby-muted hudby-mono break-all rounded-lg px-2.5 py-2 text-[10px]" style={{ background: "rgb(var(--hudby-surface-2-rgb))" }}>{mcpUrl}</p>}
              </div>
            ) : (
              <>
            {authInfo?.missing && (
              <div className="flex gap-2 rounded-lg border p-3 text-[12px] leading-relaxed" style={{
                borderColor: "rgb(var(--hudby-warning-rgb) / 0.3)", background: "rgb(var(--hudby-warning-rgb) / 0.06)", color: "rgb(var(--hudby-text-rgb))",
              }}>
                <AlertTriangle size={14} className="mt-0.5 shrink-0" style={{ color: "rgb(var(--hudby-warning-rgb))" }} />
                <span>{authInfo.missing}</span>
              </div>
            )}

            {mode === "key" && (authInfo?.setup_instructions || provider?.setup_instructions) && (
              <div className="rounded-lg border p-3 text-[12px] leading-relaxed" style={{
                borderColor: "rgb(var(--hudby-accent-rgb) / 0.2)", background: "rgb(var(--hudby-accent-rgb) / 0.04)", color: "rgb(var(--hudby-text-rgb))",
              }}>
                {authInfo?.setup_instructions || provider?.setup_instructions}
              </div>
            )}

            {(authInfo?.docs_url || provider?.docs_url) && (
              <a href={authInfo?.docs_url || provider?.docs_url} target="_blank" rel="noopener noreferrer"
                className="flex items-center gap-1.5 text-[12.5px] font-medium hover:underline" style={{ color: "rgb(var(--hudby-accent-rgb))" }}>
                <ExternalLink size={13} /> View {provider?.name} documentation
              </a>
            )}

            {canRegisterApp && authInfo?.auth_type === "api_key" && (
              <button onClick={() => setMode(mode === "app" ? "key" : "app")}
                className="text-[12px] font-medium hover:underline" style={{ color: "rgb(var(--hudby-accent-rgb))" }}>
                {mode === "app" ? "Use a personal access token instead" : "Register an OAuth app for one-click sign-in (admin)"}
              </button>
            )}

            {mode === "app" && canRegisterApp && (
              <AppCredentialsFields
                providerName={provider?.name}
                redirectUri={authInfo?.redirect_uri}
                scopes={authInfo?.scopes}
                clientId={clientId}
                clientSecret={clientSecret}
                onClientId={setClientId}
                onClientSecret={setClientSecret}
              />
            )}

            {blocked && (
              <p className="hudby-muted text-[12.5px] leading-relaxed">
                Only an admin of this app can register the OAuth app. Once it's set up, you'll be able to connect {provider?.name} with one click.
              </p>
            )}

            {mode === "key" && needsUrl && (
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

            {mode === "key" && !urlOnly && (
              <div>
                <label className="hudby-muted mb-1 block text-[11.5px] font-medium">API Key / Personal Access Token</label>
                <textarea value={apiKey} onChange={(e) => setApiKey(e.target.value)}
                  placeholder="Paste your API key or access token here..." rows={3} className={inputCls} />
                <p className="hudby-muted mt-1 text-[10.5px] leading-relaxed">
                  The key is stored securely on the backend, only for your account, and never exposed to the browser after saving.
                </p>
              </div>
            )}

            {error && (
              <div className="rounded-lg border p-2.5 text-[12px]" style={{
                borderColor: "rgb(var(--hudby-danger-rgb) / 0.3)", background: "rgb(var(--hudby-danger-rgb) / 0.06)", color: "rgb(var(--hudby-danger-rgb))",
              }}>
                {error}
              </div>
            )}

            <GlassButton onClick={handleSubmit} disabled={busy} className="w-full py-2.5 text-[13px]">
              {busy ? <><Loader2 size={14} className="animate-spin" /> Connecting...</> : blocked ? "Close" : mode === "app" ? "Save app & connect" : "Connect"}
            </GlassButton>
              </>
            )}
            {unavailable && <GlassButton onClick={onClose} className="w-full py-2.5 text-[13px]">Got it</GlassButton>}
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}