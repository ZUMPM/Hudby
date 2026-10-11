import { useMemo } from "react";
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
    <div className="flex h-full flex-col">
      {/* Toolbar — tiny Code/Preview switcher + file tabs */}
      <div className="hudby-border flex items-center justify-between border-b px-3 py-2">
        <div className="flex items-center gap-1 rounded-lg p-0.5" style={{ background: "rgba(var(--hudby-surface-2-rgb),0.6)" }}>
          <button
            onClick={() => setView("code")}
            className="flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11.5px] font-medium transition-colors"
            style={{
              color: showCode ? "rgb(var(--hudby-text-bright-rgb))" : "rgb(var(--hudby-muted-rgb))",
              background: showCode ? "rgba(var(--hudby-accent-rgb),0.12)" : "transparent",
            }}
          >
            <Code2 size={12} /> Code
          </button>
          <button
            onClick={() => setView("preview")}
            className="flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11.5px] font-medium transition-colors"
            style={{
              color: view === "preview" && canPreview ? "rgb(var(--hudby-text-bright-rgb))" : "rgb(var(--hudby-muted-rgb))",
              background: view === "preview" && canPreview ? "rgba(var(--hudby-accent-rgb),0.12)" : "transparent",
            }}
          >
            <Eye size={12} /> Preview
          </button>
        </div>

        {showCode && fileNames.length > 0 && (
          <div className="hudby-scroll flex items-center gap-1 overflow-x-auto">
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
      </div>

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
            className="hudby-scroll flex-1 resize-none bg-black p-4 font-mono text-[12.5px] leading-relaxed text-white outline-none"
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
    </div>
  );
}