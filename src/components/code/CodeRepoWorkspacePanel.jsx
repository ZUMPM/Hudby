import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle, Check, ChevronDown, ChevronRight, FileCode2, Folder, FolderOpen,
  Loader2, RefreshCw, Save, Search, X, GitBranch, CloudUpload, Wand2, Lock, Unlock, Eye, Code2,
} from "lucide-react";
import { base44 } from "@/api/base44Client";
import CodeModeMonacoEditor from "./CodeModeMonacoEditor";

function buildTree(files) {
  const root = { children: [] };
  for (const file of files) {
    const parts = file.path.split("/");
    let parent = root;
    parts.forEach((part, index) => {
      const isFile = index === parts.length - 1;
      const path = parts.slice(0, index + 1).join("/");
      let node = parent.children.find((item) => item.name === part && item.type === (isFile ? "file" : "folder"));
      if (!node) {
        node = { type: isFile ? "file" : "folder", name: part, path, children: [], file: isFile ? file : null };
        parent.children.push(node);
      }
      parent = node;
    });
  }
  const sort = (nodes) => {
    nodes.sort((a, b) => {
      if (a.type !== b.type) return a.type === "folder" ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
    nodes.forEach((node) => sort(node.children || []));
  };
  sort(root.children);
  return root.children;
}

function FileTreeNodes({ nodes, depth = 0, selectedPath, collapsedPaths, onToggle, onSelect, readingPath, freezeControls = false, frozenPaths = [], onToggleFreeze }) {
  const frozenOwner = (path) => frozenPaths.find((item) => path === item || path.startsWith(item + "/"));
  const freezeButton = (path) => {
    const owner = frozenOwner(path);
    const locked = Boolean(owner);
    return (
      <button
        type="button"
        title={locked ? "Unfreeze AI edits" : "Protect from AI edits"}
        aria-label={locked ? "Unfreeze AI edits" : "Protect from AI edits"}
        onClick={(event) => { event.stopPropagation(); onToggleFreeze?.(owner || path); }}
        className="hudby-muted flex h-6 w-6 shrink-0 items-center justify-center rounded-md hover:bg-white/[0.07]"
      >
        {locked ? <Lock size={11} style={{ color: "rgb(var(--hudby-accent-rgb))" }} /> : <Unlock size={11} className="opacity-65" />}
      </button>
    );
  };
  return nodes.map((node) => {
    if (node.type === "folder") {
      const collapsed = collapsedPaths.has(node.path);
      return (
        <div key={node.path}>
          <div className="group flex items-center">
            <button
              type="button"
              onClick={() => onToggle(node.path)}
              className="flex min-w-0 flex-1 items-center gap-1.5 rounded-md py-1.5 pr-1 text-left text-[12px] transition-colors hover:bg-white/[0.05]"
              style={{ paddingLeft: 8 + depth * 13, color: "var(--hudby-text-secondary, #a1a1aa)" }}
            >
              {collapsed ? <ChevronRight size={13} /> : <ChevronDown size={13} />}
              {collapsed ? <Folder size={14} /> : <FolderOpen size={14} />}
              <span className="truncate">{node.name}</span>
            </button>
            {freezeControls && freezeButton(node.path)}
          </div>
          {!collapsed && (
            <FileTreeNodes
              nodes={node.children}
              depth={depth + 1}
              selectedPath={selectedPath}
              collapsedPaths={collapsedPaths}
              onToggle={onToggle}
              onSelect={onSelect}
              readingPath={readingPath}
              freezeControls={freezeControls}
              frozenPaths={frozenPaths}
              onToggleFreeze={onToggleFreeze}
            />
          )}
        </div>
      );
    }
    const selected = selectedPath === node.path;
    return (
      <div key={node.path} className="group flex items-center">
        <button
          type="button"
          onClick={() => onSelect(node.file)}
          className="flex min-w-0 flex-1 items-center gap-2 rounded-md py-1.5 pr-1 text-left text-[12px] transition-colors"
          style={{
            paddingLeft: 27 + depth * 13,
            background: selected ? "rgba(var(--hudby-accent-rgb),0.13)" : "transparent",
            color: selected ? "var(--hudby-text-bright, #f4f4f5)" : "var(--hudby-text-secondary, #a1a1aa)",
          }}
        >
          {readingPath === node.path ? <Loader2 size={13} className="animate-spin" /> : <FileCode2 size={13} />}
          <span className="truncate">{node.name}</span>
        </button>
        {freezeControls && freezeButton(node.path)}
      </div>
    );
  });
}
function formatBytes(value) {
  const size = Number(value || 0);
  if (size < 1024) return size + " B";
  if (size < 1024 * 1024) return (size / 1024).toFixed(1) + " KB";
  return (size / (1024 * 1024)).toFixed(1) + " MB";
}

function fileName(path) {
  return String(path || "").split("/").pop() || path;
}

async function invokeFileManager(projectId, action, payload = {}) {
  const response = await base44.functions.invoke("codeFileManager", {
    action,
    project_id: projectId,
    ...payload,
  });
  if (response?.error) throw new Error(response.error.message || String(response.error));
  const data = response?.data ?? response;
  if (data?.error) {
    const error = new Error(data.error);
    error.code = data.code;
    throw error;
  }
  return data;
}

function resolvePreviewPath(source, htmlPath) {
  const clean = String(source || "").split(/[?#]/)[0].replace(/^\.\//, "");
  if (!clean || /^(?:https?:|data:|\/\/|#)/i.test(clean)) return "";
  const base = htmlPath.includes("/") ? htmlPath.slice(0, htmlPath.lastIndexOf("/") + 1) : "";
  const parts = (clean.startsWith("/") ? clean.slice(1) : base + clean).split("/");
  const normalized = [];
  for (const part of parts) {
    if (!part || part === ".") continue;
    if (part === "..") normalized.pop();
    else normalized.push(part);
  }
  return normalized.join("/");
}
function buildRepositoryPreview(previewFiles) {
  const htmlFile = previewFiles.find((file) => file.isHtml);
  if (!htmlFile) return "";
  let html = htmlFile.content || "";
  html = html.replace(/<link\b[^>]*\bhref=(["'])([^"']+)\1[^>]*>/gi, (tag, quote, source) => {
    const path = resolvePreviewPath(source, htmlFile.path);
    const asset = previewFiles.find((file) => file.path === path && /\.css$/i.test(file.path));
    return asset ? "<style>\n" + asset.content + "\n</style>" : tag;
  });
  html = html.replace(/<script\b([^>]*?)\bsrc=(["'])([^"']+)\2([^>]*)>\s*<\/script>/gi, (tag, before, quote, source, after) => {
    if (/type\s*=\s*["']module["']/i.test(before + after)) return tag;
    const path = resolvePreviewPath(source, htmlFile.path);
    const asset = previewFiles.find((file) => file.path === path && /\.js$/i.test(file.path));
    return asset ? "<script>\n" + asset.content + "\n</script>" : tag;
  });
  return html;
}
async function loadStaticRepositoryPreview(projectId, repositoryFiles) {
  const htmlFile = repositoryFiles.find((file) => /(^|\/)index\.html$/i.test(file.path));
  if (!htmlFile || Number(htmlFile.size || 0) > 180000) return [];
  if (repositoryFiles.some((file) => /(^|\/)(package\.json|vite\.config\.[^/]+|webpack\.config\.[^/]+|next\.config\.[^/]+|astro\.config\.[^/]+|angular\.json)$/i.test(file.path))) return [];
  if (repositoryFiles.some((file) => /\.(?:tsx?|jsx?|vue|svelte|astro|py|go|rs|java|php|rb|swift|kt|dart)$/i.test(file.path))) return [];
  const htmlResult = await invokeFileManager(projectId, "read_file", { path: htmlFile.path });
  const html = htmlResult?.file?.content || "";
  if (!html || /<script\b[^>]*type=["']module["']/i.test(html)) return [];
  const references = [...html.matchAll(/(?:href|src)\s*=\s*(["'])([^"']+\.(?:css|js)(?:[?#][^"']*)?)\1/gi)]
    .map((match) => resolvePreviewPath(match[2], htmlFile.path)).filter(Boolean);
  const assets = [...new Set(references)].map((path) => repositoryFiles.find((file) => file.path === path))
    .filter((file) => file && Number(file.size || 0) <= 180000).slice(0, 24);
  const loadedAssets = await Promise.all(assets.map(async (file) => {
    const result = await invokeFileManager(projectId, "read_file", { path: file.path });
    return { path: file.path, content: result?.file?.content || "" };
  }));
  return [{ path: htmlFile.path, content: html, isHtml: true }, ...loadedAssets];
}

export default function CodeRepoWorkspacePanel({
  project,
  busy,
  deployState,
  onSaveCommitted,
  onContinueWithLogs,
  freezeControls = false,
  frozenPaths = [],
  onToggleFreeze,
  onToggleFreezeAll,
  onOnlyThisFile,
  maxFiles = 0,
  onMaxFilesChange,
}) {
  const [files, setFiles] = useState([]);
  const [branchHeadSha, setBranchHeadSha] = useState("");
  const [branch, setBranch] = useState(project?.branch || "main");
  const [loadedFiles, setLoadedFiles] = useState({});
  const [openTabs, setOpenTabs] = useState([]);
  const [selectedPath, setSelectedPath] = useState("");
  const [collapsedPaths, setCollapsedPaths] = useState(new Set());
  const [search, setSearch] = useState("");
  const [loadingFiles, setLoadingFiles] = useState(true);
  const [readingPath, setReadingPath] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [truncated, setTruncated] = useState(false);
  const [previewFiles, setPreviewFiles] = useState([]);
  const [previewMode, setPreviewMode] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);

  const dirtyFiles = useMemo(
    () => Object.values(loadedFiles).filter((file) => file.content !== file.originalContent),
    [loadedFiles],
  );
  const activeFile = selectedPath ? loadedFiles[selectedPath] : null;
  const tree = useMemo(() => buildTree(files), [files]);
  const filteredFiles = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return [];
    return files.filter((file) => file.path.toLowerCase().includes(query)).slice(0, 250);
  }, [files, search]);
  const saveBlocked = Boolean(busy || saving || project?.status === "deploying" || project?.deploy_status === "building" || deployState?.status === "building");
  const allLocked = files.length > 0 && files.every((file) => frozenPaths.some((path) => file.path === path || file.path.startsWith(path + "/")));

  const refreshFiles = useCallback(async () => {
    setLoadingFiles(true);
    setError("");
    try {
      const data = await invokeFileManager(project.id, "list_files");
      const safeFiles = (data.files || []).filter((file) => !/(^|\/)[^/]*(?:secret|credential|private-key)[^/]*$/i.test(file.path));
      setFiles(safeFiles);
      setPreviewMode(false);
      setPreviewFiles([]);
      setPreviewLoading(true);
      try {
        setPreviewFiles(await loadStaticRepositoryPreview(project.id, safeFiles));
      } catch {
        setPreviewFiles([]);
      } finally {
        setPreviewLoading(false);
      }
      setBranch(data.branch || project.branch || "main");
      setBranchHeadSha(data.branch_head_sha || "");
      setTruncated(Boolean(data.truncated));
      setNotice("");
    } catch (err) {
      setError(err.message || "Could not load repository files.");
    } finally {
      setLoadingFiles(false);
    }
  }, [project.id, project.branch]);

  useEffect(() => {
    setFiles([]);
    setLoadedFiles({});
    setOpenTabs([]);
    setSelectedPath("");
    setBranchHeadSha("");
    setSearch("");
    setError("");
    setNotice("");
    refreshFiles();
  }, [project.id, refreshFiles]);

  const openFile = useCallback(async (file) => {
    if (!file?.path) return;
    setError("");
    setNotice("");
    if (loadedFiles[file.path]) {
      setOpenTabs((current) => current.includes(file.path) ? current : [...current, file.path]);
      setSelectedPath(file.path);
      return;
    }
    setReadingPath(file.path);
    try {
      const data = await invokeFileManager(project.id, "read_file", { path: file.path });
      const opened = { ...data.file, originalContent: data.file.content };
      setLoadedFiles((current) => ({ ...current, [file.path]: opened }));
      setOpenTabs((current) => current.includes(file.path) ? current : [...current, file.path]);
      setSelectedPath(file.path);
    } catch (err) {
      setError(err.message || "Could not open this file.");
    } finally {
      setReadingPath("");
    }
  }, [loadedFiles, project.id]);

  const handleChange = (path, content) => {
    setLoadedFiles((current) => ({ ...current, [path]: { ...current[path], content } }));
    setPreviewFiles((current) => current.map((file) => file.path === path ? { ...file, content } : file));
  };

  const closeTab = (path) => {
    const file = loadedFiles[path];
    if (file && file.content !== file.originalContent) {
      setNotice("This file has unsaved changes. Save your edits before closing it.");
      return;
    }
    const nextTabs = openTabs.filter((item) => item !== path);
    setOpenTabs(nextTabs);
    if (selectedPath === path) setSelectedPath(nextTabs[nextTabs.length - 1] || "");
  };

  const saveAll = async () => {
    if (!dirtyFiles.length || saveBlocked) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const data = await invokeFileManager(project.id, "save_files", {
        branch_head_sha: branchHeadSha,
        files: dirtyFiles.map((file) => ({
          path: file.path,
          content: file.content,
          sha: file.sha,
          action: "modify",
        })),
      });
      const savedByPath = new Map((data.files || []).map((file) => [file.path, file]));
      setLoadedFiles((current) => {
        const next = { ...current };
        for (const dirty of dirtyFiles) {
          const saved = savedByPath.get(dirty.path);
          if (saved && next[dirty.path]) {
            next[dirty.path] = {
              ...next[dirty.path],
              sha: saved.sha,
              originalContent: next[dirty.path].content,
            };
          }
        }
        return next;
      });
      setFiles((current) => current.map((file) => {
        const saved = savedByPath.get(file.path);
        return saved ? { ...file, sha: saved.sha, size: new TextEncoder().encode(loadedFiles[file.path]?.content || "").length } : file;
      }));
      setBranchHeadSha(data.branch_head_sha || data.commit_sha || branchHeadSha);
      setNotice(data.deploy_started ? "Saved to GitHub. Deployment has started." : "Saved to GitHub.");
      onSaveCommitted?.(data);
    } catch (err) {
      setError(err.message || "Could not save your changes.");
    } finally {
      setSaving(false);
    }
  };

  const toggleFolder = (path) => {
    setCollapsedPaths((current) => {
      const next = new Set(current);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  };

  const deploymentLabel = deployState?.status === "building"
    ? "Deploying"
    : deployState?.status === "published"
      ? "Live"
      : deployState?.status === "failed"
        ? "Build failed"
        : deployState?.status === "waiting"
          ? "Waiting for host"
          : "";

  return (
    <div className="hudby-code-editor flex h-full min-h-0 flex-col overflow-hidden">
      <div className="hudby-border flex items-center gap-2 border-b px-3 py-2">
        <div className="relative min-w-0 flex-1">
          <Search size={13} className="hudby-muted pointer-events-none absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Find a file..."
            className="hudby-input h-8 w-full rounded-lg pl-8 pr-3 text-[12px]"
          />
        </div>
        <button
          type="button"
          onClick={refreshFiles}
          disabled={loadingFiles}
          title="Refresh repository files"
          className="hudby-muted hover:hudby-text flex h-8 w-8 items-center justify-center rounded-lg hover:bg-white/[0.05] disabled:opacity-40"
        >
          <RefreshCw size={14} className={loadingFiles ? "animate-spin" : ""} />
        </button>
        {activeFile && <button type="button" onClick={() => onOnlyThisFile?.(activeFile.path, files.map((file) => file.path))} disabled={saveBlocked} className="hudby-surface-2 hudby-border inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border px-2.5 text-[11px] hudby-text hover:bg-white/[0.05] disabled:opacity-40" title="Ask Hudby to edit only this file"><Lock size={12} /> Only this file</button>}
        <button
          type="button"
          onClick={saveAll}
          disabled={!dirtyFiles.length || saveBlocked}
          className="hudby-glass-btn inline-flex h-8 items-center gap-1.5 px-3 text-[12px] disabled:opacity-40"
        >
          {saving ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />}
          Save {dirtyFiles.length ? "(" + dirtyFiles.length + ")" : ""}
        </button>
        {(previewFiles.length > 0 || previewLoading) && (
          <div className="hudby-switcher flex h-8 shrink-0 items-center">
            <button type="button" onClick={() => setPreviewMode(false)} className={"hudby-switcher-item flex h-full items-center gap-1.5 px-2.5 text-[11px] " + (!previewMode ? "is-active" : "")}><Code2 size={12} /> Code</button>
            <button type="button" disabled={!previewFiles.length} onClick={() => setPreviewMode(true)} className={"hudby-switcher-item flex h-full items-center gap-1.5 px-2.5 text-[11px] " + (previewMode ? "is-active" : "") + " disabled:opacity-40"}>{previewLoading ? <Loader2 size={12} className="animate-spin" /> : <Eye size={12} />} Preview</button>
          </div>
        )}
      </div>

      {(error || notice || truncated || deployState?.status === "failed") && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2" style={{ borderColor: "rgba(var(--hudby-border-rgb),0.35)" }}>
          <div className="flex min-w-0 items-center gap-2">
            {error || deployState?.status === "failed" ? <AlertCircle size={13} style={{ color: "rgb(var(--hudby-danger-rgb))" }} /> : <Check size={13} style={{ color: "rgb(var(--hudby-success-rgb))" }} />}
            <span className="hudby-muted truncate text-[11px]">
              {error || (deployState?.status === "failed" ? deployState.error || "The latest deployment failed." : notice || "Repository contains more files than the display limit.")}
            </span>
          </div>
          {deployState?.status === "failed" && onContinueWithLogs && (
            <button type="button" onClick={() => onContinueWithLogs()} className="hudby-glass-btn inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px]">
              <Wand2 size={12} /> Continue & Fix
            </button>
          )}
        </div>
      )}

      {previewMode && previewFiles.length ? (
        <iframe title="GitHub repository preview" srcDoc={buildRepositoryPreview(previewFiles)} className="min-h-0 flex-1 border-0 bg-white" sandbox="allow-scripts allow-modals allow-forms allow-popups" />
      ) : (
      <div className="flex min-h-0 flex-1 overflow-hidden">
        <aside className="hudby-border flex w-[230px] min-w-[190px] flex-col border-r">
          <div className="space-y-2 px-3 py-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="hudby-muted text-[10px] font-semibold uppercase tracking-[0.12em]">Explorer <span className="ml-1 font-normal normal-case tracking-normal">· {files.length}</span></span>
              {freezeControls && <button type="button" onClick={() => onToggleFreezeAll?.(files.map((file) => file.path), !allLocked)} className="inline-flex h-6 items-center gap-1 rounded-md px-1.5 text-[10px] font-medium transition-colors hover:bg-white/[0.06]" style={{ color: allLocked ? "rgb(var(--hudby-accent-rgb))" : "var(--hudby-text-secondary,#a1a1aa)" }}>{allLocked ? <Unlock size={11} /> : <Lock size={11} />}{allLocked ? "Unlock all" : "Lock all"}</button>}
            </div>
            <label className="flex items-center justify-between gap-2">
              <span className="hudby-muted text-[10px]">Max files per reply</span>
              <select value={maxFiles || 0} onChange={(event) => onMaxFilesChange?.(Number(event.target.value))} className="hudby-input h-7 min-w-[112px] rounded-md px-2 text-[10.5px]">
                <option value={0}>Unlimited</option><option value={1}>1 file</option><option value={2}>2 files</option><option value={3}>3 files</option><option value={4}>4 files</option>
              </select>
            </label>
          </div>
          <div className="hudby-scroll min-h-0 flex-1 overflow-y-auto px-1.5 pb-3">
            {loadingFiles ? (
              <div className="hudby-muted flex items-center gap-2 px-3 py-4 text-[12px]"><Loader2 size={13} className="animate-spin" /> Loading repository...</div>
            ) : search.trim() ? (
              filteredFiles.map((file) => {
                const locked = frozenPaths.some((path) => file.path === path || file.path.startsWith(path + "/"));
                return (
                  <div key={file.path} className="group flex items-center">
                    <button type="button" onClick={() => openFile(file)} className="flex min-w-0 flex-1 items-center gap-2 rounded-md px-2 py-1.5 text-left text-[11px] hover:bg-white/[0.05]" style={{ color: selectedPath === file.path ? "var(--hudby-text-bright, #f4f4f5)" : "var(--hudby-text-secondary, #a1a1aa)" }}>
                      <FileCode2 size={13} className="shrink-0" /><span className="truncate">{file.path}</span>
                    </button>
                    {freezeControls && <button type="button" onClick={() => onToggleFreeze?.(file.path)} title={locked ? "Unlock file for AI edits" : "Lock file from AI edits"} aria-label={locked ? "Unlock file" : "Lock file"} className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-zinc-500 hover:bg-white/[0.07]">{locked ? <Lock size={11} style={{ color: "rgb(var(--hudby-accent-rgb))" }} /> : <Unlock size={11} className="opacity-65" />}</button>}
                  </div>
                );
              })
            ) : tree.length ? (
              <FileTreeNodes
                nodes={tree}
                selectedPath={selectedPath}
                collapsedPaths={collapsedPaths}
                onToggle={toggleFolder}
                onSelect={openFile}
                readingPath={readingPath}
                freezeControls={freezeControls}
                frozenPaths={frozenPaths}
                onToggleFreeze={onToggleFreeze}
              />
            ) : (
              <p className="hudby-muted px-3 py-4 text-[12px]">No repository files found.</p>
            )}
          </div>
          <div className="hudby-border border-t px-3 py-2">
            <div className="flex items-center gap-1.5 text-[10px] hudby-muted"><GitBranch size={11} /> {branch}</div>
          </div>
        </aside>

        <section className="flex min-w-0 flex-1 flex-col overflow-hidden">
          <div className="hudby-border flex min-h-[36px] items-center gap-1 overflow-x-auto border-b px-2">
            {openTabs.map((path) => {
              const dirty = loadedFiles[path] && loadedFiles[path].content !== loadedFiles[path].originalContent;
              return (
                <div
                  key={path}
                  className="flex shrink-0 items-center gap-1 rounded-t-md px-2 py-2 text-[11px]"
                  style={{
                    background: selectedPath === path ? "rgba(var(--hudby-accent-rgb),0.1)" : "transparent",
                    color: selectedPath === path ? "var(--hudby-text-bright, #f4f4f5)" : "var(--hudby-text-secondary, #a1a1aa)",
                  }}
                >
                  <button type="button" onClick={() => setSelectedPath(path)} className="max-w-[150px] truncate">{fileName(path)}</button>
                  {dirty && <span className="h-1.5 w-1.5 rounded-full" style={{ background: "rgb(var(--hudby-accent-rgb))" }} />}
                  <button type="button" onClick={() => closeTab(path)} className="hudby-muted ml-0.5 rounded p-0.5 hover:bg-white/[0.08]"><X size={11} /></button>
                </div>
              );
            })}
            {!openTabs.length && <span className="hudby-muted px-2 text-[11px]">No file open</span>}
          </div>

          <div className="min-h-0 flex-1 overflow-hidden">
            {activeFile ? (
              <CodeModeMonacoEditor
                key={activeFile.path + ":" + activeFile.sha}
                file={activeFile}
                readOnly={saveBlocked}
                onChange={handleChange}
                onSave={saveAll}
              />
            ) : (
              <div className="flex h-full flex-col items-center justify-center px-6 text-center">
                <FileCode2 size={28} className="hudby-muted mb-3" />
                <p className="hudby-text-bright text-[13px] font-medium">Select a file to edit</p>
                <p className="hudby-muted mt-1 max-w-xs text-[11px] leading-relaxed">Your files are read directly from the connected GitHub repository. Changes are saved together in one commit.</p>
              </div>
            )}
          </div>

          <div className="hudby-border flex items-center justify-between gap-3 border-t px-3 py-1.5">
            <span className="hudby-muted min-w-0 truncate text-[10px]">{activeFile?.path || project?.repo_full_name || "Repository workspace"}</span>
            <div className="flex shrink-0 items-center gap-2">
              {deploymentLabel && <span className="hudby-muted inline-flex items-center gap-1 text-[10px]"><CloudUpload size={11} /> {deploymentLabel}</span>}
              {activeFile && <span className="hudby-muted text-[10px]">{formatBytes(activeFile.size)}</span>}
              {dirtyFiles.length > 0 && <span className="text-[10px]" style={{ color: "rgb(var(--hudby-accent-rgb))" }}>{dirtyFiles.length} unsaved</span>}
              {!dirtyFiles.length && !saving && <span className="hudby-muted inline-flex items-center gap-1 text-[10px]"><Check size={10} /> Saved</span>}
            </div>
          </div>
        </section>
      </div>
      )}
    </div>
  );
}
