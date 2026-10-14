import { RefreshCw } from "lucide-react";
import { retryTranslation, useTranslationStatus } from "@/lib/i18n";

export default function LanguageLoadError({ collapsed = false }) {
  const { error, loading } = useTranslationStatus();
  if (!error || loading) return null;
  return (
    <button type="button" onClick={retryTranslation} title={error}
      aria-label={`${error} Retry translation`}
      className="hudby-muted mt-1.5 flex w-full items-center justify-center gap-1.5 rounded-md p-1 text-[11px] hover:hudby-text">
      <RefreshCw size={12} className="shrink-0" />
      {!collapsed && <span role="status">Translation incomplete. Retry</span>}
    </button>
  );
}