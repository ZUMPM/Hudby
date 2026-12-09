import { useState } from "react";
import { FileText, Trash2, Check, Plus, Upload } from "lucide-react";
import LanguagePicker from "@/components/apikeys/LanguagePicker";
import { supabase } from "@/lib/supabaseClient";
import { ChatModelPicker } from "@/components/hudby/ChatComposer";

const makeId = () => (globalThis.crypto?.randomUUID?.() || `knowledge-${Date.now()}-${Math.random().toString(36).slice(2)}`);

export default function BotKnowledgeSection({ docs = [], onUpdate, language, onLanguageChange, modelId = "", modelOptions = [], onModelChange }) {
  const [textContent, setTextContent] = useState("");
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");

  const addTextSource = () => {
    const content = textContent.trim();
    if (!content) return;
    onUpdate?.([...docs, { id: makeId(), title: "Pasted text", name: "Pasted text", content, status: "ready", source_type: "text" }]);
    setTextContent("");
  };

  const addFiles = async (event) => {
    const files = Array.from(event.target.files || []);
    if (!files.length) return;
    setUploading(true);
    setUploadError("");
    const additions = [];
    for (const file of files) {
      try {
        const content = await file.text();
        if (!content.trim()) throw new Error("This file is empty or could not be read as text.");
        const { data: authData } = await supabase.auth.getUser();
        if (!authData?.user?.id) throw new Error("Please sign in to save uploaded files to your Library.");
        const { error: libraryError } = await supabase.from("user_sources").insert({
          user_id: authData.user.id,
          title: file.name,
          content,
          source_type: "file",
          mime_type: file.type || "text/plain",
          enabled: true,
        });
        if (libraryError) throw libraryError;
        additions.push({
          id: makeId(),
          title: file.name,
          name: file.name,
          content,
          status: "ready",
          source_type: "file",
          mime_type: file.type || "text/plain",
        });
      } catch (error) {
        setUploadError(error?.message || `Could not read ${file.name}`);
      }
    }
    if (additions.length) onUpdate?.([...docs, ...additions]);
    setUploading(false);
    event.target.value = "";
  };

  const removeDoc = (index) => onUpdate?.(docs.filter((_, i) => i !== index));

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="hudby-muted text-[10.5px]">Knowledge files and reference text</p>
        <span className="hudby-muted text-[10px]">{docs.length} added</span>
      </div>

      <label className="group flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed px-4 py-6 text-center transition-colors hudby-border hudby-surface-2 hover:border-[rgba(var(--hudby-accent-rgb),0.45)] hover:bg-[rgba(var(--hudby-accent-rgb),0.04)]">
        <span className="flex h-9 w-9 items-center justify-center rounded-lg border hudby-border hudby-surface"><Upload size={16} className="hudby-muted" /></span>
        <span className="hudby-text-bright text-[12px] font-medium">{uploading ? "Reading files…" : "Upload knowledge files"}</span>
        <span className="hudby-muted text-[10.5px]">Text, Markdown, CSV, JSON, YAML, HTML and other readable text files</span>
        <input type="file" multiple accept=".txt,.md,.markdown,.csv,.json,.yaml,.yml,.xml,.html,.log,.toml,text/*,application/json" onChange={addFiles} disabled={uploading} className="hidden" />
      </label>
      {uploadError && <p role="status" className="text-[10.5px]" style={{ color: "rgb(var(--hudby-danger-rgb))" }}>{uploadError}</p>}

      <div className="space-y-1.5">
        <textarea value={textContent} onChange={(event) => setTextContent(event.target.value)}
          placeholder="Enter reference text, notes, instructions, or documentation…"
          rows={4} className="hudby-border hudby-surface-2 hudby-text w-full resize-y rounded-lg border px-3 py-2.5 text-[12px] leading-relaxed outline-none" />
        <button type="button" onClick={addTextSource} disabled={!textContent.trim()}
          className="hudby-glass-btn flex w-full items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-[12px] disabled:opacity-40">
          <Plus size={13} /> Add text
        </button>
      </div>

      {docs.length > 0 && (
        <div className="space-y-1.5">
          {docs.map((doc, index) => (
            <div key={doc.id || index} className="hudby-border hudby-surface-2 flex items-center gap-2 rounded-lg border p-2.5">
              <FileText size={14} className="hudby-muted shrink-0" />
              <div className="min-w-0 flex-1">
                <div className="hudby-text-bright truncate text-[12px] font-medium">{doc.title || doc.name || "Knowledge source"}</div>
                <div className="hudby-muted flex items-center gap-1 text-[10px]"><Check size={10} />{doc.content ? doc.content.length.toLocaleString() + " characters · bot-only knowledge" : "Attached to this bot"}</div>
              </div>
              <button type="button" onClick={() => removeDoc(index)} className="hudby-muted flex h-6 w-6 items-center justify-center rounded-md hover:bg-[rgba(var(--hudby-danger-rgb),0.08)] hover:text-[rgb(var(--hudby-danger-rgb))]" aria-label={`Remove ${doc.title || "knowledge source"}`}>
                <Trash2 size={12} />
              </button>
            </div>
          ))}
        </div>
      )}

      <p className="hudby-muted text-[10.5px] leading-relaxed">These materials are saved with this bot and are used only when chatting with this bot. HUDBY currently reads text-based files; scanned PDFs and binary media are not extracted.</p>

      <div className="grid grid-cols-2 gap-2 border-t pt-2.5 hudby-border">
        <div className="min-w-0"><LanguagePicker value={language || ""} onChange={onLanguageChange} compact botCompact /></div>
        <ChatModelPicker value={modelId} options={modelOptions} onChange={onModelChange} />
      </div>
    </div>
  );
}
