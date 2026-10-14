import { AlertTriangle, Loader2, Trash2 } from "lucide-react";
import ApiKeyDialog from "@/components/apikeys/ApiKeyDialog";
import GlassButton from "@/components/connectors/GlassButton";
import { useT } from "@/lib/i18n";

export default function ApiKeyDeleteDialog({ apiKey, deleting, onClose, onDelete }) {
  const t = useT();
  return (
    <ApiKeyDialog icon={AlertTriangle} tone="danger" title="Delete API key" onClose={onClose} footer={
      <>
        <GlassButton variant="ghost" onClick={onClose} className="px-3.5 py-2 text-[13px]">{t("apiKeys.cancel")}</GlassButton>
        <button type="button" onClick={() => onDelete(apiKey)} disabled={deleting === apiKey.id} className="settings-danger-action px-4 py-2 text-[13px]">
          {deleting === apiKey.id ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}Delete key
        </button>
      </>
    }>
      <p className="hudby-muted text-[13px] leading-relaxed">Permanently delete <span className="hudby-text font-medium">{apiKey.name}</span>? Any app using this key will immediately stop working. This cannot be undone.</p>
    </ApiKeyDialog>
  );
}