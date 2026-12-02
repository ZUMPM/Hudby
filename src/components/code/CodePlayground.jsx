import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Code2, Eye, FileCode, FilePlus2, Folder, FolderOpen, Lock, Unlock } from "lucide-react";
import CodeModeMonacoEditor from "./CodeModeMonacoEditor";

function buildSrcDoc(files) {
  const htmlFile = files.find((f) => f.path === "index.html" || f.path.endsWith(".html"));
  if (!htmlFile) return null;
  let html = htmlFile.content || "";
  files.forEach((f) => {
    if (!f.path.endsWith(".css")) return;
    const escaped = f.path.split(".").join("\\.");
    const linkRegex = new RegExp("<link[^>]*href=[\"']\\.?\\/?" + escaped + "[\"'][^>]*>", "g");
    html = html.replace(linkRegex, "<style>\n" + f.content + "\n</style>");
  });
  files.forEach((f) => {
    if (!f.path.endsWith(".js")) return;
    const escaped = f.path.split(".").join("\\.");
    const scriptRegex = new RegExp("<script[^>]*src=[\"']\\.?\\/?" + escaped + "[\"'][^>]*><\\/script>", "g");
    html = html.replace(scriptRegex, "<script>\n" + f.content + "\n</script>");
  });
  return html;
}

function makeTree(files) {
  const root = { children: [] };
  files.forEach((file) => {
    const parts = file.path.split("/");
    let parent = root;
    parts.forEach((part, index) => {
      const folder = index < parts.length - 1;
      const path = parts.slice(0, index + 1).join("/");
      let node = parent.children.find((item) => item.name === part && item.folder === folder);
      if (!node) {
        node = { name: part, path, folder, children: [], file: folder ? null : file };
        parent.children.push(node);
      }
      parent = node;
    });
  });
  const sort = (nodes) => {
    nodes.sort((a, b) => a.folder !== b.folder ? (a.folder ? -1 : 1) : a.name.localeCompare(b.name));
    nodes.forEach((node) => sort(node.children));
  };
  sort(root.children);
  return root.children;
}

function FileNodes({ nodes, depth = 0, activeFile, collapsed, onToggle, onSelect, frozenPaths = [], onToggleFreeze }) {
  return nodes.map((node) => {
    if (node.folder) {
      const isCollapsed = collapsed.has(node.path);
      return (
        <div key={node.path}>
          <button type="button" onClick={() => onToggle(node.path)} className="flex w-full items-center gap-1.5 rounded-md py-1.5 pr-2 text-left text-[11px] hover:bg-white/[0.05]" style={{ paddingLeft: 8 + depth * 12, color: "var(--hudby-text-secondary,#a1a1aa)" }}>
            {isCollapsed ? <Folder size={13} /> : <FolderOpen size={13} />}
            <span className="truncate">{node.name}</span>
          </button>
          {!isCollapsed && <FileNodes nodes={node.children} depth={depth + 1} activeFile={activeFile} collapsed={collapsed} onToggle={onToggle} onSelect={onSelect} frozenPaths={frozenPaths} onToggleFreeze={onToggleFreeze} />}
        </div>
      );
    }
    const locked = frozenPaths.some((path) => node.path === path || node.path.startsWith(path + "/"));
    return (
      <div key={node.path} className="group flex items-center">
        <button type="button" onClick={() => onSelect(node.file)} className="flex min-w-0 flex-1 items-center gap-1.5 rounded-md py-1.5 pr-1 text-left text-[11px] transition-colors" style={{ paddingLeft: 22 + depth * 12, background: activeFile === node.path ? "rgba(var(--hudby-accent-rgb),.13)" : "transparent", color: activeFile === node.path ? "var(--hudby-text-bright,#fff)" : "var(--hudby-text-secondary,#a1a1aa)" }}>
          <FileCode size={12} className="shrink-0" /><span className="truncate">{node.name}</span>
        </button>
        <button type="button" onClick={() => onToggleFreeze?.(node.path)} title={locked ? "Unlock file for AI edits" : "Lock file from AI edits"} aria-label={locked ? "Unlock file" : "Lock file"} className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-zinc-500 hover:bg-white/[0.07]">{locked ? <Lock size={11} style={{ color: "rgb(var(--hudby-accent-rgb))" }} /> : <Unlock size={11} className="opacity-65" />}</button>
      </div>
    );
  });
}

export default function CodePlayground({ files = [], view, setView, activeFile, setActiveFile, onEditFile, onCreateFile, language = "auto", maxFiles = 0, frozenPaths = [], onMaxFilesChange, onToggleFreeze, onToggleFreezeAll, onOnlyThisFile, onSave, readOnly = false }) {
  const [collapsed, setCollapsed] = useState(new Set());
  const [addingFile, setAddingFile] = useState(false);
  const [newPath, setNewPath] = useState("");
  const srcDoc = useMemo(() => buildSrcDoc(files), [files]);
  const htmlFile = files.some((file) => file.path.toLowerCase().endsWith(".html"));
  const hasUnsupportedRuntime = files.some((file) => /\\.(?:py|pyi|rs|go|java|cs|cpp|c|h|php|rb|swift|kt|kts|dart|ts|tsx|jsx|vue|svelte|astro|sol|vy|move|ex|hs|scala|lua|pl|jl)$/i.test(file.path));
  const canPreview = Boolean(srcDoc && htmlFile && !hasUnsupportedRuntime && ["auto", "html", "css", "javascript"].includes(language));
  const tree = useMemo(() => makeTree(files), [files]);
  const current = files.find((file) => file.path === activeFile) || files[0];
  const showCode = view !== "preview" || !canPreview;
  const allLocked = files.length > 0 && files.every((file) => frozenPaths.some((path) => file.path === path || file.path.startsWith(path + "/")));

  const createFile = (event) => {
    event.preventDefault();
    if (onCreateFile?.(newPath)) {
      setNewPath("");
      setAddingFile(false);
    }
  };

  return (
    <div className="hudby-code-editor relative flex h-full min-h-0 flex-col">
      {showCode ? (
        <div className="hudby-border flex min-h-0 flex-1 overflow-hidden">
          <aside className="hudby-border flex w-[190px] min-w-[150px] flex-col border-r">
            <div className="space-y-2 px-3 py-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="hudby-muted text-[9px] font-semibold uppercase tracking-[.13em]">Files · {files.length}</span>
                <div className="flex items-center gap-1">
                  <button type="button" onClick={() => onToggleFreezeAll?.(files.map((file) => file.path), !allLocked)} className="inline-flex h-6 items-center gap-1 rounded-md px-1.5 text-[10px] hover:bg-white/[.06]" style={{ color: allLocked ? "rgb(var(--hudby-accent-rgb))" : "var(--hudby-text-secondary,#a1a1aa)" }}>{allLocked ? <Unlock size={11} /> : <Lock size={11} />}{allLocked ? "Unlock all" : "Lock all"}</button>
                  <button type="button" disabled={readOnly} onClick={() => setAddingFile((value) => !value)} title={readOnly ? "File changes are paused while Hudby is working" : "New file"} className="hudby-muted rounded-md p-1 hover:bg-white/[.06] hover:text-white disabled:cursor-not-allowed disabled:opacity-40"><FilePlus2 size={13} /></button>
                </div>
              </div>
              <label className="flex items-center justify-between gap-2"><span className="hudby-muted text-[10px]">Max files per reply</span><select disabled={readOnly} value={maxFiles || 0} onChange={(event) => onMaxFilesChange?.(Number(event.target.value))} className="hudby-input h-7 min-w-[112px] rounded-md px-2 text-[10.5px] disabled:opacity-50"><option value={0}>Unlimited</option><option value={1}>1 file</option><option value={2}>2 files</option><option value={3}>3 files</option><option value={4}>4 files</option></select></label>
            </div>
            {addingFile && !readOnly && (
              <form onSubmit={createFile} className="flex gap-1 px-2 pb-2">
                <input autoFocus value={newPath} onChange={(event) => setNewPath(event.target.value)} placeholder="src/file.ts" className="hudby-input min-w-0 flex-1 rounded-md px-2 py-1.5 text-[10.5px]" />
                <button type="submit" className="rounded-md px-2 text-[10px] font-medium" style={{ background: "rgba(var(--hudby-accent-rgb),.16)", color: "rgb(var(--hudby-text-bright-rgb))" }}>Add</button>
              </form>
            )}
            <div className="hudby-scroll min-h-0 flex-1 overflow-y-auto px-1.5 pb-3">
              {tree.length ? <FileNodes nodes={tree} activeFile={current?.path} collapsed={collapsed} frozenPaths={frozenPaths} onToggleFreeze={onToggleFreeze} onToggle={(path) => setCollapsed((prev) => { const next = new Set(prev); next.has(path) ? next.delete(path) : next.add(path); return next; })} onSelect={(file) => setActiveFile(file.path)} /> : (
                <p className="hudby-muted px-2 py-4 text-[10.5px] leading-relaxed">Your generated files will appear here.</p>
              )}
            </div>
            <div className="hudby-border border-t px-3 py-2">
              <span className="hudby-muted text-[9px] tabular-nums">{files.length} {files.length === 1 ? "file" : "files"}</span>
            </div>
          </aside>
          <section className="flex min-w-0 flex-1 flex-col overflow-hidden">
            <div className="hudby-border flex min-h-[36px] items-center gap-1 overflow-x-auto border-b px-2">
              {files.map((file) => (
                <div key={file.path} className="flex shrink-0 items-center gap-1 rounded-t-md px-2 py-2 text-[10.5px]" style={{ background: current?.path === file.path ? "rgba(var(--hudby-accent-rgb),.1)" : "transparent", color: current?.path === file.path ? "var(--hudby-text-bright,#fff)" : "var(--hudby-text-secondary,#aaa)" }}>
                  <button type="button" onClick={() => setActiveFile(file.path)} className="max-w-[145px] truncate" title={file.path}>{file.path.split("/").pop()}</button>
                </div>
              ))}
              {!files.length && <span className="hudby-muted px-2 text-[10.5px]">No file open</span>}
              {current && <button type="button" onClick={() => onOnlyThisFile?.(current.path, files.map((file) => file.path))} className="ml-auto inline-flex h-7 shrink-0 items-center gap-1 rounded-md px-2 text-[10px] hudby-muted hover:bg-white/[.06] hover:text-white" title="Ask Hudby to edit only this file"><Lock size={11} /> Only this file</button>}
            </div>
            <div className="min-h-0 flex-1 overflow-hidden">
              {current ? (
                <CodeModeMonacoEditor file={current} readOnly={readOnly} onChange={onEditFile} onSave={onSave} />
              ) : (
                <div className="flex h-full items-center justify-center bg-[#08090d] px-6 text-center">
                  <p className="hudby-muted text-[11.5px]">Describe what you want to write and Hudby will create the files.</p>
                </div>
              )}
            </div>
          </section>
        </div>
      ) : (
        <iframe srcDoc={srcDoc} title="Code preview" className="min-h-0 flex-1 border-0 bg-white" sandbox="allow-scripts allow-modals allow-forms allow-popups" />
      )}
      {canPreview && (
        <div className="pointer-events-none absolute bottom-3 left-1/2 z-20 -translate-x-1/2">
          <div className="hudby-switcher pointer-events-auto" style={{ boxShadow: "0 8px 24px -10px rgba(0,0,0,.55)", backdropFilter: "blur(14px)", WebkitBackdropFilter: "blur(14px)" }}>
            {[{ id: "code", label: "Code", Icon: Code2 }, { id: "preview", label: "Preview", Icon: Eye }].map((item) => {
              const active = view === item.id;
              return (
                <button key={item.id} type="button" onClick={() => setView(item.id)} className={"hudby-switcher-item flex items-center gap-1.5 px-3 py-1 text-[11.5px] " + (active ? "is-active" : "")}>
                  {active && <motion.div layoutId="cp-view-pill" className="hudby-switcher-pill" transition={{ type: "spring", stiffness: 400, damping: 32 }} />}
                  <item.Icon size={12} className="relative z-10" />
                  <span className="relative z-10">{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
