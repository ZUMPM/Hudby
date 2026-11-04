import { useState } from "react";
import { Check, Database, ExternalLink, Loader2, RotateCw } from "lucide-react";
import CodeConnectButton from "./CodeConnectButton";
import Favicon from "@/components/connectors/Favicon";

export default function CodeSupabaseButton({
  project,
  connections = [],
  integrationConfig = {},
  enabled = false,
  onEnable,
  onSetup,
  onConnected,
  disabled = false,
}) {
  const [working, setWorking] = useState(false);
  const [input, setInput] = useState("");
  const [result, setResult] = useState(null);
  const connection = connections.find((item) => item.provider_id === "supabase");
  const config = connection ? integrationConfig?.[connection.id] : null;
  const ready = config?.resource_status === "ready" && /^[a-z0-9]{10,40}$/i.test(String(config?.resource_id || ""));
  const needsInput = config?.resource_status === "needs_input" ||
    config?.resource_status === "needs_confirmation" ||
    result?.status === "needs_input" ||
    result?.status === "needs_confirmation";
  const dashboardUrl = ready
    ? `https://supabase.com/dashboard/project/${encodeURIComponent(config.resource_id)}`
    : "https://supabase.com/dashboard";

  const setup = async (provisionInput = "") => {
    if (!connection || !project?.id || working || disabled) return;
    setWorking(true);
    setResult(null);
    try {
      const next = await onSetup?.(connection, {
        mode: "create",
        resource_reference: "",
        provision_input: provisionInput,
      }, project);
      setResult(next || { status: "failed", message: "Supabase setup returned no result." });
      if (next?.status === "ready") setInput("");
    } catch (error) {
      setResult({ status: "failed", message: error?.message || "Supabase setup failed. Your project files are unchanged." });
    } finally {
      setWorking(false);
    }
  };

  if (!connection) {
    return (
      <div className="flex items-center gap-2">
        <CodeConnectButton providerId="supabase" connected={false} onConnected={onConnected} label="Integrate Supabase" />
      </div>
    );
  }

  if (!project?.id) {
    return (
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onEnable}
          disabled={disabled}
          title="Use Supabase as this app's backend"
          className="hudby-surface-2 hudby-border flex items-center gap-2 rounded-lg border px-3 py-1.5 text-[12px] font-medium transition-colors hover:border-[rgba(var(--hudby-accent-rgb),0.45)] disabled:opacity-50"
          style={enabled ? { color: "rgb(var(--hudby-success-rgb))" } : undefined}
        >
          {enabled ? <Check size={13} /> : <Database size={13} />}
          {enabled ? "Supabase enabled" : "Use Supabase"}
        </button>
        <a href="https://supabase.com/dashboard" target="_blank" rel="noopener noreferrer" title="Open Supabase dashboard" className="hudby-muted rounded-lg p-1.5 transition-colors hover:hudby-text">
          <ExternalLink size={13} />
        </a>
      </div>
    );
  }

  if (ready) {
    return (
      <div className="flex items-center gap-2">
        <a
          href={dashboardUrl}
          target="_blank"
          rel="noopener noreferrer"
          title={`Configure ${config.resource_name || "this app"} in Supabase`}
          className="hudby-surface-2 hudby-border flex items-center gap-2 rounded-lg border px-3 py-1.5 text-[12px] font-medium transition-colors hover:border-[rgba(var(--hudby-accent-rgb),0.45)]"
          style={{ color: "rgb(var(--hudby-success-rgb))" }}
        >
          <Favicon domain="supabase.com" size={14} />
          <span>Supabase Dev</span>
          <Check size={12} />
          <ExternalLink size={11} className="hudby-muted" />
        </a>
      </div>
    );
  }

  const message = result?.message || config?.resource_message || config?.resource_required_input || "Create this app's isolated Supabase development project for Auth, database, storage and Edge Functions. A separate production project is required before using real customer data.";
  return (
    <div className="relative flex items-center gap-2">
      <button
        type="button"
        onClick={() => setup("")}
        disabled={working || disabled}
        className="hudby-surface-2 hudby-border flex items-center gap-2 rounded-lg border px-3 py-1.5 text-[12px] font-medium transition-colors hover:border-[rgba(var(--hudby-accent-rgb),0.45)] disabled:opacity-50"
      >
        {working ? <Loader2 size={13} className="animate-spin" /> : <Database size={13} />}
        {working ? "Setting up…" : config?.resource_status === "failed" ? "Retry Supabase Dev" : "Set up Supabase Dev"}
      </button>
      {(needsInput || result?.status === "failed" || config?.resource_status === "failed") && (
        <div className="absolute right-0 top-full z-50 mt-2 w-[min(92vw,360px)] rounded-xl border p-3 shadow-2xl hudby-surface hudby-border" style={{ boxShadow: "0 18px 50px rgba(0,0,0,0.38)" }}>
          <p className="hudby-text text-[11.5px] leading-relaxed">{message}</p>
          {(result?.estimated_cost || config?.resource_estimated_cost) && <p className="hudby-muted mt-1 text-[10.5px]">Estimated cost: {result?.estimated_cost || config?.resource_estimated_cost}</p>}
          {needsInput && (
            <div className="mt-2 flex gap-2">
              <input
                value={input}
                onChange={(event) => setInput(event.target.value)}
                onKeyDown={(event) => event.key === "Enter" && setup(input)}
                placeholder="Enter organization or requested details"
                className="hudby-surface-2 hudby-border hudby-text h-9 min-w-0 flex-1 rounded-lg border px-2.5 text-[11.5px] outline-none"
              />
              <button type="button" onClick={() => setup(input)} disabled={working || !input.trim()} className="hudby-glass-btn h-9 px-3 text-[11px] disabled:opacity-40">
                Continue
              </button>
            </div>
          )}
          {result?.status === "failed" && (
            <button type="button" onClick={() => setup(input)} disabled={working} className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-semibold hudby-text">
              <RotateCw size={11} /> Retry setup
            </button>
          )}
        </div>
      )}
    </div>
  );
}
