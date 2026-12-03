import { useEffect, useRef, useState } from "react";
import { Check, Database, ExternalLink, Loader2, RotateCw, Settings2 } from "lucide-react";
import CodeConnectButton from "./CodeConnectButton";
import Favicon from "@/components/connectors/Favicon";

function isPublishableKey(value) {
  const key = String(value || "").trim();
  if (/^sb_publishable_[a-z0-9_-]{12,}$/i.test(key)) return true;
  const parts = key.split(".");
  if (parts.length !== 3 || !parts[0].startsWith("eyJ")) return false;
  try {
    const encoded = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const payload = JSON.parse(atob(encoded.padEnd(Math.ceil(encoded.length / 4) * 4, "=")));
    return payload?.role === "anon";
  } catch {
    return false;
  }
}

export default function CodeSupabaseButton({
  project,
  connections = [],
  integrationConfig = {},
  enabled = false,
  onEnable,
  onSetup,
  onSaveProduction,
  onConnected,
  disabled = false,
}) {
  const [working, setWorking] = useState(false);
  const [selectedOrg, setSelectedOrg] = useState("");
  const [result, setResult] = useState(null);
  const [showProduction, setShowProduction] = useState(false);
  const [productionUrl, setProductionUrl] = useState("");
  const [productionKey, setProductionKey] = useState("");
  const [savingProduction, setSavingProduction] = useState(false);
  const [productionSaved, setProductionSaved] = useState(false);
  const [dismissedResult, setDismissedResult] = useState(false);
  const popupRef = useRef(null);
  const connection = connections.find((item) => item.provider_id === "supabase");
  const config = connection ? integrationConfig?.[connection.id] : null;
  const ready = config?.resource_status === "ready" && /^[a-z0-9]{10,40}$/i.test(String(config?.resource_id || ""));
  const hasDevPreviewCredentials = /^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(String(config?.resource_project_url || "")) && isPublishableKey(config?.resource_publishable_key);
  const needsPreviewSync = ready && !hasDevPreviewCredentials;
  const needsInput = config?.resource_status === "needs_input" ||
    config?.resource_status === "needs_confirmation" ||
    result?.status === "needs_input" ||
    result?.status === "needs_confirmation";
  const needsConfirmation = config?.resource_status === "needs_confirmation" || result?.status === "needs_confirmation";
  const availableOrganizations = result?.available_organizations || config?.resource_available_organizations || [];
  const costAmount = Number.isFinite(Number(result?.cost_amount)) ? Number(result.cost_amount) : Number(config?.resource_pending_cost_amount);
  const costRecurrence = result?.cost_recurrence || config?.resource_pending_cost_recurrence || "monthly";
  const costOrganization = result?.organization_name || config?.resource_pending_cost_org_name || "";
  const region = result?.region || config?.resource_pending_region || "us-east-1";
  const dashboardUrl = ready
    ? `https://supabase.com/dashboard/project/${encodeURIComponent(config.resource_id)}`
    : "https://supabase.com/dashboard";
  const productionConfigured = /^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(String(config?.production_project_url || "")) && isPublishableKey(config?.production_publishable_key);

  useEffect(() => {
    const handleOutsidePointer = (event) => {
      if (popupRef.current && !popupRef.current.contains(event.target)) {
        setResult(null);
        setDismissedResult(true);
        setShowProduction(false);
      }
    };
    document.addEventListener("mousedown", handleOutsidePointer);
    return () => document.removeEventListener("mousedown", handleOutsidePointer);
  }, []);

  useEffect(() => {
    setProductionUrl(config?.production_project_url || "");
    setProductionKey(config?.production_publishable_key || "");
    setProductionSaved(/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(String(config?.production_project_url || "")) && isPublishableKey(config?.production_publishable_key));
  }, [config?.production_project_url, config?.production_publishable_key]);

  const setup = async (provisionInput = "", mode = "create") => {
    if (!connection || !project?.id || working || disabled) return;
    setWorking(true);
    setResult(null);
    setDismissedResult(false);
    try {
      const next = await onSetup?.(connection, {
        mode,
        resource_reference: mode === "existing" ? String(config?.resource_id || "") : "",
        provision_input: provisionInput,
      }, project);
      setResult(next || { status: "failed", message: "Supabase setup returned no result." });
      if (next?.status === "ready") setSelectedOrg("");
    } catch (error) {
      setResult({ status: "failed", message: error?.message || "Supabase setup failed. Your project files are unchanged." });
    } finally {
      setWorking(false);
    }
  };

  const saveProduction = async () => {
    if (!connection || !project?.id || savingProduction || disabled) return;
    const url = productionUrl.trim().replace(/\/$/, "");
    const key = productionKey.trim();
    if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(url) || !isPublishableKey(key)) return;
    setSavingProduction(true);
    try {
      const ok = await onSaveProduction?.(connection, {
        production_project_url: url,
        production_publishable_key: key,
      }, project);
      setProductionSaved(!!ok);
    } finally {
      setSavingProduction(false);
    }
  };

  const productionUrlValid = /^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(productionUrl.trim().replace(/\/$/, ""));
  const productionKeyValid = isPublishableKey(productionKey);

  if (!connection) {
    return (
      <div ref={popupRef} className="flex items-center gap-2">
        <Favicon domain="supabase.com" size={15} />
        <CodeConnectButton providerId="supabase" connected={false} onConnected={onConnected} label="Connect Supabase" />
      </div>
    );
  }

  if (!project?.id) {
    return (
      <div ref={popupRef} className="flex items-center gap-2">
        <button
          type="button"
          onClick={onEnable}
          disabled={disabled}
          title="Use Supabase MCP to provision a development backend. Configure a separate production project before using real customer data."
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
      <div ref={popupRef} className="relative flex items-center gap-1.5">
        <a
          href={dashboardUrl}
          target="_blank"
          rel="noopener noreferrer"
          title="Open the development Supabase project. Do not use this MCP-connected project for real customer data."
          className="hudby-surface-2 hudby-border flex items-center gap-2 rounded-lg border px-3 py-1.5 text-[12px] font-medium transition-colors hover:border-[rgba(var(--hudby-accent-rgb),0.45)]"
          style={{ color: "rgb(var(--hudby-success-rgb))" }}
        >
          <Favicon domain="supabase.com" size={14} />
          <span>Supabase Dev</span>
          <Check size={12} />
          <ExternalLink size={11} className="hudby-muted" />
        </a>
        {needsPreviewSync && (
          <button
            type="button"
            onClick={() => setup("", "existing")}
            disabled={working || disabled}
            title="Retrieve the development project's public preview URL and publishable key without creating another project."
            className="hudby-surface-2 hudby-border rounded-lg border px-2.5 py-1.5 text-[11px] font-medium hudby-text disabled:opacity-50"
          >
            {working ? "Syncing…" : "Sync preview"}
          </button>
        )}
        <button
          type="button"
          onClick={() => setShowProduction((value) => !value)}
          disabled={disabled}
          title="Configure a separate production Supabase project"
          className={`hudby-surface-2 hudby-border flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-colors hover:border-[rgba(var(--hudby-accent-rgb),0.45)] ${productionConfigured ? "text-emerald-400" : "hudby-muted"}`}
        >
          <Settings2 size={12} />
          {productionConfigured ? "Production configured" : "Production setup"}
        </button>
        {showProduction && (
          <div className="absolute right-0 top-full z-50 mt-2 w-[min(92vw,390px)] rounded-xl border p-3 shadow-2xl hudby-surface hudby-border" style={{ boxShadow: "0 18px 50px rgba(0,0,0,0.38)" }}>
            <div className="mb-2">
              <p className="hudby-text text-[12px] font-semibold">Production Supabase project</p>
              <p className="hudby-muted mt-1 text-[10.5px] leading-relaxed">Use a separate project created in your Supabase dashboard. The MCP connection remains scoped to the development project and will never access production data.</p>
            </div>
            <label className="hudby-muted mb-1 block text-[10px]">Production project URL</label>
            <input
              value={productionUrl}
              onChange={(event) => { setProductionUrl(event.target.value); setProductionSaved(false); }}
              placeholder="https://your-project-ref.supabase.co"
              spellCheck={false}
              className="hudby-surface-2 hudby-border hudby-text mb-2 h-9 w-full rounded-lg border px-2.5 text-[11px] outline-none"
            />
            <label className="hudby-muted mb-1 block text-[10px]">Publishable key (never service-role)</label>
            <input
              value={productionKey}
              onChange={(event) => { setProductionKey(event.target.value); setProductionSaved(false); }}
              placeholder="sb_publishable_…"
              spellCheck={false}
              type="password"
              className="hudby-surface-2 hudby-border hudby-text h-9 w-full rounded-lg border px-2.5 text-[11px] outline-none"
            />
            <div className="mt-2 flex items-center justify-between gap-2">
              <p className="hudby-muted text-[10px]">{productionConfigured ? "A production config is saved." : "Only a public publishable/anon key is accepted."}</p>
              <button
                type="button"
                onClick={saveProduction}
                disabled={savingProduction || disabled || !productionUrlValid || !productionKeyValid}
                className="hudby-glass-btn inline-flex h-8 shrink-0 items-center gap-1.5 px-3 text-[10.5px] disabled:opacity-40"
              >
                {savingProduction ? <Loader2 size={11} className="animate-spin" /> : productionSaved ? <Check size={11} /> : null}
                {productionSaved ? "Saved" : "Save production"}
              </button>
            </div>
            {productionConfigured && (
              <a
                href={`https://supabase.com/dashboard/project/${encodeURIComponent(String(config.production_project_url).replace(/^https:\/\//i, "").split(".")[0])}`}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2 inline-flex items-center gap-1 text-[10.5px] font-medium text-emerald-400 hover:underline"
              >
                Open production dashboard <ExternalLink size={10} />
              </a>
            )}
            <p className="hudby-muted mt-2 text-[10px] leading-relaxed">Before sending live traffic, apply the repository's <code>supabase/migrations</code> and deploy <code>supabase/functions</code> to this production project through the dashboard or CLI. Rebuild the app after saving so it uses these production credentials.</p>
          </div>
        )}
      </div>
    );
  }

  const message = result?.message || config?.resource_message || config?.resource_required_input || "Create this app's isolated Supabase development project for Auth, database, storage and Edge Functions. A separate production project is required before using real customer data.";
  return (
    <div ref={popupRef} className="relative flex items-center gap-2">
      <button
        type="button"
        onClick={() => setup("")}
        disabled={working || disabled}
        className="hudby-surface-2 hudby-border flex items-center gap-2 rounded-lg border px-3 py-1.5 text-[12px] font-medium transition-colors hover:border-[rgba(var(--hudby-accent-rgb),0.45)] disabled:opacity-50"
      >
        {working ? <Loader2 size={13} className="animate-spin" /> : <Database size={13} />}
        {working ? "Setting up…" : config?.resource_status === "failed" ? "Retry Supabase Dev" : "Set up Supabase Dev"}
      </button>
      {!dismissedResult && (needsInput || result?.status === "failed" || config?.resource_status === "failed") && (
        <div className="absolute right-0 top-full z-50 mt-2 w-[min(92vw,360px)] rounded-xl border p-3 shadow-2xl hudby-surface hudby-border" style={{ boxShadow: "0 18px 50px rgba(0,0,0,0.38)" }}>
          {needsConfirmation ? (
            <>
              <div className="mb-2 flex items-center gap-2">
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-500/10 text-amber-400"><Database size={14} /></div>
                <div>
                  <p className="hudby-text text-[12px] font-semibold">Approve Supabase project</p>
                  <p className="hudby-muted text-[10px]">One-time development project setup</p>
                </div>
              </div>
              <p className="hudby-muted text-[11px] leading-relaxed">{message}</p>
              <div className="hudby-surface-2 hudby-border mt-3 rounded-lg border p-3">
                <div className="flex items-center justify-between gap-3">
                  <span className="hudby-muted text-[10.5px]">Estimated cost</span>
                  <span className="hudby-text text-[15px] font-semibold tabular-nums">${Number.isFinite(costAmount) ? costAmount.toFixed(2) : "—"} / {costRecurrence === "monthly" ? "month" : "hour"}</span>
                </div>
                <div className="mt-2 flex items-center justify-between gap-3 text-[10.5px]">
                  <span className="hudby-muted">Organization</span><span className="hudby-text text-right">{costOrganization || "Your Supabase organization"}</span>
                </div>
                <div className="mt-1 flex items-center justify-between gap-3 text-[10.5px]">
                  <span className="hudby-muted">Region</span><span className="hudby-text">{region}</span>
                </div>
                <div className="mt-1 flex items-center justify-between gap-3 text-[10.5px]">
                  <span className="hudby-muted">Project</span><span className="hudby-text max-w-[190px] truncate">{project?.title || "New app"}</span>
                </div>
              </div>
              <div className="mt-3 flex items-center justify-end gap-2">
                <button type="button" onClick={() => setResult(null)} disabled={working} className="hudby-muted rounded-lg px-3 py-2 text-[10.5px] hover:hudby-text">Not now</button>
                <button type="button" onClick={() => setup("APPROVE_COST")} disabled={working || !Number.isFinite(costAmount)} className="hudby-glass-btn inline-flex h-9 items-center gap-1.5 px-3 text-[10.5px] font-semibold disabled:opacity-40">
                  {working ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} />}
                  Approve & create
                </button>
              </div>
            </>
          ) : needsInput ? (
            <>
              <p className="hudby-text text-[11.5px] leading-relaxed">{message}</p>
              {availableOrganizations.length > 0 && (
                <div className="mt-3">
                  <label className="hudby-muted mb-1 block text-[10px]">Supabase organization</label>
                  <select value={selectedOrg} onChange={(event) => setSelectedOrg(event.target.value)} className="hudby-surface-2 hudby-border hudby-text h-9 w-full rounded-lg border px-2.5 text-[11px] outline-none">
                    <option value="">Choose organization</option>
                    {availableOrganizations.map((org) => <option key={org.id} value={org.id}>{org.name}</option>)}
                  </select>
                  <button type="button" onClick={() => setup("ORG:" + selectedOrg)} disabled={working || !selectedOrg} className="hudby-glass-btn mt-2 h-9 w-full px-3 text-[11px] disabled:opacity-40">
                    Continue
                  </button>
                </div>
              )}
            </>
          ) : (
            <>
              <p className="hudby-text text-[11.5px] leading-relaxed">{message}</p>
              {(result?.estimated_cost || config?.resource_estimated_cost) && <p className="hudby-muted mt-1 text-[10.5px]">Estimated cost: {result?.estimated_cost || config?.resource_estimated_cost}</p>}
              {(result?.status === "failed" || config?.resource_status === "failed") && (
                <button type="button" onClick={() => setup("")} disabled={working} className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-semibold hudby-text">
                  <RotateCw size={11} /> Retry setup
                </button>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
