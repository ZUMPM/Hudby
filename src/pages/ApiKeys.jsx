import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  KeyRound, Plus, Copy, Check, Trash2, AlertTriangle, X, Eye, EyeOff, Loader2,
} from "lucide-react";
import { base44 } from "@/api/base44Client";

// Generates a random HUDby API key. The full key is shown ONCE on creation;
// we store only a prefix + a simple hash (not cryptographically secure, but
// the real hashing would happen in a backend function when Builder+ unlocks).
const KEY_PREFIX = "hudby_live_";

function generateApiKey() {
  const chars = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  let key = KEY_PREFIX;
  for (let i = 0; i < 48; i++) key += chars[Math.floor(Math.random() * chars.length)];
  return key;
}

function simpleHash(key) {
  let h = 0;
  for (let i = 0; i < key.length; i++) { h = ((h << 5) - h) + key.charCodeAt(i); h |= 0; }
  return `hash_${Math.abs(h).toString(16)}`;
}

export default function ApiKeys() {
  const [keys, setKeys] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [newKeyName, setNewKeyName] = useState("");
  const [creating, setCreating] = useState(false);
  const [createdKey, setCreatedKey] = useState(null);
  const [revealed, setRevealed] = useState(false);
  const [copied, setCopied] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [revoking, setRevoking] = useState(null);

  const load = async () => {
    setLoading(true);
    try {
      const page = await base44.entities.ApiKey.filter({}, { sort: "-created_date", limit: 50 });
      setKeys(page.items || []);
    } catch { setKeys([]); }
    finally { setLoading(false); }
  };

  useEffect(() => { load(); }, []);

  const createKey = async () => {
    if (!newKeyName.trim()) return;
    setCreating(true);
    try {
      const fullKey = generateApiKey();
      const keyRecord = await base44.entities.ApiKey.create({
        name: newKeyName.trim(),
        key_prefix: fullKey.slice(0, 18) + "...",
        key_hash: simpleHash(fullKey),
        scopes: ["api"],
        status: "active",
      });
      setCreatedKey(fullKey);
      setRevealed(true);
      setShowCreate(false);
      setNewKeyName("");
      load();
    } catch (e) {
      // could not persist
    } finally { setCreating(false); }
  };

  const revokeKey = async (key) => {
    setRevoking(key.id);
    try {
      await base44.entities.ApiKey.update(key.id, { status: "revoked" });
      load();
    } finally { setRevoking(null); setDeleteTarget(null); }
  };

  const deleteKey = async (key) => {
    try { await base44.entities.ApiKey.delete(key.id); } finally { setDeleteTarget(null); load(); }
  };

  const copy = (text) => { navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 2000); };

  return (
    <div className="hudby-scroll h-full overflow-y-auto">
      <div className="mx-auto max-w-4xl px-6 py-8 lg:px-8">
        <div className="mb-6 flex items-center justify-between">
          <div>
            <h1 className="hudby-text-bright text-2xl font-semibold tracking-tight">API Keys</h1>
            <p className="hudby-muted mt-1 text-[13.5px]">Manage credentials for accessing the HUDby API</p>
          </div>
          <motion.button
            whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}
            onClick={() => setShowCreate(true)}
            className="flex items-center gap-2 rounded-lg px-3.5 py-2 text-[13px] font-medium text-white transition-shadow"
            style={{ background: "linear-gradient(135deg, rgb(var(--hudby-accent-rgb)), rgb(var(--hudby-accent-deep-rgb)))", boxShadow: "0 4px 14px -4px rgba(124,58,237,0.5)" }}
          >
            <Plus size={15} /> Create Key
          </motion.button>
        </div>

        {/* Keys list */}
        {loading ? (
          <div className="space-y-2">{[0,1,2].map((i) => <div key={i} className="h-16 animate-pulse rounded-xl bg-[rgba(var(--hudby-accent-rgb),0.04)]" />)}</div>
        ) : keys.length ? (
          <div className="hudby-surface hudby-border overflow-hidden rounded-xl border">
            <div className="hudby-border grid grid-cols-12 gap-2 border-b px-4 py-2.5 text-[10.5px] font-semibold uppercase tracking-wider hudby-muted">
              <div className="col-span-4">Name</div>
              <div className="col-span-4 hidden sm:block">Key</div>
              <div className="col-span-2 hidden sm:block">Created</div>
              <div className="col-span-2 sm:col-span-2 text-right">Status</div>
            </div>
            {keys.map((k) => (
              <motion.div
                key={k.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                className="hudby-border grid grid-cols-12 items-center gap-2 border-b px-4 py-3 last:border-0 hover:bg-[rgba(var(--hudby-accent-rgb),0.02)]"
              >
                <div className="col-span-8 sm:col-span-4">
                  <div className="hudby-text-bright text-[13.5px] font-medium">{k.name}</div>
                  <div className="hudby-muted hudby-mono text-[11px] sm:hidden">{k.key_prefix}</div>
                </div>
                <div className="hudby-muted hudby-mono col-span-4 hidden text-[12px] sm:block">{k.key_prefix}</div>
                <div className="hudby-muted col-span-2 hidden text-[12px] sm:block">{new Date(k.created_date).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}</div>
                <div className="col-span-4 flex items-center justify-end gap-2 sm:col-span-2">
                  <StatusBadge status={k.status} />
                  {k.status === "active" && (
                    <button
                      onClick={() => setDeleteTarget(k)}
                      disabled={revoking === k.id}
                      className="hudby-muted hover:text-[rgb(var(--hudby-danger-rgb))] flex h-7 w-7 items-center justify-center rounded-md hover:bg-[rgba(var(--hudby-danger-rgb),0.1)]"
                      title="Revoke"
                    >
                      {revoking === k.id ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />}
                    </button>
                  )}
                </div>
              </motion.div>
            ))}
          </div>
        ) : (
          <div className="hudby-surface hudby-border flex flex-col items-center justify-center rounded-xl border py-16 text-center">
            <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl" style={{ background: "rgba(var(--hudby-accent-rgb),0.08)" }}>
              <KeyRound size={26} style={{ color: "rgb(var(--hudby-accent-rgb))" }} />
            </div>
            <h3 className="hudby-text-bright text-[15px] font-semibold">No API keys yet</h3>
            <p className="hudby-muted mt-1 max-w-sm text-[13px]">
              Create your first API key to start integrating HUDby into your applications.
            </p>
            <motion.button
              whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}
              onClick={() => setShowCreate(true)}
              className="mt-5 flex items-center gap-2 rounded-lg px-4 py-2 text-[13px] font-medium text-white"
              style={{ background: "linear-gradient(135deg, rgb(var(--hudby-accent-rgb)), rgb(var(--hudby-accent-deep-rgb)))" }}
            >
              <Plus size={15} /> Create your first API key
            </motion.button>
          </div>
        )}

        {/* Create dialog */}
        <AnimatePresence>
          {showCreate && (
            <Dialog onClose={() => { setShowCreate(false); setNewKeyName(""); }}>
              <h3 className="hudby-text-bright text-[16px] font-semibold">Create new API key</h3>
              <p className="hudby-muted mt-1 text-[13px]">Give your key a name to identify where it's used.</p>
              <div className="mt-5">
                <label className="hudby-muted mb-1.5 block text-[12px] font-medium">Key name</label>
                <input
                  autoFocus value={newKeyName} onChange={(e) => setNewKeyName(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && createKey()}
                  placeholder="e.g. Production server"
                  className="hudby-text hudby-border hudby-surface-2 w-full rounded-lg border px-3 py-2.5 text-[14px] placeholder:text-[rgba(var(--hudby-muted-rgb),0.5)] focus:outline-none focus:border-[rgba(var(--hudby-accent-rgb),0.4)]"
                />
              </div>
              <div className="mt-6 flex justify-end gap-2">
                <button onClick={() => { setShowCreate(false); setNewKeyName(""); }} className="hudby-muted hover:hudby-text rounded-lg px-3.5 py-2 text-[13px] font-medium transition-colors">Cancel</button>
                <motion.button
                  whileTap={{ scale: 0.97 }} onClick={createKey} disabled={!newKeyName.trim() || creating}
                  className="flex items-center gap-2 rounded-lg px-4 py-2 text-[13px] font-medium text-white disabled:opacity-50"
                  style={{ background: "linear-gradient(135deg, rgb(var(--hudby-accent-rgb)), rgb(var(--hudby-accent-deep-rgb)))" }}
                >
                  {creating ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />} Create key
                </motion.button>
              </div>
            </Dialog>
          )}
        </AnimatePresence>

        {/* Created key reveal — shown ONCE */}
        <AnimatePresence>
          {createdKey && (
            <Dialog onClose={() => { setCreatedKey(null); setRevealed(false); }}>
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg" style={{ background: "rgba(var(--hudby-success-rgb),0.1)" }}>
                  <Check size={17} style={{ color: "rgb(var(--hudby-success-rgb))" }} />
                </div>
                <h3 className="hudby-text-bright text-[16px] font-semibold">API key created</h3>
              </div>
              <div className="mt-3 flex items-start gap-2 rounded-lg border p-3" style={{ borderColor: "rgba(var(--hudby-warning-rgb),0.3)", background: "rgba(var(--hudby-warning-rgb),0.06)" }}>
                <AlertTriangle size={15} className="mt-0.5 shrink-0" style={{ color: "rgb(var(--hudby-warning-rgb))" }} />
                <p className="hudby-text text-[12.5px] leading-relaxed">
                  Copy your key now. For security, it won't be shown again.
                </p>
              </div>
              <div className="mt-4">
                <div className="hudby-surface-2 hudby-border flex items-center gap-2 rounded-lg border p-3">
                  <code className="hudby-mono hudby-text flex-1 truncate text-[12.5px]">
                    {revealed ? createdKey : KEY_PREFIX + "•".repeat(32)}
                  </code>
                  <button onClick={() => setRevealed((r) => !r)} className="hudby-muted hover:hudby-text flex h-7 w-7 items-center justify-center rounded-md hover:bg-[rgba(var(--hudby-accent-rgb),0.08)]">
                    {revealed ? <EyeOff size={14} /> : <Eye size={14} />}
                  </button>
                  <button onClick={() => copy(createdKey)} className="flex h-7 w-7 items-center justify-center rounded-md hover:bg-[rgba(var(--hudby-accent-rgb),0.08)]">
                    {copied ? <Check size={14} style={{ color: "rgb(var(--hudby-success-rgb))" }} /> : <Copy size={14} className="hudby-muted" />}
                  </button>
                </div>
              </div>
              <div className="mt-6 flex justify-end">
                <button onClick={() => { setCreatedKey(null); setRevealed(false); }} className="rounded-lg px-4 py-2 text-[13px] font-medium text-white" style={{ background: "linear-gradient(135deg, rgb(var(--hudby-accent-rgb)), rgb(var(--hudby-accent-deep-rgb)))" }}>
                  Done
                </button>
              </div>
            </Dialog>
          )}
        </AnimatePresence>

        {/* Revoke confirm */}
        <AnimatePresence>
          {deleteTarget && (
            <Dialog onClose={() => setDeleteTarget(null)}>
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg" style={{ background: "rgba(var(--hudby-danger-rgb),0.1)" }}>
                  <AlertTriangle size={17} style={{ color: "rgb(var(--hudby-danger-rgb))" }} />
                </div>
                <h3 className="hudby-text-bright text-[16px] font-semibold">Revoke API key</h3>
              </div>
              <p className="hudby-muted mt-3 text-[13px]">
                Revoking <span className="hudby-text font-medium">{deleteTarget.name}</span> will immediately disable it. Any applications using this key will stop working. This cannot be undone.
              </p>
              <div className="mt-6 flex justify-end gap-2">
                <button onClick={() => setDeleteTarget(null)} className="hudby-muted hover:hudby-text rounded-lg px-3.5 py-2 text-[13px] font-medium">Cancel</button>
                <button onClick={() => revokeKey(deleteTarget)} disabled={revoking === deleteTarget.id}
                  className="flex items-center gap-2 rounded-lg bg-[rgb(var(--hudby-danger-rgb))] px-4 py-2 text-[13px] font-medium text-white disabled:opacity-50">
                  {revoking === deleteTarget.id ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />} Revoke key
                </button>
              </div>
            </Dialog>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

function StatusBadge({ status }) {
  const map = {
    active: { label: "Active", color: "rgb(var(--hudby-success-rgb))", bg: "rgba(var(--hudby-success-rgb),0.1)" },
    revoked: { label: "Revoked", color: "rgb(var(--hudby-muted-rgb))", bg: "rgba(var(--hudby-muted-rgb),0.1)" },
    expired: { label: "Expired", color: "rgb(var(--hudby-warning-rgb))", bg: "rgba(var(--hudby-warning-rgb),0.1)" },
  };
  const s = map[status] || map.active;
  return (
    <span className="rounded-full px-2 py-0.5 text-[11px] font-medium" style={{ color: s.color, background: s.bg }}>{s.label}</span>
  );
}

function Dialog({ children, onClose }) {
  return (
    <motion.div
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <motion.div
        initial={{ scale: 0.96, opacity: 0, y: 10 }} animate={{ scale: 1, opacity: 1, y: 0 }} exit={{ scale: 0.96, opacity: 0, y: 10 }}
        transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
        className="hudby-surface hudby-border w-full max-w-md rounded-2xl border p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </motion.div>
    </motion.div>
  );
}