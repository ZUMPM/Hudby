import { useState, useEffect, useCallback, useRef } from "react";
import { base44 } from "@/api/base44Client";
import { codeBuilder, invokeCodeBuilder, orchestrate } from "@/lib/codePipeline";
import CodeConnectButton from "@/components/code/CodeConnectButton";
import CodeModeChat from "@/components/code/CodeModeChat";
import CodeProjectsDropdown from "@/components/code/CodeProjectsDropdown";
import { Github, Cloud, Loader2, RefreshCw, ExternalLink } from "lucide-react";
import "./Code.css";

const slug = (s) => String(s || "").trim().toLowerCase().replace(/[^a-z0-9-]/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
const setupPrompt = (name, provider) => "Your GitHub repository named \"" + name + "\" has already been created in my connected account and linked to my connected " + (provider === "cloudflare" ? "Cloudflare Pages" : "Netlify") + " hosting provider for automatic deployment from the main branch. Now initialize the project with a clean, simple deployable website containing a centered box that reads \"Completed in the project\". Use the repository and hosting connection already created for this HUDBY project; do not create a duplicate repository or hosting site. Verify the initial commit and deployment, then report the exact GitHub repository URL and live website URL. This is environment setup only; I will direct all future development in this chat.";

export default function Code() {
  const [connections, setConnections] = useState(null), [projects, setProjects] = useState([]);
  const [project, setProject] = useState(null), [name, setName] = useState(""), [hosting, setHosting] = useState("cloudflare");
  const [messages, setMessages] = useState([]), [input, setInput] = useState(""), [busy, setBusy] = useState(false);
  const [tier, setTier] = useState("low"), [previewUrl, setPreviewUrl] = useState(""), [previewLoading, setPreviewLoading] = useState(false), [error, setError] = useState("");
  const [activeConnectors, setActiveConnectors] = useState(new Set()); const busyRef = useRef(false); const messagesRef = useRef([]);
  const requiredReady = Boolean(connections?.github && connections?.[hosting]);
  const refreshConnections = useCallback(async () => {
    try { const r = await invokeCodeBuilder({ action: "get_state" }); const state = { ...(r.data?.connections || {}), connected_connectors: r.data?.connected_connectors || [] }; setConnections(state); return state; }
    catch { setConnections({ connected_connectors: [] }); return null; }
  }, []);
  const refreshProjects = useCallback(async () => {
    try { const r = await invokeCodeBuilder({ action: "list_projects", mode: "all" }); const list = (r.data?.projects || []).filter((p) => p.source_settings?.__code_chat_v2 === true); setProjects(list); return list; } catch { setProjects([]); return []; }
  }, []);
  useEffect(() => { void refreshConnections(); void refreshProjects(); }, [refreshConnections, refreshProjects]);
  const append = (role, text, type) => { const next = [...messagesRef.current, { role, text: String(text || ""), type, timestamp: new Date().toISOString() }]; messagesRef.current = next; setMessages(next); if (project?.id) void base44.entities.CodeProject.update(project.id, { messages: next.slice(-80) }).catch(() => {}); };
  const selectProject = async (p) => { if (!p?.id) return; try { const full = await base44.entities.CodeProject.get(p.id); setProject(full); const saved = full.messages || []; messagesRef.current = saved; setMessages(saved); setPreviewUrl(full.deployment_url || ""); setHosting(full.hosting_provider || "cloudflare"); setError(""); } catch (e) { setError(e?.message || "Could not load this project."); } };
  const newProject = () => { setProject(null); setMessages([]); messagesRef.current = []; setPreviewUrl(""); setInput(""); setName(""); setError(""); };
  const run = async (p, prompt, isNew) => {
    if (busyRef.current) return; busyRef.current = true; setBusy(true); setPreviewLoading(true);
    try {
      const model = tier === "plan" ? "openrouter/auto" : "openrouter/pareto-code";
      if (isNew) { await codeBuilder("create_repo", { project_id: p.id }); const linkAction = p.hosting_provider === "netlify" ? "link_netlify" : "link_cloudflare"; await codeBuilder(linkAction, { project_id: p.id }); const readyProject = await base44.entities.CodeProject.get(p.id); setProject(readyProject); if (readyProject.deployment_url) setPreviewUrl(readyProject.deployment_url); }
      const result = await orchestrate({ projectId: p.id, message: prompt, isNew, model, costTier: tier === "plan" ? "plan" : "low", costTierExplicit: true, activeConnectors, requestId: crypto.randomUUID?.() || `code-${Date.now()}`, log: (role, text, type) => append(role, text, type), stopped: () => false, onProject: (next) => { setProject(next); if (next?.deployment_url) setPreviewUrl(next.deployment_url); } });
      const fresh = await base44.entities.CodeProject.get(p.id); setProject(fresh); setPreviewUrl(fresh.deployment_url || previewUrl); if (typeof result === "string") setPreviewUrl(result); if (result?.noChanges && result.reply) append("assistant", result.reply); await refreshProjects();
    } catch (e) { const msg = e?.message || "The request failed. Your saved repository remains available."; setError(msg); append("error", msg, e?.code); }
    finally { busyRef.current = false; setBusy(false); setPreviewLoading(false); }
  };
  const start = async () => {
    const title = name.trim(), repoName = slug(title); if (!title || !repoName) return setError("Enter a valid project name."); if (!requiredReady) return setError("Connect GitHub and your selected host first."); if (projects.some((p) => slug(p.repo_name || p.title) === repoName)) return setError("A project with this repository name already exists.");
    setError(""); setBusy(true);
    try { const prompt = setupPrompt(repoName, hosting); const created = await base44.entities.CodeProject.create({ title, description: prompt, mode: "builder", status: "planning", hosting_provider: hosting, repo_name: repoName, branch: "main", github_connection_id: connections.github.id || "", hosting_connection_id: connections[hosting].id || "", source_settings: { __code_chat_v2: true }, code_files: [], messages: [{ role: "user", text: prompt, timestamp: new Date().toISOString() }] }); setProject(created); messagesRef.current = created.messages; setMessages(created.messages); setName(""); setBusy(false); append("progress", "Setting up your GitHub repository and hosting environment…", "setup"); await run(created, prompt, true); }
    catch (e) { setBusy(false); setError(e?.message || "Could not create the project."); }
  };
  const send = async () => { const prompt = input.trim(); if (!prompt || busy || !project) return; const state = connections || await refreshConnections(); if (!state?.github || !state?.[project.hosting_provider || hosting]) { append("error", "Reconnect GitHub and this project's hosting provider to continue. Your project is saved."); return; } setInput(""); append("user", prompt); await run(project, prompt, false); };
  const rename = async (p, title) => { const saved = await base44.entities.CodeProject.update(p.id, { title }); setProjects((v) => v.map((x) => x.id === p.id ? { ...x, ...saved, title } : x)); if (project?.id === p.id) setProject((v) => ({ ...v, title })); };
  const remove = async (p) => { await base44.entities.CodeProject.delete(p.id); setProjects((v) => v.filter((x) => x.id !== p.id)); if (project?.id === p.id) newProject(); };
  const toggleConnector = (id) => setActiveConnectors((v) => { const n = new Set(v); n.has(id) ? n.delete(id) : n.add(id); return n; });
  return <div className="hudby-code-page flex h-full min-h-0 flex-col overflow-hidden">
    <header className="hudby-code-toolbar hudby-border flex min-h-[52px] items-center gap-3 border-b px-3 py-2 sm:px-4">
      <CodeProjectsDropdown projects={projects} activeProject={project} onSelect={selectProject} onNew={newProject} loading={!connections} mode="builder" onRename={rename} onDelete={remove}/>
      <div className="flex-1"/>{project?.repo_full_name && <a href={project.repo_url || `https://github.com/${project.repo_full_name}`} target="_blank" rel="noreferrer" className="hudby-muted flex items-center gap-1.5 text-xs"><Github size={14}/> Repository <ExternalLink size={12}/></a>}
      <button onClick={() => { void refreshConnections(); void refreshProjects(); }} className="hudby-muted rounded-lg p-2" title="Refresh connections"><RefreshCw size={14}/></button>
    </header>
    {!project ? <div className="flex min-h-0 flex-1 items-center justify-center overflow-y-auto p-5"><div className="hudby-surface-2 hudby-border w-full max-w-xl rounded-2xl border p-6 sm:p-8">
      <h1 className="hudby-text-bright text-xl font-semibold">Start a project</h1><p className="hudby-muted mt-2 text-sm">Connect GitHub and a hosting MCP, name your project, and HUDBY will create the repository and live environment.</p>
      <div className="mt-6 grid gap-3 sm:grid-cols-2"><div className="hudby-border rounded-xl border p-4"><div className="flex items-center gap-2 text-sm font-medium"><Github size={16}/> GitHub <span className="hudby-muted ml-auto text-xs">Required</span></div><div className="mt-3">{connections?.github ? <span className="text-xs text-emerald-400">Connected</span> : <CodeConnectButton providerId="github" connected={false} onConnected={refreshConnections} label="Connect GitHub"/>}</div></div>
      <div className="hudby-border rounded-xl border p-4"><div className="flex items-center gap-2 text-sm font-medium"><Cloud size={16}/> Hosting <span className="hudby-muted ml-auto text-xs">Required</span></div><div className="mt-3 flex gap-2"><button onClick={() => setHosting("cloudflare")} className={`rounded-lg px-3 py-1.5 text-xs ${hosting === "cloudflare" ? "hudby-accent-bg text-white" : "hudby-surface-3 hudby-text"}`}>Cloudflare</button><button onClick={() => setHosting("netlify")} className={`rounded-lg px-3 py-1.5 text-xs ${hosting === "netlify" ? "hudby-accent-bg text-white" : "hudby-surface-3 hudby-text"}`}>Netlify</button></div><div className="mt-3">{connections?.[hosting] ? <span className="text-xs text-emerald-400">Connected</span> : <CodeConnectButton providerId={hosting} connected={false} onConnected={refreshConnections} label={`Connect ${hosting === "cloudflare" ? "Cloudflare" : "Netlify"}`}/>}</div></div></div>
      <label className="hudby-muted mt-6 block text-xs">Project name</label><input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="My website" className="hudby-input mt-2 w-full rounded-xl px-4 py-3 text-sm"/>{error && <p className="mt-3 text-sm text-red-400">{error}</p>}
      <button disabled={!requiredReady || !name.trim() || busy} onClick={start} className="hudby-accent-bg mt-5 flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold text-white disabled:opacity-50">{busy && <Loader2 size={16} className="animate-spin"/>}{busy ? "Setting up environment…" : "Start Project"}</button>
    </div></div> : <div className="flex min-h-0 flex-1"><div className="hudby-code-chat-column min-w-0 w-full shrink-0 md:w-[420px]"><CodeModeChat messages={messages} input={input} setInput={setInput} onSubmit={send} busy={busy} activeConnectors={activeConnectors} onToggleConnector={toggleConnector} costTier={tier} onCostTierChange={setTier} onRetry={() => { const last = [...messages].reverse().find((m) => m.role === "user"); if (last) void run(project, last.text, false); }}/></div>
      <section className="hudby-code-preview-column min-h-0 min-w-0 flex-1 overflow-hidden"><div className="hudby-border flex h-12 items-center gap-3 border-b px-4"><span className="hudby-text text-xs font-medium">Live preview</span><span className="hudby-muted min-w-0 flex-1 truncate text-xs">{previewUrl || project.deployment_url || "Waiting for deployment URL…"}</span><button onClick={() => { const frame = document.getElementById("hudby-code-live-frame"); if (frame && (previewUrl || project.deployment_url)) frame.src = (previewUrl || project.deployment_url) + (String(previewUrl || project.deployment_url).includes("?") ? "&" : "?") + "hudby_reload=" + Date.now(); }} className="hudby-muted rounded-lg p-2" title="Reload preview"><RefreshCw size={14}/></button>{(previewUrl || project.deployment_url) && <a href={previewUrl || project.deployment_url} target="_blank" rel="noreferrer" className="hudby-muted rounded-lg p-2"><ExternalLink size={14}/></a>}</div>
      <div className="relative h-[calc(100%-3rem)] bg-white">{(previewLoading || busy) && <div className="absolute inset-0 z-10 flex items-center justify-center bg-white/90 text-gray-700"><Loader2 size={18} className="mr-2 animate-spin"/>Updating live preview…</div>}{(previewUrl || project.deployment_url) ? <iframe id="hudby-code-live-frame" key={previewUrl || project.deployment_url} title="Live website preview" src={previewUrl || project.deployment_url} className="h-full w-full border-0" sandbox="allow-scripts allow-same-origin allow-forms allow-popups"/> : <div className="flex h-full items-center justify-center text-sm text-gray-500">Preview appears after deployment.</div>}</div>{error && <div className="hudby-border border-t px-4 py-2 text-xs text-red-400">{error}</div>}</section></div>}
  </div>;
}
