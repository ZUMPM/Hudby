import { useState } from "react";
import { FileText, Trash2, Loader2, Plus, Check } from "lucide-react";
import BotLinkPicker from "./BotLinkPicker";
import LanguagePicker from "@/components/apikeys/LanguagePicker";

export default function BotKnowledgeSection({ docs, onUpdate, knowledgeLinks, onLinksChange, language, onLanguageChange }) {
  const [showAdd, setShowAdd] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newContent, setNewContent] = useState("");

  const addTextDoc = () => {
    if (!newTitle.trim() || !newContent.trim()) return;
    onUpdate([...docs, { title: newTitle.trim(), content: newContent.trim(), status: "ready", source_type: "text" }]);
    setNewTitle(""); setNewContent(""); setShowAdd(false);
  };

  const removeDoc = (idx) => {
    onUpdate(docs.filter((_, i) => i !== idx));
  };

  return (
    <div className="space-y-3">
      <p className="hudby-muted text-[11.5px] leading-relaxed">
        Add reference documents and link URLs so your bot can answer questions using your specific knowledge.
      </p>

      {/* Existing docs */}
      {docs.length > 0 && (
        <div className="space-y-2">
          {docs.map((doc, i) => (
            <div key={i} className="hudby-border hudby-surface-2 flex items-center gap-2 rounded-lg border p-2.5">
              <FileText size={14} className="hudby-muted shrink-0" />
              <div className="min-w-0 flex-1">
                <div className="hudby-text-bright truncate text-[12.5px] font-medium">{doc.title}</div>
                <div className="hudby-muted text-[10.5px]">
                  {doc.status === "ready" ? (
                    <span className="flex items-center gap-0.5" style={{ color: "rgb(var(--hudby-success-rgb))" }}>
                      <Check size={10} /> {doc.content.length.toLocaleString()} chars
                    </span>
                  ) : doc.status === "processing" ? (
                    <span className="flex items-center gap-0.5"><Loader2 size={10} className="animate-spin" /> Processing...</span>
                  ) : (
                    <span style={{ color: "rgb(var(--hudby-danger-rgb))" }}>Error: {doc.error || "Failed"}</span>
                  )}
                </div>
              </div>
              <button
                onClick={() => removeDoc(i)}
                className="hudby-muted hover:text-[rgb(var(--hudby-danger-rgb))] flex h-6 w-6 items-center justify-center rounded-md hover:bg-[rgba(var(--hudby-danger-rgb),0.08)]"
              >
                <Trash2 size={12} />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Add text doc form */}
      {showAdd ? (
        <div className="hudby-border hudby-surface-2 space-y-2 rounded-lg border p-3">
          <input
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="Document title (e.g., API Reference)"
            className="hudby-border hudby-surface hudby-text w-full rounded-lg border px-3 py-2 text-[13px] focus:outline-none focus:border-[rgba(var(--hudby-accent-rgb),0.4)]"
          />
          <textarea
            value={newContent}
            onChange={(e) => setNewContent(e.target.value)}
            placeholder="Paste your documentation or reference material here..."
            rows={6}
            className="hudby-border hudby-surface hudby-text w-full rounded-lg border px-3 py-2 text-[13px] placeholder:text-[rgba(var(--hudby-muted-rgb),0.5)] focus:outline-none focus:border-[rgba(var(--hudby-accent-rgb),0.4)] resize-none"
          />
          <div className="flex items-center gap-2">
            <button onClick={addTextDoc} disabled={!newTitle.trim() || !newContent.trim()} className="hudby-glass-btn group px-3 py-1.5 text-[12.5px]">
              <Plus size={13} strokeWidth={2.4} className="transition-transform duration-300 ease-out group-hover:rotate-90" /> Add document
            </button>
            <button
              onClick={() => { setShowAdd(false); setNewTitle(""); setNewContent(""); }}
              className="hudby-muted hover:hudby-text rounded-lg px-3 py-1.5 text-[12.5px] font-medium"
            >
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <>
          <button
            onClick={() => setShowAdd(true)}
            className="hudby-border hudby-surface-2 hudby-text flex items-center gap-1.5 rounded-lg border px-3 py-2 text-[12.5px] font-medium transition-colors hover:border-[rgba(var(--hudby-accent-rgb),0.3)]"
          >
            <Plus size={14} style={{ color: "rgb(var(--hudby-accent-rgb))" }} /> Add text
          </button>

          {/* Link projects + Language switcher side by side */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <BotLinkPicker value={knowledgeLinks || []} onChange={onLinksChange} />
            <div className="min-w-[140px] flex-1 sm:max-w-[200px]">
              <LanguagePicker value={language || ""} onChange={onLanguageChange} />
            </div>
          </div>
        </>
      )}
    </div>
  );
}