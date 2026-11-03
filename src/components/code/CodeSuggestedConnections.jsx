import { useEffect, useId, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ChevronDown, Plug, Check, Plus, ShieldCheck, Database, CreditCard,
  Workflow, RotateCw, Loader2, AlertCircle, Trash2, ExternalLink,
} from "lucide-react";
import { CATALOG } from "@/lib/connectorCatalog";
import CodeConnectButton from "./CodeConnectButton";
import Favicon from "@/components/connectors/Favicon";

// Only integrations that are provisioned and scoped to an individual generated app.
// GitHub and hosting providers remain in the builder's infrastructure controls.
const GROUPS = [
  { title: "Databases & data", icon: Database, ids: ["supabase", "neon", "airtable"], note: "A dedicated data resource for this app." },
  { title: "Payments", icon: CreditCard, ids: ["stripe", "paypal"], note: "Use the connected merchant account for app-specific payment flows." },
  { title: "Automation", icon: Workflow, ids: ["make", "zapier"], note: "Connect app events to app-specific workflows." },
];

function statusLabel(config) {
  if (!config) return "Not added";
  if (config.resource_status === "ready") return "Ready";
  if (config.resource_status === "unsupported") return "Connected";
  if (config.resource_status === "provisioning") return "Setting up";
  if (["needs_input", "needs_confirmation", "needs_permission", "failed"].includes(config.resource_status)) return "Needs attention";
  return "Added";
}

export default function CodeSuggestedConnections({
  project,
  connections = [],
  selectedIds = [],
  integrationConfig = {},
  onAdd,
  onRemove,
  onConnected,
  disabled = false,
}) {
  const [open, setOpen] = useState(false);
  const [detailsId, setDetailsId] = useState(null);
  const [savingId, setSavingId] = useState(null);
  const [saveError, setSaveError] = useState("");
  const panelId = useId();
  const triggerRef = useRef(null);
  const panelRef = useRef(null);

  const connectedByProvider = useMemo(() => {
    const map = new Map();
    (connections || []).forEach((connection) => {
      if (!map.has(connection.provider_id)) map.set(connection.provider_id, connection);
    });
    return map;
  }, [connections]);
  const selected = new Set(selectedIds);
  const selectedCount = selectedIds.length;

  useEffect(() => {
    if (!open) return;
    panelRef.current?.querySelector("button:not([disabled])")?.focus();
    return () => triggerRef.current?.focus();
  }, [open]);

  const addToProject = async (connection, provider) => {
    if (!connection?.id || savingId) return;
    setSavingId(connection.id);
    setSaveError("");
    try {
      // Project integrations always provision/reuse the app's own resource.
      // There is deliberately no create-vs-existing selector in this flow.
      const result = await onAdd?.(connection, {
        provider_id: provider.id,
        provider_name: provider.name,
        mode: "create",
        resource_reference: "",
        provision_input: "",
      });
      if (result === false) {
        setDetailsId(connection.id);
        setSaveError("Hudby couldn't save this integration. Please retry setup.");
      } else if (["needs_input", "needs_confirmation", "failed", "needs_permission"].includes(result?.status)) {
        setDetailsId(connection.id);
        setSaveError(result.message || "The provider needs attention before this app can use it.");
      } else {
        setDetailsId(null);
      }
      return result;
    } catch (error) {
      setDetailsId(connection.id);
      setSaveError(error?.message || "Hudby couldn't set up this integration. Please retry.");
      return { status: "failed", message: error?.message || "Setup failed." };
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="relative">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={panelId}
        disabled={disabled}
        className="hudby-surface-2 hudby-border hudby-text flex items-center gap-2 rounded-lg border px-3 py-1.5 text-[12px] font-medium transition-colors hover:border-[rgba(var(--hudby-accent-rgb),0.4)] disabled:opacity-50"
        title="Connect databases, payments and automation to this project"
      >
        <Plug size={13} />
        <span>Integrations</span>
        {selectedCount > 0 && (
          <span className="rounded-full px-1.5 py-0.5 text-[10px]" style={{ background: "rgba(var(--hudby-accent-rgb),0.12)", color: "rgb(var(--hudby-accent-rgb))" }}>
            {selectedCount}
          </span>
        )}
        <ChevronDown size={12} className={open ? "rotate-180 transition-transform" : "transition-transform"} />
      </button>

      <AnimatePresence>
        {open && (
          <>
            <button type="button" aria-label="Close integrations menu" className="fixed inset-0 z-40 cursor-default" onClick={() => setOpen(false)} />
            <motion.div
              initial={{ opacity: 0, y: -6, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -6, scale: 0.98 }}
              transition={{ duration: 0.14 }}
              ref={panelRef}
              id={panelId}
              role="dialog"
              aria-label="Project integrations"
              onKeyDown={(event) => { if (event.key === "Escape") setOpen(false); }}
              className="hudby-surface hudby-border absolute right-0 top-full z-50 mt-2 w-[min(92vw,410px)] overflow-hidden rounded-xl border shadow-2xl"
            >
              <div className="hudby-border border-b px-3.5 py-3">
                <div className="flex items-center gap-2">
                  <div className="flex h-7 w-7 items-center justify-center rounded-lg" style={{ background: "rgba(var(--hudby-accent-rgb),0.1)", color: "rgb(var(--hudby-accent-rgb))" }}>
                    <Plug size={14} />
                  </div>
                  <div className="min-w-0">
                    <p className="hudby-text-bright text-[12.5px] font-semibold">Project integrations</p>
                    <p className="hudby-muted text-[10.5px]">Resources are created and saved for {project?.title || "this app"} automatically.</p>
                  </div>
                </div>
              </div>

              <div className="hudby-scroll max-h-[min(68vh,560px)] overflow-y-auto p-2.5">
                {GROUPS.map((group) => {
                  const GroupIcon = group.icon;
                  return (
                    <section key={group.title} className="mb-3 last:mb-0">
                      <div className="mb-1.5 flex items-center gap-2 px-1">
                        <GroupIcon size={12} className="hudby-muted" />
                        <span className="hudby-text text-[11px] font-semibold">{group.title}</span>
                      </div>
                      <p className="hudby-muted mb-1.5 px-1 text-[10px]">{group.note}</p>
                      <div className="space-y-1">
                        {group.ids.map((providerId) => {
                          const provider = CATALOG.find((item) => item.id === providerId);
                          if (!provider?.mcp_url) return null;
                          const connection = connectedByProvider.get(providerId);
                          const isSelected = !!connection && selected.has(connection.id);
                          const savedConfig = connection ? integrationConfig?.[connection.id] : null;
                          const isDetailsOpen = !!connection && detailsId === connection.id;
                          const isSaving = !!connection && savingId === connection.id;
                          return (
                            <div key={providerId}>
                              <div className="hudby-surface-2 hudby-border flex items-center gap-2.5 rounded-lg border px-2.5 py-2">
                                <Favicon domain={provider.domain} url={connection?.favicon_url} size={25} style={{ flexShrink: 0 }} />
                                <div className="min-w-0 flex-1">
                                  <div className="hudby-text-bright text-[11.5px] font-semibold">{provider.name}</div>
                                  <div className="hudby-muted truncate text-[10px]">
                                    {providerId === "supabase" ? "Postgres · Auth · Edge Functions" :
                                      providerId === "neon" ? "Serverless Postgres database" :
                                      providerId === "airtable" ? "App-specific base, tables and records" :
                                      providerId === "stripe" ? "Checkout · subscriptions · webhooks" :
                                      providerId === "paypal" ? "Orders · checkout · payments" :
                                      providerId === "make" ? "App-specific workflow automation" :
                                      "App-specific Zapier workflows"}
                                  </div>
                                </div>
                                {connection ? (
                                  isSelected ? (
                                    <div className="flex shrink-0 items-center gap-1">
                                      <span className="flex items-center gap-1 rounded-md px-1.5 py-1 text-[9.5px] font-semibold" style={{
                                        background: savedConfig?.resource_status === "ready" || savedConfig?.resource_status === "unsupported" ? "rgba(var(--hudby-success-rgb),0.1)" : "rgba(var(--hudby-warning-rgb),0.1)",
                                        color: savedConfig?.resource_status === "ready" || savedConfig?.resource_status === "unsupported" ? "rgb(var(--hudby-success-rgb))" : "rgb(var(--hudby-warning-rgb))",
                                      }}>
                                        {isSaving ? <Loader2 size={10} className="animate-spin" /> : savedConfig?.resource_status === "ready" ? <Check size={10} /> : savedConfig?.resource_status === "failed" ? <AlertCircle size={10} /> : null}
                                        {isSaving ? "Setting up" : statusLabel(savedConfig)}
                                      </span>
                                      <button type="button" onClick={() => { setDetailsId(isDetailsOpen ? null : connection.id); setSaveError(""); }} disabled={disabled || isSaving} className="rounded-md p-1.5 hudby-muted transition-colors hover:hudby-text" title="View integration status">
                                        <ExternalLink size={12} />
                                      </button>
                                      <button type="button" onClick={() => onRemove?.(connection)} disabled={disabled || isSaving} className="rounded-md p-1.5 hudby-muted transition-colors hover:text-red-400" title="Remove from this project">
                                        <Trash2 size={12} />
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => addToProject(connection, provider)}
                                      disabled={disabled || isSaving || !!savingId}
                                      className="flex shrink-0 items-center gap-1 rounded-md px-2.5 py-1.5 text-[10.5px] font-semibold transition-colors disabled:opacity-50"
                                      style={{ background: "rgba(var(--hudby-accent-rgb),0.1)", color: "rgb(var(--hudby-accent-rgb))" }}
                                    >
                                      {isSaving ? <Loader2 size={11} className="animate-spin" /> : <Plus size={11} />}
                                      Add to app
                                    </button>
                                  )
                                ) : (
                                  <CodeConnectButton
                                    providerId={providerId}
                                    connected={false}
                                    compact
                                    label="Connect"
                                    onConnected={() => onConnected?.(providerId)}
                                  />
                                )}
                              </div>

                              <AnimatePresence>
                                {isDetailsOpen && isSelected && (
                                  <motion.div
                                    initial={{ opacity: 0, height: 0 }}
                                    animate={{ opacity: 1, height: "auto" }}
                                    exit={{ opacity: 0, height: 0 }}
                                    className="hudby-surface hudby-border mt-1.5 overflow-hidden rounded-lg border p-3"
                                  >
                                    <div className="flex items-start justify-between gap-2">
                                      <div className="min-w-0">
                                        <p className="hudby-text text-[11px] font-semibold">{savedConfig?.resource_name || provider.name + " connection"}</p>
                                        <p className="hudby-muted mt-1 text-[10px] leading-relaxed">{savedConfig?.resource_message || "This connection is attached to the current app. Hudby will reuse its saved project resource."}</p>
                                        {savedConfig?.resource_url && (
                                          <a href={savedConfig.resource_url} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex items-center gap-1 text-[10px]" style={{ color: "rgb(var(--hudby-accent-rgb))" }}>
                                            Open resource <ExternalLink size={10} />
                                          </a>
                                        )}
                                      </div>
                                      <button type="button" onClick={() => setDetailsId(null)} className="hudby-muted rounded-md px-1.5 py-1 text-[10px] hover:hudby-text">Close</button>
                                    </div>
                                    {saveError && (
                                      <p className="mt-2 text-[10.5px]" style={{ color: "rgb(var(--hudby-danger-rgb))" }}>{saveError}</p>
                                    )}
                                    {savedConfig?.resource_status !== "ready" && savedConfig?.resource_status !== "unsupported" && (
                                      <button
                                        type="button"
                                        onClick={() => addToProject(connection, provider)}
                                        disabled={disabled || isSaving || !!savingId}
                                        className="hudby-glass-btn mt-2 flex items-center gap-1.5 px-2.5 py-1.5 text-[10.5px] disabled:opacity-50"
                                      >
                                        {isSaving ? <Loader2 size={11} className="animate-spin" /> : <RotateCw size={11} />}
                                        Retry automatic setup
                                      </button>
                                    )}
                                  </motion.div>
                                )}
                              </AnimatePresence>
                            </div>
                          );
                        })}
                      </div>
                    </section>
                  );
                })}
              </div>

              <div className="hudby-border border-t px-3.5 py-2.5">
                <div className="flex items-start gap-2">
                  <ShieldCheck size={13} className="mt-0.5 shrink-0" style={{ color: "rgb(var(--hudby-success-rgb))" }} />
                  <p className="hudby-muted text-[10px] leading-relaxed">
                    Each app gets its own resource where the provider supports it. Existing resources are reused on retries, credentials stay server-side, and payment or destructive actions still require explicit approval. Hosting and deployment are managed separately above the preview.
                  </p>
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
