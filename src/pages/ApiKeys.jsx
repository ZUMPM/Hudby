import { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  KeyRound, Plus, Copy, Check, Trash2, AlertTriangle, Eye, EyeOff, Loader2,
  Activity, ChevronLeft, ChevronRight, X,
} from "lucide-react";
import { base44 } from "@/api/base44Client";
import ApiKeyCard from "@/components/apikeys/ApiKeyCard";
import ApiInstructions from "@/components/apikeys/ApiInstructions";
import CreateKeyDialog from "@/components/apikeys/CreateKeyDialog";
import { useT } from "@/lib/i18n";

const KEY_PREFIX = "hudby_live_";
const PAGE_SIZE = 8;

export default function ApiKeys() {
  const t = useT();
  const [keys, setKeys] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(0);
  const [cursors, setCursors] = useState([null]);
  const [hasMore, setHasMore] = useState(false);
  const [pageLoading, setPageLoading] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [createdKey, setCreatedKey] = useState(null);
  const [revealed, setRevealed] = useState(false);
  const [copied, setCopied] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [apiRequestCount, setApiRequestCount] = useState(0);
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

  const handleCreated = (fullKey) => {
    setCreatedKey(fullKey);
    setRevealed(true);
    setShowCreate(false);
    load();
  };

  const deleteKey = async (key) => {
    setDeleting(key.id);
    try {
      await base44.entities.ApiKey.delete(key.id);
      setKeys((prev) => prev.filter((k) => k.id !== key.id));
      setTotalKeys((prev) => Math.max(0, prev - 1));
      if (keys.length === 1 && page > 0) {
        goToPage(page - 1);
      } else if (keys.length <= 1 && hasMore) {
        load();
      }
    } finally { setDeleting(null); setDeleteTarget(null); }
  };

  const copy = (text) => { navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 2000); };

  return (
    <div className="hudby-scroll h-full overflow-y-auto">
      <div className="mx-auto max-w-6xl px-6 py-8 lg:px-8">
        {/* Header */}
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
        <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
          <StatMini icon={Activity} label={t("apiKeys.apiRequests")} value={apiRequestCount.toLocaleString()} />
          <StatMini icon={KeyRound} label={t("apiKeys.totalKeys")} value={totalKeys} />
          <div className="hidden sm:block"><StatMini icon={KeyRound} label="Active" value={keys.filter(k => k.status === "active").length} /></div>
        </div>

        {/* Two-column layout: keys box | instructions */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
          {/* Keys box — left, 3/5 width */}
          <div className="lg:col-span-3">
            <div className="hudby-surface hudby-border flex h-full flex-col overflow-hidden rounded-2xl border">
              {/* Keys header */}
              <div className="hudby-border flex items-center justify-between border-b px-4 py-3.5" style={{ borderColor: "rgba(var(--hudby-border-rgb),0.6)" }}>
                <div className="flex items-center gap-2.5">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg" style={{ background: "rgba(var(--hudby-accent-rgb),0.1)" }}>
                    <KeyRound size={15} style={{ color: "rgb(var(--hudby-accent-rgb))" }} />
                  </div>
                  <div>
                    <h3 className="hudby-text-bright text-[14px] font-semibold">Your API keys</h3>
                    <p className="hudby-muted text-[11.5px]">{totalKeys} total — delete to revoke</p>
                  </div>
                </div>
                {pageLoading && <Loader2 size={14} className="animate-spin hudby-muted" />}
              </div>

              {/* Scrollable keys list */}
              {loading ? (
                <div className="hudby-scroll max-h-[480px] overflow-y-auto p-3">
                  <div className="space-y-2">{[0,1,2,3].map((i) => <div key={i} className="h-20 animate-pulse rounded-xl bg-[rgba(var(--hudby-accent-rgb),0.04)]" />)}</div>
                </div>
              ) : keys.length ? (
                <div className="hudby-scroll max-h-[480px] overflow-y-auto p-3">
                  <div className="space-y-2">
                    <AnimatePresence>
                      {keys.map((k) => (
                        <ApiKeyCard key={k.id} k={k} onDelete={setDeleteTarget} deleting={deleting} />
                      ))}
                    </AnimatePresence>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center py-16 text-center">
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

              {/* Pagination */}
              {(page > 0 || hasMore) && !loading && keys.length > 0 && (
                <div className="hudby-border flex items-center justify-between border-t px-4 py-2.5" style={{ borderColor: "rgba(var(--hudby-border-rgb),0.6)" }}>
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
            </div>
          </div>

          {/* Instructions — right, 2/5 width */}
          <div className="lg:col-span-2">
            <ApiInstructions />
          </div>
        </div>
      </div>

      {/* Create dialog */}
      <AnimatePresence>
        {showCreate && <CreateKeyDialog onClose={() => setShowCreate(false)} onCreated={handleCreated} />}
      </AnimatePresence>

      {/* Created key reveal */}
      <AnimatePresence>
        {createdKey && (
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
            onClick={() => { setCreatedKey(null); setRevealed(false); }}
          >
            <motion.div
              initial={{ scale: 0.96, opacity: 0, y: 10 }} animate={{ scale: 1, opacity: 1, y: 0 }} exit={{ scale: 0.96, opacity: 0, y: 10 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="hudby-surface hudby-border w-full max-w-md overflow-hidden rounded-2xl border shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="hudby-border relative flex items-center gap-3 border-b px-5 py-4" style={{ borderColor: "rgba(var(--hudby-border-rgb),0.6)" }}>
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl" style={{ background: "rgba(var(--hudby-success-rgb),0.1)" }}>
                  <Check size={17} style={{ color: "rgb(var(--hudby-success-rgb))" }} />
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="hudby-text-bright text-[15px] font-semibold leading-tight">{t("apiKeys.keyCreated")}</h3>
                </div>
                <button onClick={() => { setCreatedKey(null); setRevealed(false); }} className="hudby-muted hover:hudby-text flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors hover:bg-[rgba(var(--hudby-accent-rgb),0.08)]">
                  <X size={16} />
                </button>
              </div>
              <div className="px-5 py-5">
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
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Delete confirm */}
      <AnimatePresence>
        {deleteTarget && (
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
            onClick={() => setDeleteTarget(null)}
          >
            <motion.div
              initial={{ scale: 0.96, opacity: 0, y: 10 }} animate={{ scale: 1, opacity: 1, y: 0 }} exit={{ scale: 0.96, opacity: 0, y: 10 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="hudby-surface hudby-border w-full max-w-md overflow-hidden rounded-2xl border shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="hudby-border relative flex items-center gap-3 border-b px-5 py-4" style={{ borderColor: "rgba(var(--hudby-border-rgb),0.6)" }}>
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl" style={{ background: "rgba(var(--hudby-danger-rgb),0.1)" }}>
                  <AlertTriangle size={17} style={{ color: "rgb(var(--hudby-danger-rgb))" }} />
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="hudby-text-bright text-[15px] font-semibold leading-tight">Delete API key</h3>
                </div>
                <button onClick={() => setDeleteTarget(null)} className="hudby-muted hover:hudby-text flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors hover:bg-[rgba(var(--hudby-accent-rgb),0.08)]">
                  <X size={16} />
                </button>
              </div>
              <div className="px-5 py-5">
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
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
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