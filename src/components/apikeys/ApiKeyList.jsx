import { AnimatePresence } from "framer-motion";
import { KeyRound, Loader2, Plus } from "lucide-react";
import SurfacePanel from "@/components/hudby/SurfacePanel";
import GlassButton from "@/components/connectors/GlassButton";
import ApiKeyCard from "@/components/apikeys/ApiKeyCard";
import ApiKeyPagination from "@/components/apikeys/ApiKeyPagination";
import { useT } from "@/lib/i18n";

export default function ApiKeyList({ keys, loading, totalKeys, page, hasMore, pageLoading, onPage, onCreate, onDelete, deleting }) {
  const t = useT();
  const footer = (page > 0 || hasMore) && !loading && keys.length > 0
    ? <ApiKeyPagination page={page} hasMore={hasMore} loading={pageLoading} onPage={onPage} /> : null;
  return (
    <SurfacePanel icon={KeyRound} title="Your API keys" subtitle={`${totalKeys} total — delete to revoke`}
      className="lg:h-[460px]" scrollClassName="max-h-[320px] overflow-y-auto pr-1 lg:max-h-none lg:flex-1"
      action={pageLoading ? <Loader2 size={14} className="hudby-muted animate-spin" /> : null} footer={footer}>
      {loading ? (
        <div className="space-y-2" aria-label="Loading API keys">
          {[0, 1, 2, 3].map(index => <div key={index} className="hudby-surface-2 h-14 animate-pulse rounded-xl" />)}
        </div>
      ) : keys.length ? (
        <div className="space-y-2">
          <AnimatePresence>{keys.map(key => <ApiKeyCard key={key.id} k={key} onDelete={onDelete} deleting={deleting} />)}</AnimatePresence>
        </div>
      ) : (
        <div className="flex flex-col items-center px-2 py-8 text-center">
          <div className="settings-accent-icon mb-3 flex h-10 w-10 items-center justify-center rounded-xl"><KeyRound size={20} /></div>
          <h3 className="hudby-text-bright text-[14px] font-semibold">{t("apiKeys.noKeys")}</h3>
          <p className="hudby-muted mt-1 max-w-sm text-[12.5px] leading-relaxed">{t("apiKeys.noKeysDesc")}</p>
          <GlassButton onClick={onCreate} className="mt-4 px-3.5 py-2 text-[12.5px]"><Plus size={14} />{t("apiKeys.createFirst")}</GlassButton>
        </div>
      )}
    </SurfacePanel>
  );
}