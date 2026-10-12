import { useMemo } from "react";
import { motion } from "framer-motion";
import { Code2, Eye, FileCode } from "lucide-react";

// Right panel for Code mode — toggle between raw code (editable) and live preview (iframe).
// Falls back to code on black/white when there's nothing to preview.
function buildSrcDoc(files) {
  const htmlFile = files.find((f) => f.path === "index.html" || f.path.endsWith(".html"));
  if (!htmlFile) return null;
  let html = htmlFile.content;

  // Inline linked CSS files
  files.forEach((f) => {
    if (!f.path.endsWith(".css")) return;
    const linkRegex = new RegExp(
      `<link[^>]*href=["']\\.?\\/?${f.path.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}["'][^>]*>`,
      "g"
    );
    html = html.replace(linkRegex, `<style>\n${f.content}\n</style>`);
  });

  // Inline linked JS files
  files.forEach((f) => {
    if (!f.path.endsWith(".js")) return;
    const scriptRegex = new RegExp(
      `<script[^>]*src=["']\\.?\\/?${f.path.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}["'][^>]*><\\/script>`,
      "g"
    );
    html = html.replace(scriptRegex, `<script>\n${f.content}\n</script>`);
  });

  return html;
}

export default function CodePlayground({ files, view, setView, activeFile, setActiveFile, onEditFile }) {
  const srcDoc = useMemo(() => buildSrcDoc(files), [files]);
  const canPreview = !!srcDoc;
  const fileNames = files.map((f) => f.path);
  const current = files.find((f) => f.path === activeFile) || files[0];

  const showCode = view === "code" || !canPreview;

  return (
    <div className="relative flex h-full flex-col">
      {/* File tabs (Code/Preview switcher now lives in the chat column) */}
      {showCode && fileNames.length > 0 && (
        <div className="hudby-border hudby-scroll flex items-center gap-1 overflow-x-auto border-b px-3 py-2">
          {fileNames.map((name) => (
            <button
              key={name}
              onClick={() => setActiveFile(name)}
              className="flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors"
              style={{
                color: name === current?.path ? "rgb(var(--hudby-text-bright-rgb))" : "rgb(var(--hudby-muted-rgb))",
                background: name === current?.path ? "rgba(var(--hudby-accent-rgb),0.08)" : "transparent",
              }}
            >
              <FileCode size={10} />
              {name}
            </button>
          ))}
        </div>
      )}

      {/* Content */}
      {showCode ? (
        fileNames.length === 0 ? (
          <div className="flex flex-1 items-center justify-center bg-black">
            <p className="font-mono text-[13px] text-white/40">No code yet — describe what you want to build.</p>
          </div>
        ) : (
          <textarea
            value={current?.content || ""}
            onChange={(e) => onEditFile(current?.path, e.target.value)}
            spellCheck={false}
            className="hudby-scroll flex-1 resize-none bg-black p-4 pb-14 font-mono text-[12.5px] leading-relaxed text-white outline-none"
            style={{ tabSize: 2 }}
          />
        )
      ) : (
        <iframe
          srcDoc={srcDoc}
          title="preview"
          className="flex-1 border-0 bg-white"
          sandbox="allow-scripts allow-modals allow-forms allow-popups allow-same-origin"
        />
      )}

      {/* Code / Preview switcher — floating, centred at the bottom of the right column */}
      <div className="pointer-events-none absolute bottom-3 left-1/2 z-20 -translate-x-1/2">
        <div className="hudby-switcher pointer-events-auto" style={{ boxShadow: "0 8px 24px -10px rgba(0,0,0,0.55)", backdropFilter: "blur(14px)", WebkitBackdropFilter: "blur(14px)" }}>
          {[
            { id: "code", label: "Code", Icon: Code2 },
            { id: "preview", label: "Preview", Icon: Eye },
          ].map((m) => {
            const active = (view === m.id) || (m.id === "code" && !canPreview);
            const disabled = m.id === "preview" && !canPreview;
            return (
              <button
                key={m.id}
                onClick={() => !disabled && setView(m.id)}
                disabled={disabled}
                className={`hudby-switcher-item flex items-center gap-1.5 px-3 py-1 text-[11.5px] ${active ? "is-active" : ""} ${disabled ? "opacity-40 cursor-not-allowed" : ""}`}
              >
                {active && (
                  <motion.div layoutId="cp-view-pill" className="hudby-switcher-pill" transition={{ type: "spring", stiffness: 400, damping: 32 }} />
                )}
                <m.Icon size={12} className="relative z-10" />
                <span className="relative z-10">{m.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}