import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Check, Loader2, ArrowRight, KeyRound, AlertCircle, ExternalLink } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { openAuthUrl, prepareAuthWindow, closeAuthWindow } from "@/lib/openAuthUrl";

// Handles the full connect flow for a single provider.
// In embedded previews, the auth tab is opened synchronously before the network request,
// so logged-out users still reach the provider's real sign-in page.
export default function CodeConnectButton({ providerId, connected, onConnected, label }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [needsKey, setNeedsKey] = useState(false);
  const [needsUrl, setNeedsUrl] = useState(false);
  const [apiKey, setApiKey] = useState("");
  const [serverUrl, setServerUrl] = useState("");

  const startOAuth = async (extra = {}) => {
    const authWindow = prepareAuthWindow();
    if (authWindow.framed && !authWindow.popup) {
      setError("Your browser blocked the sign-in window. Allow pop-ups for Hudby and retry.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await base44.functions.invoke("mcpConnect", { provider_id: providerId, ...extra });
      const data = res.data || res;
      if (data.authorization_url) {
        let completed = false;
        const cleanup = () => {
          window.removeEventListener("message", handleMessage);
          window.removeEventListener("focus", handleFocus);
        };
        const refresh = () => {
          if (completed) return;
          completed = true;
          cleanup();
          onConnected?.();
        };
        const handleMessage = (event) => {
          if (event.origin === window.location.origin && event.data?.type === "hudby:connector-connected") refresh();
        };
        const handleFocus = () => {
          if (authWindow.popup?.closed) refresh();
          else onConnected?.();
        };
        window.addEventListener("message", handleMessage);
        window.addEventListener("focus", handleFocus);
        const navigation = openAuthUrl(data.authorization_url, window.location.pathname, authWindow);
        if (navigation !== "tab") cleanup();
        return;
      }
      closeAuthWindow(authWindow);
      if (data.success) {
        setNeedsKey(false);
        setNeedsUrl(false);
        onConnected?.();
        return;
      }
      if (data.setup_required) {
        if (data.needs_server_url) {
          setNeedsUrl(true);
        } else if (data.auth_type === "api_key") {
          setNeedsKey(true);
        } else {
          setError(data.missing || "This provider needs manual setup. Visit the Connectors page.");
        }
        return;
      }
      setError(data.error || "Failed to connect");
    } catch (e) {
      closeAuthWindow(authWindow);
      const errData = e?.response?.data || {};
      if (errData.setup_required) {
        if (errData.needs_server_url) setNeedsUrl(true);
        else if (errData.auth_type === "api_key") setNeedsKey(true);
        else setError(errData.missing || "Setup required");
      } else {
        setError(errData.error || e?.message || "Failed to connect");
      }
    } finally {
      setLoading(false);
    }
  };

  const handleConnect = () => startOAuth();

  const handleKeySubmit = () => {
    if (!apiKey.trim()) return;
    startOAuth({ api_key: apiKey.trim() });
  };

  const handleUrlKeySubmit = () => {
    if (!apiKey.trim() || !serverUrl.trim()) return;
    startOAuth({ provider_url: serverUrl.trim(), api_key: apiKey.trim() });
  };

  if (connected) {
    return (
      <div className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12px] font-semibold" style={{ background: "rgba(var(--hudby-success-rgb),0.1)", color: "rgb(var(--hudby-success-rgb))" }}>
        <Check size={13} /> Connected
      </div>
    );
  }

  if (needsKey) {
    return (
      <div className="space-y-2">
        <div className="flex gap-2">
          <input type="password" value={apiKey} onChange={(e) => setApiKey(e.target.value)} placeholder="Paste your API key or token" autoFocus
            className="hudby-surface-2 hudby-border hudby-text h-9 flex-1 rounded-lg border px-3 text-[12.5px] outline-none focus:border-[rgb(var(--hudby-accent-rgb))]"
            onKeyDown={(e) => e.key === "Enter" && handleKeySubmit()} />
          <button onClick={handleKeySubmit} disabled={loading || !apiKey.trim()} className="hudby-glass-btn h-9 px-3 text-[12px]">
            {loading ? <Loader2 size={13} className="animate-spin" /> : <ArrowRight size={13} />}
          </button>
        </div>
        {error && <p className="text-[11px]" style={{ color: "rgb(var(--hudby-danger-rgb))" }}>{error}</p>}
      </div>
    );
  }

  if (needsUrl) {
    return (
      <div className="space-y-2">
        <input type="url" value={serverUrl} onChange={(e) => setServerUrl(e.target.value)} placeholder="MCP server URL" autoFocus
          className="hudby-surface-2 hudby-border hudby-text h-9 w-full rounded-lg border px-3 text-[12.5px] outline-none focus:border-[rgb(var(--hudby-accent-rgb))]" />
        <div className="flex gap-2">
          <input type="password" value={apiKey} onChange={(e) => setApiKey(e.target.value)} placeholder="API key or token"
            className="hudby-surface-2 hudby-border hudby-text h-9 flex-1 rounded-lg border px-3 text-[12.5px] outline-none focus:border-[rgb(var(--hudby-accent-rgb))]"
            onKeyDown={(e) => e.key === "Enter" && handleUrlKeySubmit()} />
          <button onClick={handleUrlKeySubmit} disabled={loading || !apiKey.trim() || !serverUrl.trim()} className="hudby-glass-btn h-9 px-3 text-[12px]">
            {loading ? <Loader2 size={13} className="animate-spin" /> : <ArrowRight size={13} />}
          </button>
        </div>
        {error && <p className="text-[11px]" style={{ color: "rgb(var(--hudby-danger-rgb))" }}>{error}</p>}
      </div>
    );
  }

  if (error && error.includes("Connectors page")) {
    return (
      <div className="space-y-2">
        <div className="flex items-start gap-2 rounded-lg p-2.5" style={{ background: "rgba(var(--hudby-warning-rgb),0.06)", border: "1px solid rgba(var(--hudby-warning-rgb),0.2)" }}>
          <AlertCircle size={13} className="mt-0.5 shrink-0" style={{ color: "rgb(var(--hudby-warning-rgb))" }} />
          <p className="text-[11.5px] leading-relaxed" style={{ color: "rgb(var(--hudby-warning-rgb))" }}>{error}</p>
        </div>
        <a href="/connectors" className="inline-flex items-center gap-1.5 text-[12px] font-semibold" style={{ color: "rgb(var(--hudby-accent-rgb))" }}>
          Go to Connectors <ExternalLink size={11} />
        </a>
      </div>
    );
  }

  return (
    <div className="space-y-1.5">
      <button onClick={handleConnect} disabled={loading} className="hudby-glass-btn group px-3 py-1.5 text-[12px]">
        {loading ? <><Loader2 size={13} className="animate-spin" /> Connecting…</> : <><KeyRound size={12} /> {label || "Connect"}</>}
      </button>
      {providerId === "supabase" && error?.toLowerCase().includes("client_id") && (
        <div className="space-y-1">
          <p className="text-[10.5px] leading-relaxed" style={{ color: "var(--hudby-text-muted)" }}>
            If Supabase shows “Unrecognized client_id”, the saved OAuth registration may be stale.
          </p>
          <button type="button" onClick={() => startOAuth({ reset_oauth_registration: true })} disabled={loading}
            className="text-[11px] font-semibold underline underline-offset-2 disabled:opacity-50" style={{ color: "rgb(var(--hudby-accent-rgb))" }}>
            {loading ? "Refreshing sign-in…" : "Reset Supabase sign-in and retry"}
          </button>
        </div>
      )}
      <AnimatePresence>
        {error && (
          <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="text-[11px]" style={{ color: "rgb(var(--hudby-danger-rgb))" }}>
            {error}
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
}
