import { useEffect, useId, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, Plug, Check, Plus, ShieldCheck, Database, Server, CreditCard, Workflow, Pencil, Trash2, Loader2 } from "lucide-react";
import { CATALOG } from "@/lib/connectorCatalog";
import CodeConnectButton from "./CodeConnectButton";
import Favicon from "@/components/connectors/Favicon";

const GROUPS = [
  { title: "Database & authentication", icon: Database, ids: ["supabase", "neon", "airtable"], note: "Store app data, users, records and schemas." },
  { title: "Backend & storage", icon: Server, ids: ["cloudflare", "netlify"], note: "Functions, APIs, files, environment secrets and server-side logic." },
  { title: "Payments", icon: CreditCard, ids: ["stripe", "paypal"], note: "Checkout, orders, subscriptions and webhooks." },
  { title: "Automation", icon: Workflow, ids: ["make", "zapier"], note: "Connect external apps and trigger workflows." },
];

function resourcePlaceholder(providerId, name) {
  if (providerId === "supabase") return "Supabase project reference or URL";
  if (providerId === "neon") return "Neon project ID or name";
  if (providerId === "netlify") return "Netlify site name or ID";
  if (providerId === "cloudflare") return "Pages project name or ID";
  if (providerId === "airtable") return "Airtable base ID (app...)";
  return `${name} workspace, project or resource ID`;
}

function resourceLabel(providerId) {
  if (providerId === "airtable") return "base";
  if (providerId === "netlify") return "site";
  if (providerId === "cloudflare") return "Pages project";
  if (["supabase", "neon"].includes(providerId)) return "project";
  return "workspace or resource";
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
  const [configuringId, setConfiguringId] = useState(null);
  const [resourceMode, setResourceMode] = useState("create");
  const [resourceReference, setResourceReference] = useState("");
  const [provisionInput, setProvisionInput] = useState("");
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

  const openConfiguration = (connection) => {
    const saved = integrationConfig?.[connection.id] || {};
    setConfiguringId(connection.id);
    setResourceMode(saved.mode === "existing" ? "existing" : "create");
    setResourceReference(saved.resource_reference || "");
    setProvisionInput(saved.provision_input || "");
    setSaveError("");
  };

  const saveConfiguration = async (connection, provider) => {
    setSavingId(connection.id);
    setSaveError("");
    try {
      const saved = await onAdd?.(connection, {
        provider_id: provider.id,
        provider_name: provider.name,
        mode: resourceMode,
        resource_reference: resourceMode === "existing" ? resourceReference.trim().slice(0, 240) : "",
        provision_input: resourceMode === "create" ? provisionInput.trim().slice(0, 1200) : "",
      });
      if (saved === false) {
        setSaveError("Hudby couldn't save this integration. Please try again.");
      } else if (["needs_input", "needs_confirmation", "failed"].includes(saved?.status)) {
        setSaveError(saved.message || "More information is needed to finish setting up this integration.");
      } else {
        setConfiguringId(null);
      }
    } catch (error) {
      setSaveError(error?.message || "Hudby couldn't save this integration. Please try again.");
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
        title="Connect databases, backend services, payments and automations to this project"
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
              aria-label="Suggested project integrations"
              onKeyDown={(event) => { if (event.key === "Escape") setOpen(false); }}
              className="hudby-surface hudby-border absolute right-0 top-full z-50 mt-2 w-[min(92vw,410px)] overflow-hidden rounded-xl border shadow-2xl"
            >
              <div className="hudby-border border-b px-3.5 py-3">
                <div className="flex items-center gap-2">
                  <div className="flex h-7 w-7 items-center justify-center rounded-lg" style={{ background: "rgba(var(--hudby-accent-rgb),0.1)", color: "rgb(var(--hudby-accent-rgb))" }}>
                    <Plug size={14} />
                  </div>
                  <div className="min-w-0">
                    <p className="hudby-text-bright text-[12.5px] font-semibold">Connect your app's services</p>
                    <p className="hudby-muted text-[10.5px]">For {project?.title || "this project"} · add more at any time.</p>
                    <p className="hudby-muted mt-1 text-[10px] leading-relaxed">Choose whether Hudby should create a separate resource or connect to one you already own. Your choice is saved with this app.</p>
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
                          const isConfiguring = !!connection && configuringId === connection.id;
                          return (
                            <div key={providerId}>
                              <div className="hudby-surface-2 hudby-border flex items-center gap-2.5 rounded-lg border px-2.5 py-2">
                                <Favicon domain={provider.domain} url={connection?.favicon_url} size={25} style={{ flexShrink: 0 }} />
                                <div className="min-w-0 flex-1">
                                  <div className="hudby-text-bright text-[11.5px] font-semibold">{provider.name}</div>
                                  <div className="hudby-muted truncate text-[10px]">
                                    {providerId === "supabase" ? "Auth · Postgres · Functions" :
                                      providerId === "neon" ? "Serverless Postgres database" :
                                      providerId === "airtable" ? "No-code database and workspace" :
                                      providerId === "cloudflare" ? "Workers · APIs · R2 storage" :
                                      providerId === "netlify" ? "Functions · environment secrets · deploys" :
                                      providerId === "stripe" ? "Payments · Checkout · Subscriptions" :
                                      providerId === "paypal" ? "Orders · Payments · Invoicing" :
                                      providerId === "make" ? "Visual workflow automation" :
                                      "Connect 9,000+ app actions"}
                                  </div>
                                </div>
                                {connection ? (
                                  isSelected ? (
                                    <div className="flex shrink-0 items-center gap-1">
                                      <span className="rounded-md px-1.5 py-1 text-[9.5px] font-semibold" style={{ background: "rgba(var(--hudby-success-rgb),0.1)", color: "rgb(var(--hudby-success-rgb))" }}>
                                        <Check size={10} className="mr-0.5 inline" />
                                        {savedConfig?.resource_status === "ready" ? "Ready" : savedConfig?.resource_status === "needs_input" || savedConfig?.resource_status === "needs_confirmation" ? "Needs info" : savedConfig?.resource_status === "unsupported" ? "Attached" : savedConfig?.mode === "existing" ? "Existing" : savedConfig?.mode === "create" ? "New" : "Set up"}
                                      </span>
                                      <button type="button" onClick={() => openConfiguration(connection)} disabled={disabled} className="rounded-md p-1.5 hudby-muted transition-colors hover:hudby-text" title="Edit resource setup">
                                        <Pencil size={12} />
                                      </button>
                                      <button type="button" onClick={() => onRemove?.(connection)} disabled={disabled} className="rounded-md p-1.5 hudby-muted transition-colors hover:text-red-400" title="Remove integration">
                                        <Trash2 size={12} />
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => openConfiguration(connection)}
                                      disabled={disabled}
                                      className="flex shrink-0 items-center gap-1 rounded-md px-2 py-1.5 text-[10.5px] font-semibold transition-colors"
                                      style={{ background: "rgba(var(--hudby-accent-rgb),0.1)", color: "rgb(var(--hudby-accent-rgb))" }}
                                    >
                                      <Plus size={11} /> Add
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
                                {isConfiguring && (
                                  <motion.div
                                    initial={{ opacity: 0, height: 0 }}
                                    animate={{ opacity: 1, height: "auto" }}
                                    exit={{ opacity: 0, height: 0 }}
                                    className="hudby-surface hudby-border mt-1.5 overflow-hidden rounded-lg border p-3"
                                  >
                                    <p className="hudby-text text-[11px] font-semibold">How should Hudby use {provider.name}?</p>
                                    <div className="mt-2 grid grid-cols-2 gap-2">
                                      <button
                                        type="button"
                                        onClick={() => setResourceMode("create")}
                                        disabled={disabled || savingId === connection.id}
                                        className="rounded-lg border px-2 py-2 text-left text-[10.5px] transition-colors"
                                        style={resourceMode === "create"
                                          ? { borderColor: "rgb(var(--hudby-accent-rgb))", background: "rgba(var(--hudby-accent-rgb),0.08)", color: "rgb(var(--hudby-text-bright-rgb))" }
                                          : { borderColor: "rgb(var(--hudby-border-rgb))", color: "rgb(var(--hudby-muted-rgb))" }}
                                      >
                                        <span className="block font-semibold">Create new</span>
                                        <span className="mt-0.5 block opacity-75">A separate {resourceLabel(provider.id)} for this app</span>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setResourceMode("existing")}
                                        disabled={disabled || savingId === connection.id}
                                        className="rounded-lg border px-2 py-2 text-left text-[10.5px] transition-colors"
                                        style={resourceMode === "existing"
                                          ? { borderColor: "rgb(var(--hudby-accent-rgb))", background: "rgba(var(--hudby-accent-rgb),0.08)", color: "rgb(var(--hudby-text-bright-rgb))" }
                                          : { borderColor: "rgb(var(--hudby-border-rgb))", color: "rgb(var(--hudby-muted-rgb))" }}
                                      >
                                        <span className="block font-semibold">Use existing</span>
                                        <span className="mt-0.5 block opacity-75">Connect to a resource you already own</span>
                                      </button>
                                    </div>
                                    {resourceMode === "existing" && (
                                      <div className="mt-2">
                                        <label className="hudby-muted mb-1 block text-[10px] font-medium">Existing {resourceLabel(provider.id)} reference (optional)</label>
                                        <input
                                          value={resourceReference}
                                          onChange={(event) => setResourceReference(event.target.value)}
                                          maxLength={240}
                                          placeholder={resourcePlaceholder(provider.id, provider.name)}
                                          disabled={disabled || savingId === connection.id}
                                          className="hudby-border hudby-surface-2 hudby-text w-full rounded-lg border px-2.5 py-2 text-[11px] outline-none focus:border-[rgb(var(--hudby-accent-rgb))]"
                                        />
                                      </div>
                                    )}
                                    {resourceMode === "create" && (
                                      <div className="mt-2">
                                        <label className="hudby-muted mb-1 block text-[10px] font-medium">
                                          {savedConfig?.resource_status === "needs_confirmation" ? "Cost approval / setup answer" : savedConfig?.resource_status === "needs_input" ? "Required workspace or organization details" : "Workspace / organization details (optional)"}
                                        </label>
                                        <input
                                          value={provisionInput}
                                          onChange={(event) => setProvisionInput(event.target.value)}
                                          maxLength={1200}
                                          placeholder={provider.id === "supabase" ? "Organization ID and preferred region, if known" : provider.id === "airtable" ? "Workspace name or ID, if you have more than one" : "Answer any setup question or provide a preferred workspace / region"}
                                          disabled={disabled || savingId === connection.id}
                                          className="hudby-border hudby-surface-2 hudby-text w-full rounded-lg border px-2.5 py-2 text-[11px] outline-none focus:border-[rgb(var(--hudby-accent-rgb))]"
                                        />
                                        <p className="hudby-muted mt-1 text-[9.5px]">Only enter workspace / organization IDs, regions or cost approval. Never paste passwords or API keys.</p>
                                      </div>
                                    )}
                                    <div className="mt-2 flex items-center justify-end gap-2">
                                      <button type="button" onClick={() => { setConfiguringId(null); setSaveError(""); }} disabled={savingId === connection.id} className="hudby-muted rounded-md px-2 py-1.5 text-[10.5px] hover:hudby-text">
                                        Cancel
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => saveConfiguration(connection, provider)}
                                        disabled={disabled || savingId === connection.id}
                                        className="hudby-glass-btn flex items-center gap-1.5 px-2.5 py-1.5 text-[10.5px] disabled:opacity-50"
                                      >
                                        {savingId === connection.id ? <Loader2 size={11} className="animate-spin" /> : <Check size={11} />}
                                        {["needs_input", "needs_confirmation", "failed"].includes(savedConfig?.resource_status) ? "Continue setup" : resourceMode === "create" ? "Create & add" : "Verify & add"}
                                      </button>
                                    </div>
                                    {saveError && (
                                      <p className="mt-2 text-[10.5px]" style={{ color: ["needs_input", "needs_confirmation"].includes(savedConfig?.resource_status) ? "rgb(var(--hudby-muted-rgb))" : "rgb(var(--hudby-danger-rgb))" }}>{saveError}</p>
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
                    Adding an integration starts setup for this app now. Where supported, Hudby creates or verifies a dedicated project, base or workspace named after this app and saves its reference here. Providers without a separate container are attached for feature-specific use. Any required organization/workspace choice, cost approval or sensitive action is confirmed first.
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
