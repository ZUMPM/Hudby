import { Check, Copy, Eye, EyeOff, AlertTriangle } from "lucide-react";
import ApiKeyDialog from "@/components/apikeys/ApiKeyDialog";
import GlassButton from "@/components/connectors/GlassButton";
import { useT } from "@/lib/i18n";

export default function ApiKeyRevealDialog({ apiKey, revealed, copied, onToggle, onCopy, onClose }) {
  const t = useT();
  return (
    <ApiKeyDialog icon={Check} tone="success" title={t("apiKeys.keyCreated")} onClose={onClose}
      footer={<GlassButton onClick={onClose} className="px-4 py-2 text-[13px]">{t("apiKeys.done")}</GlassButton>}>
      <div className="settings-warning-note flex items-start gap-2 rounded-xl p-3">
        <AlertTriangle size={15} className="mt-0.5 shrink-0" />
        <p className="hudby-text text-[12.5px] leading-relaxed">{t("apiKeys.copyWarning")}</p>
      </div>
      <div className="hudby-surface-2 settings-divider mt-4 flex items-start gap-2 rounded-xl border p-3">
        <code className="hudby-mono hudby-text min-w-0 flex-1 break-all text-[12px] leading-relaxed">{revealed ? apiKey : "hudby_live_" + "•".repeat(32)}</code>
        <button type="button" onClick={onToggle} aria-label={revealed ? "Hide key" : "Show key"} className="hudby-muted hover:hudby-text flex h-7 w-7 shrink-0 items-center justify-center rounded-lg hover:bg-[rgba(var(--hudby-accent-rgb),0.08)]">{revealed ? <EyeOff size={14} /> : <Eye size={14} />}</button>
        <button type="button" onClick={onCopy} aria-label="Copy API key" className="hudby-muted hover:hudby-text flex h-7 w-7 shrink-0 items-center justify-center rounded-lg hover:bg-[rgba(var(--hudby-accent-rgb),0.08)]">{copied ? <Check size={14} className="settings-accent-text" /> : <Copy size={14} />}</button>
      </div>
    </ApiKeyDialog>
  );
}