import { useState, useEffect, useCallback } from "react";
import { AnimatePresence } from "framer-motion";
import { base44 } from "@/api/base44Client";
import ApiKeysToolbar from "@/components/apikeys/ApiKeysToolbar";
import ApiKeyList from "@/components/apikeys/ApiKeyList";
import ApiKeyRevealDialog from "@/components/apikeys/ApiKeyRevealDialog";
import ApiKeyDeleteDialog from "@/components/apikeys/ApiKeyDeleteDialog";
import ApiInstructions from "@/components/apikeys/ApiInstructions";
import CreateKeyDialog from "@/components/apikeys/CreateKeyDialog";
import "./ApiKeys.css";

const PAGE_SIZE = 8;

export default function ApiKeys() {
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
    <div className="api-keys-page hudby-scroll h-full overflow-y-auto">
      <div className="mx-auto max-w-6xl px-6 py-8 lg:px-8">
        <ApiKeysToolbar requestCount={apiRequestCount} keyCount={totalKeys} onCreate={() => setShowCreate(true)} />
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-5 lg:items-stretch">
          <div className="min-w-0 lg:col-span-3">
            <ApiKeyList keys={keys} loading={loading} totalKeys={totalKeys} page={page} hasMore={hasMore} pageLoading={pageLoading}
              onPage={goToPage} onCreate={() => setShowCreate(true)} onDelete={setDeleteTarget} deleting={deleting} />
          </div>
          <div className="min-w-0 lg:col-span-2"><ApiInstructions /></div>
        </div>
      </div>
      <AnimatePresence>
        {showCreate && <CreateKeyDialog key="create" onClose={() => setShowCreate(false)} onCreated={handleCreated} />}
        {createdKey && <ApiKeyRevealDialog key="reveal" apiKey={createdKey} revealed={revealed} copied={copied}
          onToggle={() => setRevealed(value => !value)} onCopy={() => copy(createdKey)}
          onClose={() => { setCreatedKey(null); setRevealed(false); }} />}
        {deleteTarget && <ApiKeyDeleteDialog key="delete" apiKey={deleteTarget} deleting={deleting} onDelete={deleteKey} onClose={() => setDeleteTarget(null)} />}
      </AnimatePresence>
    </div>
  );
}