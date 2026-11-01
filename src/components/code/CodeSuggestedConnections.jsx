import { useEffect, useId, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, Plug, Check, Plus, ShieldCheck, Database, Server, CreditCard, Workflow } from "lucide-react";
import { CATALOG } from "@/lib/connectorCatalog";
import CodeConnectButton from "./CodeConnectButton";
import Favicon from "@/components/connectors/Favicon";

const GROUPS = [
  { title: "Database & authentication", icon: Database, ids: ["supabase", "neon", "airtable"], note: "Store app data, users, records and schemas." },
  { title: "Backend & storage", icon: Server, ids: ["cloudflare", "netlify"], note: "Functions, APIs, files, environment secrets and server-side logic." },
  { title: "Payments", icon: CreditCard, ids: ["stripe", "paypal"], note: "Checkout, orders, subscriptions and webhooks." },
  { title: "Automation", icon: Workflow, ids: ["make", "zapier"], note: "Connect external apps and trigger workflows." },
];

export default function CodeSuggestedConnections({ project, connections = [], selectedIds = [], onToggle, onConnected, disabled = false }) {
  const [open, setOpen] = useState(false);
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
              className="hudby-surface hudby-border absolute right-0 top-full z-50 mt-2 w-[min(92vw,390px)] overflow-hidden rounded-xl border shadow-2xl"
            >
              <div className="hudby-border border-b px-3.5 py-3">
                <div className="flex items-center gap-2">
                  <div className="flex h-7 w-7 items-center justify-center rounded-lg" style={{ background: "rgba(var(--hudby-accent-rgb),0.1)", color: "rgb(var(--hudby-accent-rgb))" }}>
                    <Plug size={14} />
                  </div>
                  <div className="min-w-0">
                    <p className="hudby-text-bright text-[12.5px] font-semibold">Connect your app's services</p>
                    <p className="hudby-muted text-[10.5px]">For {project?.title || "this project"} · add more at any time.</p>
                    <p className="hudby-muted mt-1 text-[10px] leading-relaxed">The builder can use these services on your next message to create or reuse resources and connect your app.</p>
                  </div>
                </div>
              </div>

              <div className="hudby-scroll max-h-[min(68vh,540px)] overflow-y-auto p-2.5">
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
                          return (
                            <div key={providerId} className="hudby-surface-2 hudby-border flex items-center gap-2.5 rounded-lg border px-2.5 py-2">
                              <Favicon domain={provider.domain} url={undefined} size={25} style={{ flexShrink: 0 }} />
                              <div className="min-w-0 flex-1">
                                <div className="hudby-text-bright text-[11.5px] font-semibold">{provider.name}</div>
                                <div className="hudby-muted truncate text-[10px]">
                                  {providerId === "supabase" ? "Auth · Postgres · Functions · Storage" :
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
                                <button
                                  type="button"
                                  onClick={() => onToggle?.(connection)}
                                  disabled={disabled}
                                  className="flex shrink-0 items-center gap-1 rounded-md px-2 py-1.5 text-[10.5px] font-semibold transition-colors"
                                  style={isSelected
                                    ? { background: "rgba(var(--hudby-success-rgb),0.1)", color: "rgb(var(--hudby-success-rgb))" }
                                    : { background: "rgba(var(--hudby-accent-rgb),0.1)", color: "rgb(var(--hudby-accent-rgb))" }}
                                >
                                  {isSelected ? <><Check size={11} /> Enabled</> : <><Plus size={11} /> Add</>}
                                </button>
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
                    Enabling a connection lets Hudby read and create/update resources for this project. Destructive actions remain blocked unless separately permitted. Provider permissions still apply; remove access here at any time.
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
