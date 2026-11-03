import { useEffect, useId, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  Check,
  ChevronDown,
  CreditCard,
  Database,
  ExternalLink,
  Loader2,
  Plug,
  Plus,
  RotateCw,
  Search,
  ShieldCheck,
  Trash2,
  Workflow,
  X,
} from "lucide-react";
import { CATALOG } from "@/lib/connectorCatalog";
import CodeConnectButton from "./CodeConnectButton";
import Favicon from "@/components/connectors/Favicon";

// This is deliberately a short, project-scoped MCP list. GitHub and hosting
// providers are builder infrastructure and must not appear in this menu.
const GROUPS = [
  {
    title: "Databases & data",
    icon: Database,
    ids: ["supabase", "neon", "airtable"],
    note: "A dedicated database or data workspace for this app.",
  },
  {
    title: "Payments",
    icon: CreditCard,
    ids: ["stripe", "paypal"],
    note: "Use your connected merchant account for app-specific checkout flows.",
  },
  {
    title: "Automation",
    icon: Workflow,
    ids: ["make", "zapier"],
    note: "Connect this app to its own automations and workflows.",
  },
];

function statusLabel(config) {
  if (!config) return "Added";
  if (config.resource_status === "ready") return "Ready";
  if (config.resource_status === "unsupported") return "Account linked";
  if (config.resource_status === "provisioning") return "Setting up";
  if (["needs_input", "needs_confirmation", "needs_permission", "failed"].includes(config.resource_status)) return "Needs attention";
  return "Added";
}

function statusStyle(config) {
  if (config?.resource_status === "ready" || config?.resource_status === "unsupported") {
    return {
      background: "rgba(var(--hudby-success-rgb),0.1)",
      color: "rgb(var(--hudby-success-rgb))",
    };
  }
  if (["failed", "needs_input", "needs_confirmation", "needs_permission"].includes(config?.resource_status)) {
    return {
      background: "rgba(var(--hudby-danger-rgb),0.1)",
      color: "rgb(var(--hudby-danger-rgb))",
    };
  }
  return {
    background: "rgba(var(--hudby-warning-rgb),0.1)",
    color: "rgb(var(--hudby-warning-rgb))",
  };
}

function providerDescription(providerId) {
  switch (providerId) {
    case "supabase": return "Postgres · Auth · Storage · Edge Functions";
    case "neon": return "Serverless Postgres database";
    case "airtable": return "App-specific base, tables and records";
    case "stripe": return "Checkout · subscriptions · payments";
    case "paypal": return "Orders · checkout · payments";
    case "make": return "App-specific workflow automation";
    case "zapier": return "App-specific Zaps and workflows";
    default: return "Connected service";
  }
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
  const [searchQuery, setSearchQuery] = useState("");
  const panelId = useId();
  const triggerRef = useRef(null);
  const panelRef = useRef(null);
  const selected = useMemo(() => new Set(selectedIds), [selectedIds]);
  const selectedCount = selected.size;

  const connectedByProvider = useMemo(() => {
    const map = new Map();
    for (const connection of connections || []) {
      if (!map.has(connection.provider_id) || selected.has(connection.id)) {
        map.set(connection.provider_id, connection);
      }
    }
    return map;
  }, [connections, selected]);

  const filteredGroups = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return GROUPS.map((group) => ({
      ...group,
      providers: group.ids
        .map((providerId) => CATALOG.find((item) => item.id === providerId))
        .filter((provider) => provider?.mcp_url)
        .filter((provider) => !query ||
          provider.name.toLowerCase().includes(query) ||
          providerDescription(provider.id).toLowerCase().includes(query)),
    })).filter((group) => group.providers.length > 0);
  }, [searchQuery]);

  useEffect(() => {
    if (!open) return;
    panelRef.current?.querySelector("input, button:not([disabled])")?.focus();
    const onKeyDown = (event) => {
      if (event.key === "Escape") {
        setOpen(false);
        setSearchQuery("");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      triggerRef.current?.focus();
    };
  }, [open]);

  const addToProject = async (connection, provider) => {
    if (!connection?.id || savingId) return;
    setSavingId(connection.id);
    setSaveError("");
    try {
      // There is no create-vs-existing choice. The backend inspects the
      // connected account, creates one app-scoped resource, or reuses it.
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
        title="Connect project databases, payments and automation"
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
            <button
              type="button"
              aria-label="Close integrations menu"
              className="fixed inset-0 z-40 cursor-default"
              onClick={() => { setOpen(false); setSearchQuery(""); }}
            />
            <motion.div
              initial={{ opacity: 0, y: -7, scale: 0.985 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -7, scale: 0.985 }}
              transition={{ duration: 0.15, ease: "easeOut" }}
              ref={panelRef}
              id={panelId}
              role="dialog"
              aria-label="Project integrations"
              className="hudby-surface hudby-border absolute right-0 top-full z-50 mt-2 w-[min(94vw,460px)] overflow-hidden rounded-2xl border shadow-2xl"
              style={{ boxShadow: "0 22px 70px rgba(0,0,0,0.42)" }}
            >
              <div className="hudby-border border-b px-4 py-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl" style={{ background: "rgba(var(--hudby-accent-rgb),0.12)", color: "rgb(var(--hudby-accent-rgb))" }}>
                      <Plug size={16} />
                    </div>
                    <div className="min-w-0">
                      <p className="hudby-text-bright text-[13px] font-semibold">Project integrations</p>
                      <p className="hudby-muted mt-0.5 truncate text-[10.5px]">
                        Resources are automatically created for {project?.title || "this app"}.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => { setOpen(false); setSearchQuery(""); }}
                    className="hudby-muted rounded-lg p-1.5 transition-colors hover:hudby-text"
                    aria-label="Close integrations"
                  >
                    <X size={14} />
                  </button>
                </div>

                <div className="hudby-surface-2 hudby-border mt-3 flex items-center gap-2 rounded-xl border px-3">
                  <Search size={13} className="hudby-muted shrink-0" />
                  <input
                    value={searchQuery}
                    onChange={(event) => setSearchQuery(event.target.value)}
                    placeholder="Search project integrations"
                    className="hudby-text-bright min-w-0 flex-1 bg-transparent py-2.5 text-[11px] outline-none placeholder:hudby-muted"
                    aria-label="Search project integrations"
                  />
                  {searchQuery && (
                    <button type="button" onClick={() => setSearchQuery("")} className="hudby-muted rounded p-1 hover:hudby-text" aria-label="Clear search">
                      <X size={12} />
                    </button>
                  )}
                </div>
              </div>

              <div className="hudby-scroll max-h-[min(66vh,560px)] overflow-y-auto p-3">
                {filteredGroups.length === 0 ? (
                  <div className="px-3 py-8 text-center">
                    <Search size={19} className="hudby-muted mx-auto mb-2" />
                    <p className="hudby-text text-[11px] font-medium">No matching integrations</p>
                    <p className="hudby-muted mt-1 text-[10px]">Try a different name or category.</p>
                  </div>
                ) : filteredGroups.map((group) => {
                  const GroupIcon = group.icon;
                  return (
                    <section key={group.title} className="mb-4 last:mb-0">
                      <div className="mb-2 flex items-center justify-between gap-2 px-1">
                        <div className="flex items-center gap-2">
                          <GroupIcon size={13} className="hudby-muted" />
                          <span className="hudby-text text-[11px] font-semibold">{group.title}</span>
                        </div>
                        <span className="hudby-muted text-[9px]">{group.providers.length} services</span>
                      </div>
                      <p className="hudby-muted mb-2 px-1 text-[10px]">{group.note}</p>

                      <div className="space-y-1.5">
                        {group.providers.map((provider) => {
                          const providerId = provider.id;
                          const connection = connectedByProvider.get(providerId);
                          const isSelected = !!connection && selected.has(connection.id);
                          const savedConfig = connection ? integrationConfig?.[connection.id] : null;
                          const isDetailsOpen = !!connection && detailsId === connection.id;
                          const isSaving = !!connection && savingId === connection.id;
                          const status = statusLabel(savedConfig);
                          const tone = statusStyle(savedConfig);

                          return (
                            <div key={providerId}>
                              <div className="hudby-surface-2 hudby-border flex items-center gap-3 rounded-xl border px-3 py-2.5 transition-colors hover:border-[rgba(var(--hudby-accent-rgb),0.28)]">
                                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg" style={{ background: "rgba(255,255,255,0.035)" }}>
                                  <Favicon domain={provider.domain} url={connection?.favicon_url} size={23} />
                                </div>
                                <div className="min-w-0 flex-1">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="hudby-text-bright text-[11.5px] font-semibold">{provider.name}</span>
                                    {isSelected && (
                                      <span className="rounded px-1.5 py-0.5 text-[8.5px] font-semibold uppercase tracking-wide" style={tone}>
                                        {isSaving ? "Setting up" : status}
                                      </span>
                                    )}
                                  </div>
                                  <p className="hudby-muted mt-0.5 truncate text-[9.5px]">{providerDescription(providerId)}</p>
                                </div>

                                {connection ? (
                                  isSelected ? (
                                    <div className="flex shrink-0 items-center gap-0.5">
                                      <button
                                        type="button"
                                        onClick={() => { setDetailsId(isDetailsOpen ? null : connection.id); setSaveError(""); }}
                                        disabled={disabled || isSaving}
                                        className="rounded-lg p-2 hudby-muted transition-colors hover:hudby-text"
                                        title="View integration status"
                                        aria-label={"View " + provider.name + " integration status"}
                                      >
                                        {isSaving ? <Loader2 size={13} className="animate-spin" /> : savedConfig?.resource_status === "failed" ? <AlertCircle size={13} /> : <ExternalLink size={13} />}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => onRemove?.(connection)}
                                        disabled={disabled || isSaving}
                                        className="rounded-lg p-2 hudby-muted transition-colors hover:text-red-400"
                                        title="Remove from this project"
                                        aria-label={"Remove " + provider.name + " from this project"}
                                      >
                                        <Trash2 size={13} />
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => addToProject(connection, provider)}
                                      disabled={disabled || !!savingId}
                                      className="flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 text-[10px] font-semibold transition-colors disabled:opacity-50"
                                      style={{ background: "rgba(var(--hudby-accent-rgb),0.12)", color: "rgb(var(--hudby-accent-rgb))" }}
                                    >
                                      {savingId === connection.id ? <Loader2 size={11} className="animate-spin" /> : <Plus size={11} />}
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
                                    className="hudby-surface hudby-border mt-1.5 overflow-hidden rounded-xl border p-3"
                                  >
                                    <div className="flex items-start justify-between gap-3">
                                      <div className="min-w-0">
                                        <p className="hudby-text text-[10.5px] font-semibold">{savedConfig?.resource_name || provider.name + " connection"}</p>
                                        <p className="hudby-muted mt-1 text-[10px] leading-relaxed">
                                          {savedConfig?.resource_message || "This integration is attached to the current app. Hudby will reuse its saved resource."}
                                        </p>
                                        {savedConfig?.resource_url && (
                                          <a href={savedConfig.resource_url} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1 text-[10px]" style={{ color: "rgb(var(--hudby-accent-rgb))" }}>
                                            Open resource <ExternalLink size={10} />
                                          </a>
                                        )}
                                      </div>
                                      <button type="button" onClick={() => setDetailsId(null)} className="hudby-muted rounded-md px-1.5 py-1 text-[9px] hover:hudby-text">Close</button>
                                    </div>
                                    {saveError && (
                                      <p className="mt-2 rounded-lg px-2.5 py-2 text-[10px]" style={{ background: "rgba(var(--hudby-danger-rgb),0.08)", color: "rgb(var(--hudby-danger-rgb))" }}>
                                        {saveError}
                                      </p>
                                    )}
                                    {savedConfig?.resource_status !== "ready" && savedConfig?.resource_status !== "unsupported" && (
                                      <button
                                        type="button"
                                        onClick={() => addToProject(connection, provider)}
                                        disabled={disabled || isSaving || !!savingId}
                                        className="hudby-glass-btn mt-2 flex items-center gap-1.5 px-2.5 py-1.5 text-[10px] disabled:opacity-50"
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

              <div className="hudby-border border-t px-4 py-3">
                <div className="flex items-start gap-2.5">
                  <ShieldCheck size={14} className="mt-0.5 shrink-0" style={{ color: "rgb(var(--hudby-success-rgb))" }} />
                  <p className="hudby-muted text-[9.5px] leading-relaxed">
                    Add creates or reuses one app-specific resource automatically. No workspace picker. Credentials remain server-side. GitHub, Netlify and Cloudflare stay in the builder’s infrastructure controls, not this menu.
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
