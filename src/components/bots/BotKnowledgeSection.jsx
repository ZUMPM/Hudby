import { useState, useRef } from "react";
import { FileText, Upload, Trash2, Loader2, Plus, FileUp, AlertCircle, Check } from "lucide-react";
import { base44 } from "@/api/base44Client";

export default function BotKnowledgeSection({ docs, onUpdate }) {
  const [showAdd, setShowAdd] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newContent, setNewContent] = useState("");
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState(null);
  const fileRef = useRef(null);

  const addTextDoc = () => {
    if (!newTitle.trim() || !newContent.trim()) return;
    onUpdate([...docs, { title: newTitle.trim(), content: newContent.trim(), status: "ready", source_type: "text" }]);
    setNewTitle(""); setNewContent(""); setShowAdd(false); setError(null);
  };

  const handleFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";
    setUploading(true);
    setError(null);
    try {
      const uploadRes = await base44.integrations.Core.UploadPrivateFile({ file });
      const extractRes = await base44.functions.invoke("botKnowledge", {
        file_uri: uploadRes.file_uri,
        filename: file.name,
      });
      const data = extractRes.data;
      if (data?.error) throw new Error(data.error);
      onUpdate([...docs, {
        title: file.name.replace(/\.[^.]+$/, ""),
        content: data.text,
        status: "ready",
        source_type: "file",
      }]);
    } catch (err) {
      setError(err?.response?.data?.error || err?.message || "Failed to process file");
    } finally {
      setUploading(false);
    }
  };

  const removeDoc = (idx) => {
    onUpdate(docs.filter((_, i) => i !== idx));
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="hudby-muted text-[11.5px] leading-relaxed">
          Add reference documents so your bot can answer questions using your specific knowledge.
        </p>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-lg border p-2.5 text-[12px]" style={{
          borderColor: "rgba(var(--hudby-danger-rgb),0.3)", background: "rgba(var(--hudby-danger-rgb),0.06)", color: "rgb(var(--hudby-danger-rgb))",
        }}>
          <AlertCircle size={13} className="mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Existing docs */}
      {docs.length > 0 && (
        <div className="space-y-2">
          {docs.map((doc, i) => (
            <div key={i} className="hudby-border hudby-surface-2 flex items-center gap-2 rounded-lg border p-2.5">
              {doc.source_type === "file" ? <FileUp size={14} className="hudby-muted shrink-0" /> : <FileText size={14} className="hudby-muted shrink-0" />}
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
            <button
              onClick={addTextDoc}
              disabled={!newTitle.trim() || !newContent.trim()}
              className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12.5px] font-semibold text-white transition-all disabled:opacity-50"
              style={{ background: "linear-gradient(135deg, rgb(var(--hudby-accent-rgb)), rgb(var(--hudby-accent-deep-rgb)))" }}
            >
              <Plus size={13} /> Add document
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
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowAdd(true)}
            disabled={uploading}
            className="hudby-border hudby-surface-2 hudby-text flex items-center gap-1.5 rounded-lg border px-3 py-2 text-[12.5px] font-medium transition-colors hover:border-[rgba(var(--hudby-accent-rgb),0.3)] disabled:opacity-50"
          >
            <Plus size={14} style={{ color: "rgb(var(--hudby-accent-rgb))" }} /> Add text
          </button>
          <button
            onClick={() => fileRef.current?.click()}
            disabled={uploading}
            className="hudby-border hudby-surface-2 hudby-text flex items-center gap-1.5 rounded-lg border px-3 py-2 text-[12.5px] font-medium transition-colors hover:border-[rgba(var(--hudby-accent-rgb),0.3)] disabled:opacity-50"
          >
            {uploading ? <><Loader2 size={14} className="animate-spin" /> Processing...</> : <><Upload size={14} style={{ color: "rgb(var(--hudby-accent-rgb))" }} /> Upload file</>}
          </button>
          <input ref={fileRef} type="file" accept=".txt,.md,.markdown,.pdf" onChange={handleFile} className="hidden" />
        </div>
      )}
    </div>
  );
}