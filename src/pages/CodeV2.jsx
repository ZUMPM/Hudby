import { useState, useEffect, useCallback, useRef } from "react";
import { base44 } from "@/api/base44Client";
import { supabase } from "@/lib/supabaseClient";
import { readHudbyChatStream } from "@/lib/openRouterStream";
import ToolApprovalCard from "@/components/connectors/ToolApprovalCard";

import CodeConnectButton from "@/components/code/CodeConnectButton";
import CodeModeChat from "@/components/code/CodeModeChat";
import CodeProjectsDropdown from "@/components/code/CodeProjectsDropdown";
import GradientASCIIBackground from "@/components/GradientASCIIBackground";
import { Github, Cloud, Loader2, RefreshCw, ExternalLink } from "lucide-react";
import "./Code.css";

async function invokeCodeChat(body, onStatus) {
  const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
  if (sessionError) throw sessionError;
  const token = sessionData?.session?.access_token;
  if (!token) throw new Error("Your session expired. Please sign in again.");
  const response = await fetch(import.meta.env.VITE_SUPABASE_URL.replace(/\/$/, "") + "/functions/v1/deepseekChat", {
    method: "POST", headers: { "Content-Type": "application/json", apikey: import.meta.env.VITE_SUPABASE_ANON_KEY, Authorization: "Bearer " + token },
    body: JSON.stringify({ ...body, stream: true }),
  });
  const type = response.headers.get("content-type") || "";
  if (!response.ok) { const data = await response.json().catch(() => ({})); const error = new Error(data.error || data.message || "Chat request failed."); error.response = { status: response.status, data }; throw error; }
  return { data: type.includes("text/event-stream") ? await readHudbyChatStream(response, () => {}, onStatus) : await response.json() };
}

const slug = (s) => String(s || "").trim().toLowerCase().replace(/[^a-z0-9-]/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
const extractUrls = (value) => (String(value || "").match(/https?:\/\/[^\s<>"\\]+/g) || [])
  .map((url) => url.replace(/[\`),.;!?]+$/g, ""))
  .filter(Boolean);
const collectStructuredObjects = (value, output = [], depth = 0) => {
  if (depth > 6 || value == null) return output;
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
      try { collectStructuredObjects(JSON.parse(trimmed), output, depth + 1); } catch {}
    }
    return output;
  }
  if (Array.isArray(value)) { value.forEach((item) => collectStructuredObjects(item, output, depth + 1)); return output; }
  if (typeof value === "object") {
    output.push(value);
    Object.values(value).forEach((item) => collectStructuredObjects(item, output, depth + 1));
  }
  return output;
};
const matchesProjectResourceName = (candidate, expected) => {
  const name = slug(candidate);
  return Boolean(name && expected && (name === expected || (name.startsWith(expected + "-") && /^\d+$/.test(name.slice(expected.length + 1)))));
};
const extractSetupResources = (value, project) => {
  const expected = slug(project?.repo_name || project?.title);
  const objects = collectStructuredObjects(value);
  const text = Array.isArray(value) ? value.map((item) => String(item || "")).join("\n") : String(value || "");
  let repoUrl = "";
  let repoFullName = "";
  let repoName = "";
  let liveUrl = "";
  for (const url of extractUrls(text)) {
    const repo = url.match(/^https?:\/\/(?:api\.)?github\.com\/(?:repos\/)?([^/]+)\/([^/?#]+)/i);
    if (repo && matchesProjectResourceName(repo[2].replace(/\.git$/i, ""), expected)) {
      repoName = repo[2].replace(/\.git$/i, "").replace(/[:.,;!?]+$/g, "");
      repoFullName = repo[1] + "/" + repoName;
      repoUrl = "https://github.com/" + repoFullName;
    }
    const host = url.match(/^https?:\/\/([^/]+)/i)?.[1]?.toLowerCase() || "";
    const labels = host.split(".");
    const resourceLabel = host.endsWith(".pages.dev") ? labels[labels.length - 3] : host.endsWith(".netlify.app") ? labels[0] : "";
    if (resourceLabel && matchesProjectResourceName(resourceLabel, expected)) liveUrl = url;
  }
  for (const item of objects) {
    const config = item?.source?.config || item?.config || {};
    const candidateRepo = config.repo_name || item.repo_name;
    if (candidateRepo && matchesProjectResourceName(candidateRepo, expected)) {
      repoName = String(candidateRepo);
      const owner = config.owner || item.owner?.login || item.owner;
      if (owner && typeof owner === "string") {
        repoFullName = owner + "/" + repoName;
        repoUrl = "https://github.com/" + repoFullName;
      }
    }
    const candidateSite = item.name || item.project_name || item.site_name;
    const subdomain = item.subdomain || item.default_domain;
    if (candidateSite && subdomain && matchesProjectResourceName(candidateSite, expected)) {
      const domain = String(subdomain).replace(/^https?:\/\//i, "");
      const labels = domain.toLowerCase().split(".");
      const resourceLabel = domain.toLowerCase().endsWith(".pages.dev") ? labels[labels.length - 3] : domain.toLowerCase().endsWith(".netlify.app") ? labels[0] : "";
      if (resourceLabel && matchesProjectResourceName(resourceLabel, expected)) liveUrl = "https://" + domain;
    }
  }
  return { repoUrl, repoFullName, repoName, liveUrl };
};
const reportsSuccessfulDeployment = (value) => {
  const text = String(value || "");
  const failed = /\b(?:status|state|result)\s*[:=]\s*["]?(?:failed|failure|error|cancelled|canceled)\b/i.test(text)
    || /\b(?:deployment|deploy|build)\s+(?:has\s+)?(?:failed|failure|was\s+cancelled|was\s+canceled)\b/i.test(text);
  if (failed) return false;
  return /\b(ready|success(?:ful(?:ly)?)?|succeed(?:ed|s)?|deployed|active|healthy|passed|completed)\b/i.test(text)
    || /(?:all|every)\s+(?:\w+\s+)?stages?\s+(?:have\s+)?(?:passed|succeeded|completed)/i.test(text);
};
const SETUP_VERIFICATION_MARKER = "HUDBY_SETUP_VERIFIED: true";
const withSetupCompletionContract = (messages) => {
  const contract = "INITIAL ENVIRONMENT SETUP COMPLETION CONTRACT: GitHub and hosting MCP actions may execute internally under the user’s existing approve-all permissions. Use the actual tool results. Do not claim completion until the repository exists, starter files are committed, automatic deployment from main is configured, and the hosting provider reports a successful production deployment with its live URL. Only after all those facts are confirmed by tool results, include this exact standalone line in your final response: " + SETUP_VERIFICATION_MARKER + ". Never emit it for partial, failed, or unverified setup.";
  if (messages[0]?.role === "system" && String(messages[0].content || "").includes(SETUP_VERIFICATION_MARKER)) return messages;
  if (messages[0]?.role === "system") return [{ ...messages[0], content: String(messages[0].content || "") + "\n\n" + contract }, ...messages.slice(1)];
  return [{ role: "system", content: contract }, ...messages];
};
const setupPrompt = (name, provider) => "Please create a new GitHub repository named \"" + name + "\" in my connected GitHub account and connect that repository to my connected " + (provider === "cloudflare" ? "Cloudflare Pages" : "Netlify") + " account for automatic hosting and deployment whenever the GitHub main branch is updated. Use the connected GitHub and hosting MCP integrations to complete the setup without pausing for per-action user approval. Follow this order: first create the new repository with GitHub's create_repository tool; second commit the starter files to that exact repository on main with GitHub's push_files tool; third create a new Cloudflare Pages or Netlify project explicitly connected to that exact owner/repository and main branch; fourth trigger and verify its deployment. Do not begin hosting setup until the new repository has been created and its exact owner/repository name is confirmed. This automatic authorization applies only to this initial environment setup; do not change or persist the user’s connector permission settings. Do not overwrite or delete existing repositories, sites, or data. If the requested repository already exists, check the next numeric suffix (name-1, name-2, etc.) and create a new repository under the first available name without modifying any existing repository. Use the actual created name throughout setup. Never reuse an existing repository or hosting project just because it appears in an account listing. Set up a simple, clean deployable website with a centered box that says \"Completed in the project\". Initialize the repository, configure the selected hosting provider to deploy from GitHub, publish the starter site, and verify the repository URL and live deployment URL. Do not use another provider or an unrelated repository. This is environment setup only; I will direct all future development in this chat.";

export default function Code() {
  const [connections, setConnections] = useState(null), [projects, setProjects] = useState([]);
  const [project, setProject] = useState(null), [name, setName] = useState(""), [hosting, setHosting] = useState("cloudflare");
  const [messages, setMessages] = useState([]), [input, setInput] = useState(""), [busy, setBusy] = useState(false), [setupInProgress, setSetupInProgress] = useState(false);
  const [tier, setTier] = useState("low"), [previewUrl, setPreviewUrl] = useState(""), [previewLoading, setPreviewLoading] = useState(false), [error, setError] = useState("");
  const [activityStatus, setActivityStatus] = useState("");
  const setupCompletedRef = useRef(false);
  const [activeConnectors, setActiveConnectors] = useState(new Set()); const [pendingApproval, setPendingApproval] = useState(null); const [webEnabled, setWebEnabled] = useState(true); const [previewKey, setPreviewKey] = useState(0); const busyRef = useRef(false); const messagesRef = useRef([]); const projectIdRef = useRef(null); const startingRef = useRef(false); const selectionRef = useRef(0);
  const requiredReady = Boolean(connections?.github && connections?.[hosting]);
  const refreshConnections = useCallback(async () => {
    try {
      const page = await base44.entities.ConnectorConnection.filter({ status: "connected" }, { limit: 100, fields: ["id", "provider_id", "provider_name", "favicon_url", "provider_url", "category", "tools"] });
      const items = page.items || []; const state = { connected_connectors: items };
      for (const provider of ["github", "cloudflare", "netlify"]) state[provider] = items.find((item) => item.provider_id === provider) || null;
      setConnections(state); setActiveConnectors((current) => { const valid = new Set(items.map((item) => item.id)); const next = new Set([...current].filter((id) => valid.has(id))); [state.github?.id, state[hosting]?.id].filter(Boolean).forEach((id) => next.add(id)); return next; }); return state;
    } catch { setConnections({ connected_connectors: [] }); return null; }
  }, [hosting]);
  const refreshProjects = useCallback(async () => {
    try { const page = await base44.entities.CodeProject.filter({ mode: "builder" }, { sort: "-updated_date", limit: 200 }); const list = (page.items || []).filter((p) => p.source_settings?.__code_chat_v2 === true).map((p) => { const resources = extractSetupResources([p.repo_url, p.repo_full_name ? (/^https?:\/\//i.test(p.repo_full_name) ? p.repo_full_name : "https://github.com/" + p.repo_full_name) : "", p.deployment_url], p); return { ...p, repo_url: resources.repoUrl || "", repo_full_name: resources.repoFullName || "", deployment_url: resources.liveUrl || "" }; }); setProjects(list); return list; } catch { setProjects([]); return []; }
  }, []);
  useEffect(() => { void refreshConnections(); void refreshProjects(); }, [refreshConnections, refreshProjects]);
  const append = (role, text, type, targetProjectId = projectIdRef.current) => { const next = [...messagesRef.current, { role, text: String(text || ""), type, timestamp: new Date().toISOString() }]; messagesRef.current = next; setMessages(next); if (targetProjectId) void base44.entities.CodeProject.update(targetProjectId, { messages: next.slice(-80) }).catch(() => {}); };
  const selectProject = async (p) => { if (busyRef.current || startingRef.current || !p?.id) return; const selection = ++selectionRef.current; try { const full = await base44.entities.CodeProject.get(p.id); if (selection !== selectionRef.current) return; const resources = extractSetupResources([full.repo_url, full.repo_full_name ? (/^https?:\/\//i.test(full.repo_full_name) ? full.repo_full_name : "https://github.com/" + full.repo_full_name) : "", full.deployment_url], full); const safeProject = { ...full, repo_url: resources.repoUrl || "", repo_full_name: resources.repoFullName || "", deployment_url: resources.liveUrl || "" }; projectIdRef.current = full.id; setProject(safeProject); setProjects((current) => current.map((item) => item.id === full.id ? { ...item, ...safeProject } : item)); const saved = full.messages || []; messagesRef.current = saved; setMessages(saved); setPreviewUrl(safeProject.deployment_url); setHosting(full.hosting_provider || "cloudflare"); setActiveConnectors((current) => new Set([...current, connections?.github?.id, connections?.[full.hosting_provider || "cloudflare"]?.id].filter(Boolean))); setError(""); } catch (e) { if (selection === selectionRef.current) setError(e?.message || "Could not load this project."); } };
  const newProject = () => { if (busyRef.current || startingRef.current) return; selectionRef.current += 1; projectIdRef.current = null; setupCompletedRef.current = false; setPendingApproval(null); setProject(null); setMessages([]); messagesRef.current = []; setPreviewUrl(""); setPreviewKey((value) => value + 1); setInput(""); setName(""); setError(""); setSetupInProgress(false); setActivityStatus(""); setPreviewLoading(false); setTier("low"); };
  const apiHistory = (p) => [
    { role: "system", content: "You are HUDBY Code, an autonomous software engineer working in the user's connected GitHub repository and selected hosting account. Treat each user request as an end-to-end objective, not a request for a plan or a single isolated action. Make reasonable technical and design decisions yourself when the request is clear. Inspect the existing repository and relevant files before editing; preserve working behavior and make the smallest complete change. Break substantial work into internal steps, then execute those steps in sequence without asking the user to say continue, retry, or proceed after each phase. Use the connected MCP tools to inspect, create or update files, commit changes, configure hosting when needed, and verify the result. After every tool result, evaluate what remains and immediately take the next required step. If a tool fails, read the exact error, inspect current state before retrying, correct the arguments or approach, and make a bounded safe retry; never repeat a potentially non-idempotent create or publish action without checking whether it already succeeded. Do not abandon the task after one failed call when a safe recovery path exists. Ask the user only when an important requirement is ambiguous, an action is destructive or outside the connected project, or the real connector approval flow requires a decision. Honor MCP approval and denial; never bypass or silently broaden permissions. Do not ask for permission to continue routine work after an approved action. Keep progress updates concise and factual. Before finishing, verify changed files/commit state and, when a deployment is requested or expected, verify the hosting provider's deployment status and obtain its live URL. A successful production deployment reported by the hosting API is sufficient setup verification; do not repeatedly fetch the public page from the execution sandbox. A sandbox HTTP 403 or network restriction is not a deployment failure and must not trigger more setup turns. Distinguish deployment verification from browser rendering verification and clearly state any limitation once. Never claim success based on your own narrative. Project: " + p.title + ". Hosting: " + (p.hosting_provider || hosting) + ". GitHub repository: " + (p.repo_full_name || "not yet created") + ". Repository URL: " + (p.repo_url || "not yet known") + ". Live website: " + (p.deployment_url || previewUrl || "not yet deployed") + ". Use this project's repo and selected hosting only. Never copy a repository, branch, hosting project, deployment URL, project ID, or configuration from another project or from a generic account listing. Accept resource IDs and URLs only when the returned resource name matches this project's repo_name (or the numeric suffix explicitly selected for this setup). If an integration is disconnected, ask the user to reconnect." },
    ...messagesRef.current.slice(-30).filter((m) => ["user", "assistant", "tool"].includes(m.role)).map((m) => m.role === "tool" ? { role: "tool", tool_call_id: m.tool_call_id, content: String(m.text || "") } : m.tool_calls?.length ? { role: "assistant", content: m.text || null, tool_calls: m.tool_calls.map((tc) => ({ id: tc.id, type: "function", function: { name: tc.name, arguments: JSON.stringify(tc.arguments) } })) } : { role: m.role, content: String(m.text || "") })
  ];
  const run = async (p, prompt, isNew) => {
    if (busyRef.current) return; busyRef.current = true; setBusy(true); setPreviewLoading(true); setError(""); setActivityStatus("Planning the next steps…");
    try {
      const model = tier === "plan" ? "openrouter/auto" : "openrouter/pareto-code";
      const liveConnections = await refreshConnections();
      const validIds = new Set((liveConnections?.connected_connectors || []).map((item) => item.id));
      const connectorIds = [...new Set([...(isNew ? [] : Array.from(activeConnectors).filter((id) => validIds.has(id))), liveConnections?.github?.id, liveConnections?.[p.hosting_provider || hosting]?.id].filter(Boolean))];
      const apiMessages = isNew ? withSetupCompletionContract(apiHistory(p)) : apiHistory(p);
      if (tier === "plan" && !isNew) {
        apiMessages[0] = { ...apiMessages[0], content: "You are HUDBY Code Plan. Analyze the user's project, architecture, requirements, trade-offs, and next steps conversationally. This is read-only planning: do not call tools, do not access connectors, do not create or modify files, repositories, branches, deployments, or project settings. Give practical recommendations and explain reasoning clearly.\\n\\n" + String(apiMessages[0]?.content || "") };
      }
      const body = { chat_surface: "chat", messages: apiMessages, model, cost_tier: "low", active_connectors: tier === "plan" ? [] : connectorIds, model_supports_tools: tier !== "plan", web_tools_enabled: webEnabled, image_generation_enabled: false };
      const { data } = await invokeCodeChat(body, setActivityStatus);
      if (data?.requires_approval) {
        const pending = { project_id: p.id, tool_call: data.tool_call, connection_id: data.connection_id, provider_name: data.provider_name, favicon_url: data.favicon_url, assistant_message: data.assistant_message, api_messages: [...apiMessages, data.assistant_message], setupState: { steps: 1, turns: 0, actions: 0, verificationRequested: false, verificationToolExecuted: false, repoConfirmed: false, liveConfirmed: false, deploymentUrlConfirmed: false } };
        if (isNew) {
          // Start Project explicitly authorizes the initial GitHub/hosting setup actions.
          // This is a one-time execution approval; saved connector permissions are untouched.
          await executeSetupTool(pending, p);
          return;
        }
        const approvalMsg = { role: "assistant", text: "", tool_calls: [{ id: data.tool_call.id, name: data.tool_call.name, arguments: data.tool_call.arguments }], connector_id: data.connection_id, connector_name: data.provider_name, approval_status: "pending", timestamp: new Date().toISOString() };
        const next = [...messagesRef.current, approvalMsg]; messagesRef.current = next; setMessages(next);
        setPendingApproval(pending);
        await base44.entities.CodeProject.update(p.id, { messages: next.slice(-80) }).catch(() => {}); return;
      }
      const reply = String(data?.reply || "I couldn't produce a response. Please try again.");
      if (isNew) {
        append("progress", reply.replace(/\s*HUDBY_SETUP_VERIFIED:\s*true\s*/g, "").trim(), "setup", p.id);
        await continueChat([...apiMessages, { role: "assistant", content: reply }, { role: "user", content: "That was a progress update, not completion. Continue the initial setup immediately. Execute the next required GitHub or selected hosting MCP action now. Do not stop to describe the next step. Continue until the starter files are committed, hosting is configured, the site is deployed, and the deployment is verified." }], p, { steps: 1, turns: 0, actions: 0, verificationRequested: false, verificationToolExecuted: false });
        return;
      }
      append("assistant", reply, undefined, p.id);
      const resources = isNew ? extractSetupResources(reply, p) : {};
      const repoUrl = resources.repoUrl || "";
      const liveUrl = resources.liveUrl || "";
      const repoFullName = resources.repoFullName || "";
      const repoName = resources.repoName || "";
      const patch = { messages: messagesRef.current.slice(-80), status: "active", ...(repoUrl ? { repo_url: repoUrl, repo_full_name: repoFullName, ...(repoName ? { repo_name: repoName } : {}) } : {}), ...(liveUrl ? { deployment_url: liveUrl } : {}) };
      const saved = await base44.entities.CodeProject.update(p.id, patch);
      setProject((current) => current?.id === p.id ? { ...current, ...saved, ...patch } : current);
      if (liveUrl) setPreviewUrl(liveUrl);
      setPreviewKey((v) => v + 1); await refreshProjects();
    } catch (e) { if (isNew) setSetupInProgress(false); const msg = e?.response?.data?.error || e?.message || "The chat request failed. Your project remains saved."; setError(msg); append("error", msg, e?.code, p.id); }
    finally { busyRef.current = false; setBusy(false); setPreviewLoading(false); setActivityStatus(""); }
  };
  const continueChat = async (apiMessages, setupProject = null, setupState = { turns: 0, verificationRequested: false }) => {
    if (setupProject && setupCompletedRef.current) return;
    const activeProject = setupProject || project;
    if (!activeProject) return;
    const model = tier === "plan" ? "openrouter/auto" : "openrouter/pareto-code";
    const nextSetupState = setupProject ? { ...setupState, steps: (setupState.steps || 0) + 1 } : setupState;
    // Finish locally before asking the model for another turn. Once the GitHub
    // repo, live URL, and successful hosting verification are confirmed, another
    // model call can only repeat setup narration or trigger redundant tool calls.
    if (setupProject) {
      const setupHistoryText = [
        ...(Array.isArray(apiMessages) ? apiMessages : []).map((message) =>
          typeof message?.content === "string" ? message.content : String(message?.text || "")
        ),
        ...messagesRef.current.map((message) => String(message?.text || ""))
      ].join("\n");
      const setupResources = extractSetupResources([setupHistoryText, activeProject.repo_url, activeProject.deployment_url], activeProject);
      const confirmedRepoUrl = setupResources.repoUrl;
      const confirmedLiveUrl = setupResources.liveUrl;
      const confirmedRepoName = setupResources.repoFullName;
      const repoReady = Boolean(nextSetupState.repoConfirmed || confirmedRepoUrl || confirmedRepoName);
      const liveReady = Boolean(nextSetupState.liveConfirmed || nextSetupState.deploymentUrlConfirmed || confirmedLiveUrl);
      const assistantConfirmedSetup = [...(Array.isArray(apiMessages) ? apiMessages : []), ...messagesRef.current].some((message) => message?.role === "assistant" && /\bHUDBY_SETUP_VERIFIED:\s*true\b/.test(String(message?.content || message?.text || "")));
      const verificationReady = Boolean(nextSetupState.verificationToolExecuted || nextSetupState.deploymentUrlConfirmed || assistantConfirmedSetup);
      if (repoReady && liveReady && verificationReady) {
        const completionText = [
          "Your project setup is complete. The GitHub repository is created, the starter site is deployed, and the hosting deployment was confirmed successful.",
          confirmedRepoUrl || (confirmedRepoName ? "GitHub repository: https://github.com/" + confirmedRepoName : ""),
          confirmedLiveUrl || ""
        ].filter(Boolean).join("\n\n");
        const completionMessage = { role: "assistant", text: completionText, timestamp: new Date().toISOString() };
        const completedMessages = [...messagesRef.current, completionMessage];
        messagesRef.current = completedMessages;
        setMessages(completedMessages);
        setupCompletedRef.current = true;
        setSetupInProgress(false);
        if (confirmedLiveUrl) {
          setPreviewUrl(confirmedLiveUrl);
          setPreviewKey((value) => value + 1);
        }
        const completionPatch = {
          messages: completedMessages.slice(-80),
          status: "active",
          ...(confirmedRepoUrl ? { repo_url: confirmedRepoUrl, repo_full_name: confirmedRepoName, ...(setupResources.repoName ? { repo_name: setupResources.repoName } : {}) } : {}),
          ...(confirmedLiveUrl ? { deployment_url: confirmedLiveUrl } : {})
        };
        const saved = await base44.entities.CodeProject.update(activeProject.id, completionPatch);
        setProject((current) => current?.id === activeProject.id ? { ...current, ...saved, ...completionPatch } : current);
        await refreshProjects();
        return;
      }
    }
    if (setupProject && nextSetupState.steps > 40) {
      setSetupInProgress(false);
      setError("Initial setup reached its safe continuation limit before deployment verification. Your repository and progress are saved; no successful deployment is being claimed.");
      append("error", "Setup paused at its safety limit. Review the latest progress and retry after checking the connected GitHub and hosting accounts.", "setup_incomplete", setupProject.id);
      return;
    }
    const body = { chat_surface: "chat", messages: setupProject ? withSetupCompletionContract(apiMessages) : apiMessages, model, cost_tier: "low", active_connectors: tier === "plan" ? [] : [...new Set([...(setupProject ? [] : Array.from(activeConnectors)), activeProject.github_connection_id, activeProject.hosting_connection_id].filter(Boolean))], model_supports_tools: tier !== "plan", web_tools_enabled: webEnabled, image_generation_enabled: false };
    const { data } = await invokeCodeChat(body, setActivityStatus);
    if (data?.requires_approval) {
      const pending = { project_id: activeProject.id, tool_call: data.tool_call, connection_id: data.connection_id, provider_name: data.provider_name, favicon_url: data.favicon_url, assistant_message: data.assistant_message, api_messages: [...apiMessages, data.assistant_message], setupState: nextSetupState };
      if (setupProject) {
        await executeSetupTool(pending, setupProject);
        return;
      }
      const approvalMsg = { role: "assistant", text: "", tool_calls: [{ id: data.tool_call.id, name: data.tool_call.name, arguments: data.tool_call.arguments }], connector_id: data.connection_id, connector_name: data.provider_name, approval_status: "pending", timestamp: new Date().toISOString() };
      const next = [...messagesRef.current, approvalMsg]; messagesRef.current = next; setMessages(next);
      setPendingApproval(pending);
      await base44.entities.CodeProject.update(activeProject.id, { messages: next.slice(-80) }).catch(() => {}); return;
    }
    const reply = String(data?.reply || "");
    const setupText = [...apiMessages.map((message) => typeof message?.content === "string" ? message.content : ""), reply].join("\n");
    const setupResources = setupProject ? extractSetupResources([setupText, activeProject.repo_url, activeProject.deployment_url], activeProject) : {};
    const repoUrl = setupResources.repoUrl || "";
    const liveUrl = setupResources.liveUrl || "";
    const repoFullName = setupResources.repoFullName || "";
    const repoName = setupResources.repoName || "";
    if (setupProject) {
      const hasRepo = Boolean(repoUrl || nextSetupState.repoConfirmed);
      const hasLive = Boolean(liveUrl || nextSetupState.liveConfirmed || nextSetupState.deploymentUrlConfirmed);
      const serverConfirmedSetup = /\bHUDBY_SETUP_VERIFIED:\s*true\b/.test(reply);
      const verified = Boolean(nextSetupState.verificationToolExecuted || nextSetupState.deploymentUrlConfirmed || serverConfirmedSetup);
      if (repoUrl || liveUrl) {
        const milestonePatch = { ...(repoUrl ? { repo_url: repoUrl, repo_full_name: repoFullName, ...(repoName ? { repo_name: repoName } : {}) } : {}), ...(liveUrl ? { deployment_url: liveUrl } : {}) };
        const saved = await base44.entities.CodeProject.update(activeProject.id, milestonePatch);
        setProject((current) => current?.id === activeProject.id ? { ...current, ...saved, ...milestonePatch } : current);
        if (liveUrl) { setPreviewUrl(liveUrl); setPreviewKey((v) => v + 1); }
      }
      if (nextSetupState.turns >= 24) {
        setSetupInProgress(false);
        setError("Initial setup could not complete within its safe continuation limit. Your progress is saved; no successful deployment is being claimed.");
        append("error", "Setup paused before all required milestones were verified. Check the connected accounts and latest setup progress before retrying.", "setup_incomplete", setupProject.id);
        return;
      }
      if (!hasRepo || !hasLive || !verified) {
        if (reply) append("progress", reply.replace(/\s*HUDBY_SETUP_VERIFIED:\s*true\s*/g, "").trim(), "setup", setupProject.id);
        const nextState = { ...nextSetupState, turns: (nextSetupState.turns || 0) + 1, verificationRequested: nextSetupState.verificationRequested || (hasRepo && hasLive) };
        const instruction = !hasRepo || !hasLive
          ? "Continue the initial project setup now. Your previous message was only a progress update, not task completion. Execute the next required GitHub or selected-host MCP action immediately. Do not stop to narrate what you plan to do. Create and commit the starter website files on main, configure the selected hosting provider to deploy from this exact repository, trigger deployment, and obtain the public URL. Do not repeat completed or non-idempotent actions; inspect current state first."
          : !verified
            ? "The repository and deployment URL are known, but setup is NOT complete. Use the selected hosting provider MCP now to inspect the deployment associated with this exact GitHub repository and main branch. Verify that its latest deployment has succeeded and retrieve the live URL. Execute a real hosting verification/status tool call; do not simply state that it is verified."
            : "Return the confirmed repository URL and verified live deployment URL, and state that automatic main-branch deployments are configured.";
        await continueChat([...apiMessages, ...(reply ? [{ role: "assistant", content: reply }] : []), { role: "user", content: instruction }], setupProject, nextState);
        return;
      }
      setupCompletedRef.current = true;
      setSetupInProgress(false);
    }
    if (reply) append("assistant", reply.replace(/\s*HUDBY_SETUP_VERIFIED:\s*true\s*/g, "").trim(), undefined, activeProject.id);
    const patch = { messages: messagesRef.current.slice(-80), status: "active", ...(repoUrl ? { repo_url: repoUrl, repo_full_name: repoFullName } : {}), ...(liveUrl ? { deployment_url: liveUrl } : {}) };
    const saved = await base44.entities.CodeProject.update(activeProject.id, patch);
    setProject((current) => current?.id === activeProject.id ? { ...current, ...saved, ...patch } : current);
    if (liveUrl) setPreviewUrl(liveUrl);
    setPreviewKey((v) => v + 1);
    await refreshProjects();
  };
  const executeSetupTool = async (pending, targetProject, autoApproveSetup = true) => {
    if (!pending || !targetProject?.id) return;
    const setupConnectionIds = new Set([targetProject.github_connection_id, targetProject.hosting_connection_id].filter(Boolean));
    if (autoApproveSetup && !setupConnectionIds.has(pending.connection_id)) {
      throw new Error("Automatic setup is limited to this project’s connected GitHub and hosting accounts.");
    }
    const setupState = pending.setupState || { steps: 0, turns: 0, actions: 0, verificationRequested: false, verificationToolExecuted: false };
    if (autoApproveSetup && (setupState.actions || 0) >= 20) {
      setSetupInProgress(false);
      setError("Initial setup reached its safe MCP action limit. Your progress is saved; no successful deployment is being claimed.");
      append("error", "Setup paused at its safe MCP action limit. Review the connected accounts and current project state before retrying.", "setup_incomplete", targetProject.id);
      return;
    }

    let exec;
    try {
      setActivityStatus("Executing the approved action…");
      exec = await base44.functions.invoke("mcpManage", { action: "execute", connection_id: pending.connection_id, tool_name: pending.tool_call.name, arguments: pending.tool_call.arguments, approved: true });
    } catch (e) {
      const msg = e?.response?.data?.error || e?.message || "MCP action failed.";
      setActivityStatus("Recovering from a tool error…");
      append("error", pending.provider_name + ": " + msg, "tool_failed", targetProject?.id);
      await continueChat([...pending.api_messages, { role: "tool", tool_call_id: pending.tool_call.id, content: "Error from " + pending.provider_name + ": " + msg + ". Inspect current project state, correct the failed action safely, and continue the initial setup. Do not stop after describing the error." }], autoApproveSetup ? targetProject : null, { ...setupState, actions: (setupState.actions || 0) + 1 });
      return;
    }

    const raw = exec.data || exec;
    const resultText = typeof raw.result === "string" ? raw.result : JSON.stringify(raw.result ?? raw) || "The connector returned an empty result.";
    const resources = extractSetupResources(resultText, targetProject);
    const foundRepo = resources.repoUrl;
    const foundLive = resources.liveUrl;
    const foundName = resources.repoFullName;
    if (foundRepo || foundLive) {
      const patch = { ...(foundRepo ? { repo_url: foundRepo, repo_full_name: foundName, ...(resources.repoName ? { repo_name: resources.repoName } : {}) } : {}), ...(foundLive ? { deployment_url: foundLive } : {}) };
      const saved = await base44.entities.CodeProject.update(targetProject.id, patch);
      setProject((current) => current?.id === targetProject.id ? { ...current, ...saved, ...patch } : current);
      if (foundLive) setPreviewUrl(foundLive);
    }
    const toolResultMessage = { role: "tool", text: resultText.slice(0, 8000), tool_call_id: pending.tool_call.id, tool_name: pending.tool_call.name, connector_id: pending.connection_id, connector_name: pending.provider_name, approval_status: "auto_approved_setup", timestamp: new Date().toISOString() };
    const savedHistory = [...messagesRef.current, toolResultMessage];
    messagesRef.current = savedHistory;
    setMessages(savedHistory);
    await base44.entities.CodeProject.update(targetProject.id, { messages: savedHistory.slice(-80) }).catch(() => {});
    const toolName = String(pending.tool_call.name || "");
    const isHostingStatusTool = /(deployment|deploy|pages|site|project|build).*(get|list|status|fetch|inspect|describe)|(get|list|status|fetch|inspect|describe).*(deployment|deploy|pages|site|project|build)/i.test(toolName);
    // Connector payloads may include neutral fields such as { error: null }; do not
    // treat the mere presence of an "error" key as a failed deployment.
    const reportsFailure = /\b(?:status|state|result)\s*[:=]\s*["]?(?:failed|failure|error|cancelled|canceled)\b/i.test(resultText)
      || /\b(?:deployment|deploy|build)\s+(?:has\s+)?(?:failed|failure|was\s+cancelled|was\s+canceled)\b/i.test(resultText);
    const reportsSuccess = reportsSuccessfulDeployment(resultText);
    const hasDeploymentUrl = Boolean(foundLive || setupState.liveConfirmed);
    const hostingStatusVerified = pending.connection_id === targetProject.hosting_connection_id && isHostingStatusTool && reportsSuccess && !reportsFailure;
    const nextSetupState = {
      ...setupState,
      actions: (setupState.actions || 0) + 1,
      repoConfirmed: Boolean(setupState.repoConfirmed || foundRepo),
      liveConfirmed: Boolean(setupState.liveConfirmed || foundLive),
      verificationToolExecuted: Boolean(setupState.verificationToolExecuted || hostingStatusVerified),
      deploymentUrlConfirmed: Boolean(setupState.deploymentUrlConfirmed || (pending.connection_id === targetProject.hosting_connection_id && reportsSuccess && hasDeploymentUrl && !reportsFailure))
    };
    await continueChat([...pending.api_messages, { role: "tool", tool_call_id: pending.tool_call.id, content: resultText.slice(0, 8000) }], autoApproveSetup ? targetProject : null, nextSetupState);
  };
  const approveTool = async (always = false) => {
    if (!pendingApproval || !project) return;
    const pending = pendingApproval; setPendingApproval(null); busyRef.current = true; setBusy(true); setPreviewLoading(true); setActivityStatus("Continuing the task…");
    try {
      if (always) await base44.functions.invoke("mcpManage", { action: "update_permission", connection_id: pending.connection_id, permission_mode: "approve_all" });
      await executeSetupTool(pending, project, false);
    } finally { busyRef.current = false; setBusy(false); setPreviewLoading(false); setActivityStatus(""); }
  };
  const denyTool = async () => { if (!pendingApproval) return; const pending = pendingApproval; setPendingApproval(null); append("progress", "Tool action denied. The AI will continue without it.", "permission", pending.project_id); await continueChat([...pending.api_messages, { role: "tool", tool_call_id: pending.tool_call.id, content: "The user denied this tool call. Continue without executing it." }]); };
  const start = async () => {
    if (startingRef.current || busyRef.current) return;
    startingRef.current = true;
    selectionRef.current += 1;
    try {
      setupCompletedRef.current = false;
      const title = name.trim(), repoName = slug(title);
      if (!title || !repoName) { setError("Enter a valid project name."); return; }
      let latestConnections = await refreshConnections();
      if (!latestConnections?.github || !latestConnections?.[hosting]) { setError("Connect GitHub and your selected host first."); return; }
      const requiredToolsReady = (connectionsState) => {
        const githubNames = new Set((connectionsState?.github?.tools || []).map((tool) => tool.name));
        const hostNames = new Set((connectionsState?.[hosting]?.tools || []).map((tool) => tool.name));
        const hostReady = hosting === "cloudflare" ? hostNames.has("search") && hostNames.has("execute") : hostNames.size > 0;
        return githubNames.has("create_repository") && githubNames.has("push_files") && hostReady;
      };
      if (!requiredToolsReady(latestConnections)) {
        try {
          await Promise.all([latestConnections.github, latestConnections[hosting]].map((connection) => base44.functions.invoke("mcpManage", { action: "discover", connection_id: connection.id })));
          latestConnections = await refreshConnections();
        } catch {
          setError("A required GitHub or hosting MCP could not refresh its tools. Disconnect and reconnect both services, then start a new project.");
          return;
        }
      }
      if (!requiredToolsReady(latestConnections)) { setError("GitHub repository creation or hosting tools are missing. Disconnect and reconnect GitHub and your selected hosting MCP, then try again."); return; }
      if (projects.some((p) => slug(p.repo_name || p.title) === repoName)) { setError("A project with this repository name already exists."); return; }
      setError("");
      setBusy(true);
      const prompt = setupPrompt(repoName, hosting);
      const created = await base44.entities.CodeProject.create({ title, description: prompt, mode: "builder", status: "planning", hosting_provider: hosting, repo_name: repoName, branch: "main", github_connection_id: latestConnections.github.id || "", hosting_connection_id: latestConnections[hosting].id || "", source_settings: { __code_chat_v2: true }, code_files: [], messages: [{ role: "user", text: prompt, timestamp: new Date().toISOString() }] });
      projectIdRef.current = created.id;
      setProject(created);
      setProjects((current) => [created, ...current.filter((item) => item.id !== created.id)]);
      messagesRef.current = created.messages || [];
      setMessages(messagesRef.current);
      setName("");
      setSetupInProgress(true);
      append("progress", "Setting up your GitHub repository and hosting environment…", "setup", created.id);
      await run(created, prompt, true);
    } catch (e) {
      setBusy(false);
      setError(e?.message || "Could not create the project.");
    } finally {
      startingRef.current = false;
    }
  };
  const send = async () => { const prompt = input.trim(); if (!prompt || busy || setupInProgress || !project) return; const state = await refreshConnections(); if (!state?.github || !state?.[project.hosting_provider || hosting]) { append("error", "Reconnect GitHub and this project's hosting provider to continue. Your project is saved."); return; } setInput(""); append("user", prompt); await run(project, prompt, false); };
  const rename = async (p, title) => { const saved = await base44.entities.CodeProject.update(p.id, { title }); setProjects((v) => v.map((x) => x.id === p.id ? { ...x, ...saved, title } : x)); if (project?.id === p.id) setProject((v) => ({ ...v, title })); };
  const remove = async (p) => { await base44.entities.CodeProject.delete(p.id); setProjects((v) => v.filter((x) => x.id !== p.id)); if (project?.id === p.id) newProject(); };
  const toggleConnector = (id) => setActiveConnectors((v) => { const n = new Set(v); n.has(id) ? n.delete(id) : n.add(id); return n; });

  return <div className="hudby-code-page flex h-full min-h-0 flex-col overflow-hidden">
    <header className="hudby-code-toolbar hudby-border flex min-h-[52px] items-center gap-3 border-b px-3 py-2 sm:px-4">
      <CodeProjectsDropdown projects={projects} activeProject={project} onSelect={selectProject} onNew={newProject} loading={!connections} mode="builder" onRename={rename} onDelete={remove}/>
      <div className="flex-1"/>{project?.repo_full_name && <a href={project.repo_url || `https://github.com/${project.repo_full_name}`} target="_blank" rel="noreferrer" className="hudby-muted flex items-center gap-1.5 text-xs"><Github size={14}/> Repository <ExternalLink size={12}/></a>}
      <button onClick={() => { void refreshConnections(); void refreshProjects(); }} className="hudby-muted rounded-lg p-2" title="Refresh connections"><RefreshCw size={14}/></button>
    </header>
    {!project ? <div className="relative isolate flex min-h-0 flex-1 items-center justify-center overflow-y-auto p-5"><GradientASCIIBackground /><div className="hudby-surface-2 hudby-border relative z-10 w-full max-w-xl rounded-2xl border p-6 sm:p-8">
      <h1 className="hudby-text-bright text-xl font-semibold">Start a project</h1><p className="hudby-muted mt-2 text-sm">Connect GitHub and a hosting MCP, name your project, and HUDBY will create the repository and live environment.</p>
      <div className="mt-6 grid gap-3 sm:grid-cols-2"><div className="hudby-border rounded-xl border p-4"><div className="flex items-center gap-2 text-sm font-medium"><Github size={16}/> GitHub <span className="hudby-muted ml-auto text-xs">Required</span></div><div className="mt-3">{connections?.github ? <span className="text-xs text-emerald-400">Connected</span> : <CodeConnectButton providerId="github" connected={false} onConnected={refreshConnections} label="Connect GitHub"/>}</div></div>
      <div className="hudby-border rounded-xl border p-4"><div className="flex items-center gap-2 text-sm font-medium"><Cloud size={16}/> Hosting <span className="hudby-muted ml-auto text-xs">Required</span></div><div className="mt-3 flex gap-2"><button onClick={() => setHosting("cloudflare")} className={`rounded-lg px-3 py-1.5 text-xs ${hosting === "cloudflare" ? "hudby-accent-bg text-white" : "hudby-surface-3 hudby-text"}`}>Cloudflare</button><button onClick={() => setHosting("netlify")} className={`rounded-lg px-3 py-1.5 text-xs ${hosting === "netlify" ? "hudby-accent-bg text-white" : "hudby-surface-3 hudby-text"}`}>Netlify</button></div><div className="mt-3">{connections?.[hosting] ? <span className="text-xs text-emerald-400">Connected</span> : <CodeConnectButton providerId={hosting} connected={false} onConnected={refreshConnections} label={`Connect ${hosting === "cloudflare" ? "Cloudflare" : "Netlify"}`}/>}</div></div></div>
      <label className="hudby-muted mt-6 block text-xs">Project name</label><input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="My website" className="hudby-input mt-2 w-full rounded-xl px-4 py-3 text-sm"/>{error && <p className="mt-3 text-sm text-red-400">{error}</p>}
      <button disabled={!requiredReady || !name.trim() || busy} onClick={start} className="hudby-accent-bg mt-5 flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold text-white disabled:opacity-50">{busy && <Loader2 size={16} className="animate-spin"/>}{busy ? "Setting up environment…" : "Start Project"}</button>
    </div></div> : <div className="flex min-h-0 flex-1"><div className="hudby-code-chat-column relative min-w-0 w-full shrink-0 md:w-[420px]"><CodeModeChat messages={messages} input={input} setInput={setInput} onSubmit={send} busy={busy || setupInProgress} activityStatus={activityStatus} activeConnectors={activeConnectors} onToggleConnector={toggleConnector} costTier={tier} onCostTierChange={setTier} webEnabled={webEnabled} onToggleWeb={() => setWebEnabled((v) => !v)} onRetry={() => { const last = [...messages].reverse().find((m) => m.role === "user"); if (last) void run(project, last.text, false); }}/>{pendingApproval && <div className="hudby-surface-2 hudby-border absolute bottom-16 left-3 right-3 z-50 rounded-xl border p-3 shadow-xl"><div className="hudby-text-bright mb-2 text-xs font-semibold">Approve MCP action · {pendingApproval.provider_name}</div><ToolApprovalCard toolCall={pendingApproval.tool_call} connection={{ provider_name: pendingApproval.provider_name, favicon_url: pendingApproval.favicon_url }} onApprove={() => approveTool(false)} onDeny={denyTool} onAlwaysAllow={() => approveTool(true)}/></div>}</div>
      <section className="hudby-code-preview-column min-h-0 min-w-0 flex-1 overflow-hidden"><div className="hudby-border flex h-12 items-center gap-3 border-b px-4"><span className="hudby-text text-xs font-medium">Live preview</span><span className="hudby-muted min-w-0 flex-1 truncate text-xs">{previewUrl || project.deployment_url || "Waiting for deployment URL…"}</span><button onClick={() => { const frame = document.getElementById("hudby-code-live-frame"); if (frame && (previewUrl || project.deployment_url)) frame.src = (previewUrl || project.deployment_url) + (String(previewUrl || project.deployment_url).includes("?") ? "&" : "?") + "hudby_reload=" + Date.now(); }} className="hudby-muted rounded-lg p-2" title="Reload preview"><RefreshCw size={14}/></button>{(previewUrl || project.deployment_url) && <a href={previewUrl || project.deployment_url} target="_blank" rel="noreferrer" className="hudby-muted rounded-lg p-2"><ExternalLink size={14}/></a>}</div>
      <div className="relative h-[calc(100%-3rem)] bg-white">{(previewLoading || busy) && <div className="absolute inset-0 z-10 flex items-center justify-center bg-white/90 text-gray-700"><Loader2 size={18} className="mr-2 animate-spin"/>{activityStatus || "Updating live preview…"}</div>}{(previewUrl || project.deployment_url) ? <iframe id="hudby-code-live-frame" key={(previewUrl || project.deployment_url) + ":" + previewKey} title="Live website preview" src={previewUrl || project.deployment_url} className="h-full w-full border-0" sandbox="allow-scripts allow-same-origin allow-forms allow-popups"/> : <div className="flex h-full items-center justify-center text-sm text-gray-500">Preview appears after deployment.</div>}</div>{error && <div className="hudby-border border-t px-4 py-2 text-xs text-red-400">{error}</div>}</section></div>}
  </div>;
}
