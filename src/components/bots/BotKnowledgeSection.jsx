import { FileText, Trash2, Loader2, Check } from "lucide-react";
import BotLinkPicker from "./BotLinkPicker";
import LanguagePicker from "@/components/apikeys/LanguagePicker";

export default function BotKnowledgeSection({ docs = [], onUpdate, knowledgeLinks, onLinksChange, language, onLanguageChange }) {
  const removeDoc = (idx) => onUpdate?.(docs.filter((_, i) => i !== idx));

  return (
    <div className="space-y-3">
      <p className="hudby-muted text-[11.5px] leading-relaxed">
        Choose the sources your bot can use, and set its response language.
      </p>

      {docs.length > 0 && (
        <div className="space-y-2">
          {docs.map((doc, i) => (
            <div key={doc.id || i} className="hudby-border hudby-surface-2 flex items-center gap-2 rounded-lg border p-2.5">
              <FileText size={14} className="hudby-muted shrink-0" />
              <div className="min-w-0 flex-1">
                <div className="hudby-text-bright truncate text-[12.5px] font-medium">{doc.title || doc.name || "Knowledge source"}</div>
                <div className="hudby-muted text-[10.5px]">
                  {doc.status === "processing" ? (
                    <span className="flex items-center gap-0.5"><Loader2 size={10} className="animate-spin" /> Processing...</span>
                  ) : doc.status === "error" ? (
                    <span style={{ color: "rgb(var(--hudby-danger-rgb))" }}>Error: {doc.error || "Failed"}</span>
                  ) : (
                    <span className="flex items-center gap-0.5" style={{ color: "rgb(var(--hudby-success-rgb))" }}>
                      <Check size={10} /> {doc.content ? doc.content.length.toLocaleString() + " chars" : "Available"}
                    </span>
                  )}
                </div>
              </div>
              <button onClick={() => removeDoc(i)} className="hudby-muted hover:text-[rgb(var(--hudby-danger-rgb))] flex h-6 w-6 items-center justify-center rounded-md hover:bg-[rgba(var(--hudby-danger-rgb),0.08)]" aria-label="Remove source">
                <Trash2 size={12} />
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="grid grid-cols-2 gap-2">
        <BotLinkPicker value={knowledgeLinks || []} onChange={onLinksChange} />
        <LanguagePicker value={language || ""} onChange={onLanguageChange} compact />
      </div>
    </div>
  );
}
