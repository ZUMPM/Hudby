import { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  KeyRound, Plus, Copy, Check, Trash2, AlertTriangle, Eye, EyeOff, Loader2,
  Activity, Zap, Code, ArrowUpRight, X, ChevronLeft, ChevronRight, Gauge,
} from "lucide-react";
import { base44 } from "@/api/base44Client";
import BotPicker from "@/components/apikeys/BotPicker";
import LanguagePicker from "@/components/apikeys/LanguagePicker";
import ApiKeyCard from "@/components/apikeys/ApiKeyCard";
import { useT } from "@/lib/i18n";

const KEY_PREFIX = "hudby_live_";
const APP_URL = "https://echo-ai-copy-4a59f7b3.base44.app";
const API_ENDPOINT = `${APP_URL}/functions/apiChat`;
const PAGE_SIZE = 8;
const QUICK_LIMITS = [0, 1, 5, 10, 25, 50, 100];

const MODELS = [
  { id: "deepseek-flash", name: "Flash", desc: "Fast & affordable" },
  { id: "deepseek-v4-pro", name: "Pro", desc: "Smarter reasoning" },
];

function generateApiKey() {
  const chars = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  const bytes = new Uint8Array(48);
  crypto.getRandomValues(bytes);
  let key = KEY_PREFIX;
  for (let i = 0; i < 48; i++) key += chars[bytes[i] % chars.length];
  return key;
}

async function sha256Hash(key) {
  const data = new TextEncoder().encode(key);
  const hashBuf = await crypto.subtle.digest("SHA-256", data);
  const hex = Array.from(new Uint8Array(hashBuf)).map((b) => b.toString(16).padStart(2, "0")).join("");
  return `sha256_${hex}`;
}

export default function ApiKeys() {
  const t = useT();
  const [keys, setKeys] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(0);
  const [cursors, setCursors] = useState([null]);
  const [hasMore, setHasMore] = useState(false);
  const [pageLoading, setPageLoading] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [newKeyName, setNewKeyName] = useState("");
  const [newModel, setNewModel] = useState("deepseek-flash");
  const [newBot, setNewBot] = useState(null);
  const [newLanguage, setNewLanguage] = useState("");
  const [newDailyLimit, setNewDailyLimit] = useState(0);
  const [creating, setCreating] = useState(false);
  const [createdKey, setCreatedKey] = useState(null);
  const [revealed, setRevealed] = useState(false);
  const [copied, setCopied] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [apiRequestCount, setApiRequestCount] = useState(0);
  const [copiedEndpoint, setCopiedEndpoint] = useState(false);
  const [totalKeys, setTotalKeys] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [keysPage, reqCount, totalCount] = await Promise.all([
        base44.entities.ApiKey.filter({}, { sort: "-created_date", limit: PAGE_SIZE }),
        base44.entities.ApiRequest.count({ source: "api" }).catch(() => 0),
        base44.entities.ApiKey.count({}).catch(() => 0),
      ]);
      setKeys(keysPage.items || []);
      setApiRequestCount(typeof reqCount === "number" ? reqCount : 0);
      setTotalKeys(typeof totalCount === "number" ? totalCount : 0);
      setPage(0);
      setCursors([null, keysPage.next_cursor || null]);
      setHasMore(!!keysPage.has_more);
    } catch { setKeys([]); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  const goToPage = async (pageIndex) => {
    if (pageLoading || pageIndex < 0) return;
    if (pageIndex > 0 && !cursors[pageIndex]) return;
    setPageLoading(true);
    try {
      const cursor = cursors[pageIndex];
      const keysPage = await base44.entities.ApiKey.filter(
        {}, { sort: "-created_date", limit: PAGE_SIZE, cursor }
      );
      setKeys(keysPage.items || []);
      setPage(pageIndex);
      setHasMore(!!keysPage.has_more);
      if (keysPage.next_cursor) {
        setCursors((prev) => {
          const next = [...prev];
          while (next.length <= pageIndex + 1) next.push(null);
          next[pageIndex + 1] = keysPage.next_cursor;
          return next;
        });
      }
    } catch {}
    setPageLoading(false);
  };

  const createKey = async () => {
    if (!newKeyName.trim()) return;
    setCreating(true);
    try {
      const fullKey = generateApiKey();
      const hash = await sha256Hash(fullKey);
      await base44.entities.ApiKey.create({
        name: newKeyName.trim(),
        key_prefix: fullKey.slice(0, 18) + "...",
        key_hash: hash,
        model: newModel,
        bot_id: newBot?.id || "",
        bot_name: newBot?.name || "",
        language: newLanguage || "",
        scopes: ["api"],
        status: "active",
        daily_credit_limit: newDailyLimit || 0,
        daily_usage_cents: 0,
      });
      setCreatedKey(fullKey);
      setRevealed(true);
      setShowCreate(false);
      setNewKeyName("");
      setNewModel("deepseek-flash");
      setNewBot(null);
      setNewLanguage("");
      setNewDailyLimit(0);
      load();
    } catch { /* could not persist */ }
    finally { setCreating(false); }
  };

  const deleteKey = async (key) => {
    setDeleting(key.id);
    try {
      await base44.entities.ApiKey.delete(key.id);
      setKeys((prev) => prev.filter((k) => k.id !== key.id));
      setTotalKeys((prev) => Math.max(0, prev - 1));
      // If we removed the last item on this page and there are more pages, go back
      if (keys.length === 1 && page > 0) {
        goToPage(page - 1);
      } else if (keys.length <= 1 && hasMore) {
        load();
      }
    } finally { setDeleting(null); setDeleteTarget(null); }
  };

  const copy = (text) => { navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 2000); };
  const copyEndpoint = () => { navigator.clipboard.writeText(API_ENDPOINT); setCopiedEndpoint(true); setTimeout(() => setCopiedEndpoint(false), 2000); };

  const activeCount = totalKeys; // approximate; exact active count would need a count query

  return (
    <div className="hudby-scroll h-full overflow-y-auto">
      <div className="mx-auto max-w-4xl px-6 py-8 lg:px-8">
        <div className="mb-6 flex items-center justify-between">
          <div>
            <h1 className="hudby-text-bright text-2xl font-semibold tracking-tight">{t("apiKeys.title")}</h1>
            <p className="hudby-muted mt-1 text-[13.5px]">{t("apiKeys.subtitle")}</p>
          </div>
          <button onClick={() => setShowCreate(true)} className="hudby-glass-btn group px-3.5 py-2 text-[13px]">
            <Plus size={15} strokeWidth={2.4} className="transition-transform duration-300 ease-out group-hover:rotate-90" /> {t("apiKeys.createKey")}
          </button>
        </div>

        {/* Stats */}
        <div className="mb-5 grid grid-cols-3 gap-3">
          <StatMini icon={Activity} label={t("apiKeys.apiRequests")} value={apiRequestCount.toLocaleString()} />
          <StatMini icon={KeyRound} label={t("apiKeys.totalKeys")} value={totalKeys} />
          <StatMini icon={Zap} label="Active" value={keys.filter(k => k.status === "active").length} />
        </div>

        {/* Keys list — card grid with pagination */}
        {loading ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">{[0,1,2,3].map((i) => <div key={i} className="h-32 animate-pulse rounded-xl bg-[rgba(var(--hudby-accent-rgb),0.04)]" />)}</div>
        ) : keys.length ? (
          <>
            <div className="hudby-scroll max-h-[520px] overflow-y-auto pr-1">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {keys.map((k) => (
                  <ApiKeyCard key={k.id} k={k} onDelete={setDeleteTarget} deleting={deleting} />
                ))}
              </div>
            </div>

            {/* Pagination */}
            {(page > 0 || hasMore) && (
              <div className="mt-4 flex items-center justify-between">
                <button
                  onClick={() => goToPage(page - 1)}
                  disabled={page === 0 || pageLoading}
                  className="hudby-glass-btn-ghost flex items-center gap-1.5 px-3 py-1.5 text-[12px] disabled:opacity-30"
                >
                  <ChevronLeft size={14} /> Previous
                </button>
                <span className="hudby-muted text-[12px]">Page {page + 1}</span>
                <button
                  onClick={() => goToPage(page + 1)}
                  disabled={!hasMore || pageLoading}
                  className="hudby-glass-btn-ghost flex items-center gap-1.5 px-3 py-1.5 text-[12px] disabled:opacity-30"
                >
                  Next <ChevronRight size={14} />
                </button>
              </div>
            )}
          </>
        ) : (
          <div className="hudby-surface hudby-border flex flex-col items-center justify-center rounded-xl border py-16 text-center">
            <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl" style={{ background: "rgba(var(--hudby-accent-rgb),0.08)" }}>
              <KeyRound size={26} style={{ color: "rgb(var(--hudby-accent-rgb))" }} />
            </div>
            <h3 className="hudby-text-bright text-[15px] font-semibold">{t("apiKeys.noKeys")}</h3>
            <p className="hudby-muted mt-1 max-w-sm text-[13px]">{t("apiKeys.noKeysDesc")}</p>
            <button onClick={() => setShowCreate(true)} className="hudby-glass-btn group mt-5 px-4 py-2 text-[13px]">
              <Plus size={15} strokeWidth={2.4} className="transition-transform duration-300 ease-out group-hover:rotate-90" /> {t("apiKeys.createFirst")}
            </button>
          </div>
        )}

        {/* API usage info */}
        {totalKeys > 0 && (
          <div className="hudby-surface hudby-border mt-5 rounded-xl border p-5">
            <div className="flex items-center gap-2">
              <Code size={15} style={{ color: "rgb(var(--hudby-accent-rgb))" }} />
              <h3 className="hudby-text-bright text-[14px] font-semibold">{t("apiKeys.usingApi")}</h3>
            </div>
            <p className="hudby-muted mt-2 text-[12.5px] leading-relaxed">
              The API supports both OpenAI and Claude/Anthropic formats. Use your API key in the <code className="hudby-mono hudby-text">Authorization: Bearer</code> or <code className="hudby-mono hudby-text">x-api-key</code> header.
            </p>
            <div className="hudby-surface-2 hudby-border mt-3 rounded-lg border p-3">
              <div className="hudby-muted mb-1.5 text-[10.5px] font-medium uppercase tracking-wider">Base URL — for chat apps &amp; automation tools (NextChat, LibreChat, n8n, etc.)</div>
              <div className="flex items-center gap-2">
                <code className="hudby-mono hudby-text flex-1 truncate text-[12px]">{APP_URL}/functions</code>
                <button onClick={() => copy(`${APP_URL}/functions`)} className="flex h-7 w-7 items-center justify-center rounded-md hover:bg-[rgba(var(--hudby-accent-rgb),0.08)]">
                  {copied ? <Check size={13} style={{ color: "rgb(var(--hudby-success-rgb))" }} /> : <Copy size={13} className="hudby-muted" />}
                </button>
              </div>
              <p className="hudby-muted mt-1.5 text-[11px] leading-relaxed">
                These platforms append <code className="hudby-mono hudby-text">/v1/chat/completions</code> automatically. Just paste this as the API Base URL and enter your key.
              </p>
              <p className="hudby-muted mt-1.5 text-[11px] leading-relaxed">
                For Claude/Anthropic-format tools, the same base URL works — the API auto-detects <code className="hudby-mono hudby-text">/v1/messages</code> and <code className="hudby-mono hudby-text">/messages</code>.
              </p>
            </div>
            <div className="hudby-surface-2 hudby-border mt-2 rounded-lg border p-3">
              <div className="hudby-muted mb-1.5 text-[10.5px] font-medium uppercase tracking-wider">Full endpoint — for custom code, curl, Zapier</div>
              <div className="flex items-center gap-2">
                <code className="hudby-mono hudby-text flex-1 truncate text-[12px]">{API_ENDPOINT}</code>
                <button onClick={copyEndpoint} className="flex h-7 w-7 items-center justify-center rounded-md hover:bg-[rgba(var(--hudby-accent-rgb),0.08)]">
                  {copiedEndpoint ? <Check size={13} style={{ color: "rgb(var(--hudby-success-rgb))" }} /> : <Copy size={13} className="hudby-muted" />}
                </button>
              </div>
            </div>
            <pre className="hudby-surface-2 hudby-border hudby-mono hudby-scroll mt-2 overflow-x-auto rounded-lg border p-3 text-[11.5px] leading-relaxed hudby-text">
{`curl ${API_ENDPOINT} \\
  -H "Authorization: Bearer hudby_live_..." \\
  -H "Content-Type: application/json" \\
  -d '{"messages":[{"role":"user","content":"Hello!"}]}'`}
            </pre>
          </div>
        )}

        {/* Create dialog */}
        <AnimatePresence>
          {showCreate && (
            <Dialog onClose={() => { setShowCreate(false); setNewKeyName(""); setNewBot(null); setNewModel("deepseek-flash"); setNewLanguage(""); setNewDailyLimit(0); }}
              title={t("apiKeys.createNew")} subtitle={t("apiKeys.createNewDesc")}
              icon={{ element: <Plus size={16} style={{ color: "rgb(var(--hudby-accent-rgb))" }} /> }}
            >
              {/* Key name */}
              <div className="mt-5">
                <label className="hudby-muted mb-1.5 block text-[12px] font-medium">{t("apiKeys.keyName")}</label>
                <input
                  autoFocus value={newKeyName} onChange={(e) => setNewKeyName(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && createKey()}
                  placeholder={t("apiKeys.keyNamePlaceholder")}
                  className="hudby-text hudby-border hudby-surface-2 w-full rounded-lg border px-3 py-2.5 text-[14px] placeholder:text-[rgba(var(--hudby-muted-rgb),0.5)] focus:outline-none focus:border-[rgba(var(--hudby-accent-rgb),0.4)]"
                />
              </div>

              {/* Model selector */}
              <div className="mt-4">
                <label className="hudby-muted mb-1.5 block text-[12px] font-medium">{t("apiKeys.model")} <span className="text-[rgb(var(--hudby-danger-rgb))]">*</span></label>
                <div className="grid grid-cols-2 gap-2">
                  {MODELS.map((m) => (
                    <button
                      key={m.id}
                      onClick={() => setNewModel(m.id)}
                      className={`rounded-lg border px-3 py-2.5 text-left transition-colors ${
                        newModel === m.id ? "text-white" : "hudby-muted hudby-border hover:hudby-text"
                      }`}
                      style={newModel === m.id ? {
                        background: "linear-gradient(135deg, rgb(var(--hudby-accent-rgb)), rgb(var(--hudby-accent-deep-rgb)))",
                        borderColor: "transparent",
                      } : undefined}
                    >
                      <div className="text-[13.5px] font-semibold">{m.name}</div>
                      <div className={`text-[11px] ${newModel === m.id ? "text-white/80" : "hudby-muted"}`}>{m.desc}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Daily credit limit */}
              <div className="mt-4">
                <label className="hudby-muted mb-1.5 flex items-center gap-1.5 text-[12px] font-medium">
                  <Gauge size={12} /> Daily credit limit
                </label>
                <div className="hudby-surface-2 hudby-border flex items-center rounded-lg border px-3">
                  <span className="hudby-muted text-[15px] font-medium">$</span>
                  <input
                    type="number" min="0" step="1"
                    value={newDailyLimit}
                    onChange={(e) => setNewDailyLimit(Math.max(0, parseFloat(e.target.value) || 0))}
                    className="hudby-text hudby-surface-2 w-full bg-transparent px-1.5 py-2.5 text-[15px] font-medium focus:outline-none"
                    placeholder="0"
                  />
                  <span className="hudby-muted shrink-0 text-[12px]">credits/day</span>
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  {QUICK_LIMITS.map((l) => (
                    <button
                      key={l}
                      onClick={() => setNewDailyLimit(l)}
                      className={`px-2.5 py-1 text-[11.5px] ${newDailyLimit === l ? "hudby-glass-btn" : "hudby-glass-btn-ghost"}`}
                    >
                      {l === 0 ? "Unlimited" : `$${l}`}
                    </button>
                  ))}
                </div>
                <p className="hudby-muted mt-1.5 text-[11.5px] leading-relaxed">
                  1 credit = $1. When the key's daily usage reaches this limit it automatically pauses until the next day (UTC midnight).
                </p>
              </div>

              {/* Bot picker */}
              <div className="mt-4">
                <label className="hudby-muted mb-1.5 block text-[12px] font-medium">{t("apiKeys.botOptional")}</label>
                <BotPicker value={newBot?.id || null} onChange={(b) => setNewBot(b)} />
                <p className="hudby-muted mt-1.5 text-[11.5px]">{t("apiKeys.botHint")}</p>
              </div>

              {/* Language picker */}
              <div className="mt-4">
                <label className="hudby-muted mb-1.5 block text-[12px] font-medium">{t("apiKeys.languageOptional")}</label>
                <LanguagePicker value={newLanguage} onChange={setNewLanguage} />
                <p className="hudby-muted mt-1.5 text-[11.5px]">{t("apiKeys.languageHint")}</p>
              </div>

              <div className="mt-6 flex justify-end gap-2">
                <button onClick={() => { setShowCreate(false); setNewKeyName(""); setNewBot(null); setNewModel("deepseek-flash"); setNewLanguage(""); setNewDailyLimit(0); }} className="hudby-muted hover:hudby-text rounded-lg px-3.5 py-2 text-[13px] font-medium transition-colors">{t("apiKeys.cancel")}</button>
                <button onClick={createKey} disabled={!newKeyName.trim() || creating} className="hudby-glass-btn group px-4 py-2 text-[13px]">
                  {creating ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />} {t("apiKeys.createKey")}
                </button>
              </div>
            </Dialog>
          )}
        </AnimatePresence>

        {/* Created key reveal */}
        <AnimatePresence>
          {createdKey && (
            <Dialog onClose={() => { setCreatedKey(null); setRevealed(false); }}
              title={t("apiKeys.keyCreated")}
              icon={{ element: <Check size={17} style={{ color: "rgb(var(--hudby-success-rgb))" }} />, style: { background: "rgba(var(--hudby-success-rgb),0.1)" } }}
            >
              <div className="flex items-start gap-2 rounded-lg border p-3" style={{ borderColor: "rgba(var(--hudby-warning-rgb),0.3)", background: "rgba(var(--hudby-warning-rgb),0.06)" }}>
                <AlertTriangle size={15} className="mt-0.5 shrink-0" style={{ color: "rgb(var(--hudby-warning-rgb))" }} />
                <p className="hudby-text text-[12.5px] leading-relaxed">{t("apiKeys.copyWarning")}</p>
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
                <button onClick={() => { setCreatedKey(null); setRevealed(false); }} className="hudby-glass-btn px-4 py-2 text-[13px]">{t("apiKeys.done")}</button>
              </div>
            </Dialog>
          )}
        </AnimatePresence>

        {/* Delete confirm */}
        <AnimatePresence>
          {deleteTarget && (
            <Dialog onClose={() => setDeleteTarget(null)}
              title="Delete API key"
              icon={{ element: <AlertTriangle size={17} style={{ color: "rgb(var(--hudby-danger-rgb))" }} />, style: { background: "rgba(var(--hudby-danger-rgb),0.1)" } }}
            >
              <p className="hudby-muted text-[13px]">
                Permanently delete <span className="hudby-text font-medium">{deleteTarget.name}</span>? Any app using this key will immediately stop working. This cannot be undone.
              </p>
              <div className="mt-6 flex justify-end gap-2">
                <button onClick={() => setDeleteTarget(null)} className="hudby-muted hover:hudby-text rounded-lg px-3.5 py-2 text-[13px] font-medium">{t("apiKeys.cancel")}</button>
                <button onClick={() => deleteKey(deleteTarget)} disabled={deleting === deleteTarget.id}
                  className="flex items-center gap-2 rounded-lg bg-[rgb(var(--hudby-danger-rgb))] px-4 py-2 text-[13px] font-medium text-white disabled:opacity-50">
                  {deleting === deleteTarget.id ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />} Delete key
                </button>
              </div>
            </Dialog>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

function StatMini({ icon: Icon, label, value }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
      className="hudby-surface hudby-border rounded-xl border p-3.5"
    >
      <div className="hudby-muted flex items-center gap-1.5 text-[10.5px] font-medium uppercase tracking-wider">
        <Icon size={12} /> {label}
      </div>
      <div className="mt-1 text-[20px] font-semibold tracking-tight hudby-text-bright">{value}</div>
    </motion.div>
  );
}

function Dialog({ children, onClose, title, subtitle, icon }) {
  return (
    <motion.div
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <motion.div
        initial={{ scale: 0.96, opacity: 0, y: 10 }} animate={{ scale: 1, opacity: 1, y: 0 }} exit={{ scale: 0.96, opacity: 0, y: 10 }}
        transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
        className="hudby-surface hudby-border w-full max-w-md overflow-hidden rounded-2xl border shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {title && (
          <div className="hudby-border relative flex items-center gap-3 border-b px-5 py-4" style={{ borderColor: "rgba(var(--hudby-border-rgb),0.6)" }}>
            {icon && (
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl" style={icon.style || { background: "linear-gradient(135deg, rgba(var(--hudby-accent-rgb),0.2), rgba(var(--hudby-accent-deep-rgb),0.1))" }}>
                {icon.element}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <h3 className="hudby-text-bright text-[15px] font-semibold leading-tight">{title}</h3>
              {subtitle && <p className="hudby-muted mt-0.5 text-[11.5px]">{subtitle}</p>}
            </div>
            <button onClick={onClose} className="hudby-muted hover:hudby-text flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors hover:bg-[rgba(var(--hudby-accent-rgb),0.08)]">
              <X size={16} />
            </button>
          </div>
        )}
        <div className="hudby-scroll max-h-[70vh] overflow-y-auto px-5 py-5">
          {children}
        </div>
      </motion.div>
    </motion.div>
  );
}