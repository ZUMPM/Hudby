import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { useLocation } from "react-router-dom";
import { MessageSquare, Eye, Code2 } from "lucide-react";
import { base44 } from "@/api/base44Client";
import CodeChatPanel from "@/components/code/CodeChatPanel";
import CodePreviewPanel from "@/components/code/CodePreviewPanel";
import CodeProjectsDropdown from "@/components/code/CodeProjectsDropdown";
import CodePlayground from "@/components/code/CodePlayground";
import CodeRuntimePanel from "@/components/code/CodeRuntimePanel";
import CodeLanguagePicker from "@/components/code/CodeLanguagePicker";
import CodeRepositoryPicker from "@/components/code/CodeRepositoryPicker";
import CodeGitHubPushButton from "@/components/code/CodeGitHubPushButton";
import CodeConnectButton from "@/components/code/CodeConnectButton";
import CodeRepoWorkspacePanel from "@/components/code/CodeRepoWorkspacePanel";
import { codeBuilder, codeBuilderWithPermission, orchestrate, deployExistingRepository, sanitizeBuildLogs } from "@/lib/codePipeline";
import CodeProjectToolbar from "@/components/code/CodeProjectToolbar";
import CodeSupabaseButton from "@/components/code/CodeSupabaseButton";
import { useT } from "@/lib/i18n";
import { getProjectMode, isLocalWorkspaceProject, isSameProjectIdentity, sortCodeProjects, updateProjectCollection } from "@/lib/codeProjectWorkspace";
import { loadCodeProjectFiles, saveCodeProjectFiles } from "@/lib/codeProjectFiles";
import "./Code.css";

export default function Code() {
  const t = useT();
  const location = useLocation();
  const [connections, setConnections] = useState(null);
  const [allProjects, setAllProjects] = useState([]);
  const [loadingProjects, setLoadingProjects] = useState(true);
  const [activeProject, setActiveProject] = useState(null);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [deployStatus, setDeployStatus] = useState(null);
  const [mobileTab, setMobileTab] = useState("chat");
  const [selectedHosting, setSelectedHosting] = useState("cloudflare");
  const [permissionRequest, setPermissionRequest] = useState(null);
  const [codeFiles, setCodeFiles] = useState([]);
  const [codeView, setCodeView] = useState("code");
  const [codeWorkspaceTab, setCodeWorkspaceTab] = useState("editor");
  const [codeLanguage, setCodeLanguage] = useState("auto");
  const [repoRefreshKey, setRepoRefreshKey] = useState(0);
  const [activeFile, setActiveFile] = useState(null);
  const model = "openrouter/pareto-code";
  const [costTier, setCostTier] = useState("high");
  const [costTierExplicit, setCostTierExplicit] = useState(false);
  const handleCostTierChange = (tier) => { setCostTier(tier); setCostTierExplicit(true); };
  const [activeConnectors, setActiveConnectors] = useState(new Set());
  const [builderConnectors, setBuilderConnectors] = useState(new Set());
  const [supabaseRequested, setSupabaseRequested] = useState(false);
  const [builderMode, setBuilderMode] = useState("build");
  const [referenceUrls, setReferenceUrls] = useState([]);
  const [sourceContext, setSourceContext] = useState("");
  const [sourceSelection, setSourceSelection] = useState({});
  const [botContext, setBotContext] = useState(null);
  const selectBot = (bot) => setBotContext({ id: bot.id, name: bot.name, image: bot.image_url || bot.image, description: bot.description || "" });
  const clearBot = () => setBotContext(null);
  const toggleConnector = (id) => {
    setActiveConnectors((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };
  const stopRef = useRef(false);
  // Synchronous single-flight guard: React's busy state updates after render,
  // so rapid Enter/button retries can otherwise launch duplicate paid AI runs.
  const runActiveRef = useRef(false);
  const runRef = useRef(0);
  const codeRunRef = useRef(0);
  const projectSelectionRef = useRef(0);
  const messagesRef = useRef([]);
  const permissionResolver = useRef(null);
  const pendingImportedBuildRef = useRef(false);
  const importedBuildStartingRef = useRef(false);
  const projectLoadPromiseRef = useRef(null);

  // One canonical active project and conversation. Legacy Code projects keep
  // their mode metadata so their existing editor/repository adapter can remain
  // compatible while the unified runtime is introduced.
  const mode = getProjectMode(activeProject);
  const activeCodeProject = mode === "code" ? activeProject : null;
  const setActiveCodeProject = useCallback((next) => {
    setActiveProject((current) => {
      if (typeof next === "function") {
        if (getProjectMode(current) !== "code") return current;
        return next(current);
      }
      return next;
    });
  }, []);
  const codeMessages = messages;
  const setCodeMessages = useCallback((next) => {
    setMessages((current) => {
      const updated = typeof next === "function" ? next(current) : next;
      messagesRef.current = updated;
      return updated;
    });
  }, []);
  const codeInput = input;
  const setCodeInput = setInput;
  const codeBusy = busy;
  const setCodeBusy = setBusy;
  const flushCodeFiles = useCallback(async () => {
    const project = activeCodeProject;
    if (!project?.id || !isLocalWorkspaceProject(project) || busy) return false;
    try {
      await saveCodeProjectFiles(base44.entities, project, codeFiles);
      const saved = await base44.entities.CodeProject.update(project.id, { code_files: codeFiles });
      setActiveCodeProject((current) => current?.id === project.id ? { ...current, ...saved, code_files: codeFiles } : current);
      return true;
    } catch (error) {
      setCodeMessages((current) => [...current, {
        role: "error",
        text: error?.message || "Unable to save this file. Your editor contents are still open; try saving again.",
        timestamp: new Date().toISOString(),
      }]);
      return false;
    }
  }, [activeCodeProject, busy, codeFiles, setActiveCodeProject, setCodeMessages]);

  const flushBuilderFiles = useCallback(async () => {
    const project = activeProject;
    if (!project?.id || !isLocalWorkspaceProject(project) || busy) return false;
    try {
      await saveCodeProjectFiles(base44.entities, project, codeFiles);
      const saved = await base44.entities.CodeProject.update(project.id, { code_files: codeFiles });
      setActiveProject((current) => current?.id === project.id ? { ...current, ...saved, code_files: codeFiles } : current);
      return true;
    } catch (error) {
      setMessages((current) => [...current, {
        role: "error",
        text: error?.message || "Unable to save this local project file.",
        timestamp: new Date().toISOString(),
      }]);
      return false;
    }
  }, [activeProject, busy, codeFiles]);

  // Both legacy views are projections of one canonical, account-scoped
  // collection. Their update adapters preserve existing callbacks while
  // migration of the active workspace and agent is completed.
  const projects = useMemo(
    () => allProjects.filter((project) => getProjectMode(project) !== "code"),
    [allProjects]
  );
  const codeProjects = useMemo(
    () => allProjects.filter((project) => getProjectMode(project) === "code"),
    [allProjects]
  );
  const loadingCodeProjects = loadingProjects;
  const setProjects = useCallback(
    (update) => setAllProjects((current) => updateProjectCollection(current, "builder", update)),
    []
  );
  const setCodeProjects = useCallback(
    (update) => setAllProjects((current) => updateProjectCollection(current, "code", update)),
    []
  );
  const unifiedProjects = useMemo(() => sortCodeProjects(allProjects), [allProjects]);

  // Called by the orchestration flow when a connector permission is needed.
  // Shows the popup and returns a Promise that resolves when the user decides.
  const requestPermission = (req) => {
    setPermissionRequest(req);
    return new Promise((resolve) => { permissionResolver.current = resolve; });
  };

  const resolvePermission = (decision) => {
    setPermissionRequest(null);
    if (permissionResolver.current) {
      permissionResolver.current(decision);
      permissionResolver.current = null;
    }
  };

  useEffect(() => {
    const current = activeProject;
    if (!current?.id) return;
    const timer = setTimeout(() => {
      base44.entities.CodeProject.update(current.id, { source_settings: sourceSelection })
        .catch(() => {});
    }, 300);
    return () => clearTimeout(timer);
  }, [sourceSelection, activeProject?.id]);

// Load connections and projects on mount
  useEffect(() => {
    loadConnections();
    loadUnifiedProjects();
  }, []);

  // Persist edits made directly in the lightweight Code workspace.
  useEffect(() => {
    const projectId = activeCodeProject?.id;
    if (mode !== "code" || !projectId || activeCodeProject?.repo_full_name || !codeFiles.length) return;
    const timer = setTimeout(() => {
      saveCodeProjectFiles(base44.entities, activeCodeProject, codeFiles)
        .then(() => base44.entities.CodeProject.update(projectId, { code_files: codeFiles }))
        .catch((error) => console.warn("[codeMode] Code files could not be saved:", error?.message || error));
    }, 450);
    return () => clearTimeout(timer);
  }, [codeFiles, mode, activeCodeProject, setCodeMessages]);

  // Persist builder conversation checkpoints while work is running, not only when the
  // browser request finishes. The cleanup prevents a previous project's messages from
  // being written into the newly selected project.
  useEffect(() => {
    const projectId = activeProject?.id;
    if (!projectId || !messages.length) return;
    const snapshot = messages.slice(-80);
    const timer = setTimeout(() => {
      base44.entities.CodeProject.update(projectId, { messages: snapshot })
        .catch((error) => console.warn("[codeBuilder] Conversation checkpoint could not be saved:", error?.message || error));
    }, 350);
    return () => clearTimeout(timer);
  }, [messages, activeProject?.id]);

  const loadConnections = async () => {
    try {
      const res = await base44.functions.invoke("codeBuilder", { action: "get_state" });
      const next = { ...(res.data?.connections || {}), connected_connectors: res.data?.connected_connectors || [] };
      setConnections(next);
      setSelectedHosting((current) => {
        if (next[current]) return current;
        if (next.cloudflare) return "cloudflare";
        return current;
      });
      return next;
    } catch { setConnections({ connected_connectors: [] }); return { connected_connectors: [] }; }
  };

  const refreshBuilderProject = async () => {
    const refreshedConnections = await loadConnections();
    const projectId = activeProject?.id;
    if (!projectId) return;
    try {
      const full = await base44.entities.CodeProject.get(projectId);
      setActiveProject(full);
      setSourceSelection(full.source_settings && typeof full.source_settings === "object" ? full.source_settings : {});
      setSourceContext(""); setReferenceUrls([]);
      setBuilderConnectors(new Set((Array.isArray(full.active_connectors) ? full.active_connectors : []).filter((id) => (refreshedConnections?.connected_connectors || []).some((item) => item.id === id && item.provider_id === "supabase"))));
      setSupabaseRequested((Array.isArray(full.active_connectors) ? full.active_connectors : []).some((id) => (refreshedConnections?.connected_connectors || []).some((item) => item.id === id && item.provider_id === "supabase")));
      setPreviewUrl(full.deployment_url || null);
      setDeployStatus(full.deploy_status || null);
      setSelectedHosting("cloudflare");
    } catch {}
  };

  // One authenticated backend query now feeds both legacy workspace adapters.
  // The mode field is retained only to open old projects in their compatible
  // editor until the shared agent/runtime migration is complete.
  const loadUnifiedProjects = async () => {
    if (projectLoadPromiseRef.current) return projectLoadPromiseRef.current;
    setLoadingProjects(true);
    const pending = (async () => {
      try {
        const res = await base44.functions.invoke("codeBuilder", { action: "list_projects", mode: "all" });
        const all = sortCodeProjects(res.data?.projects || []);
        setAllProjects(all);
        return all;
      } catch {
        setAllProjects([]);
        return [];
      } finally {
        setLoadingProjects(false);
      }
    })();
    projectLoadPromiseRef.current = pending;
    try {
      return await pending;
    } finally {
      if (projectLoadPromiseRef.current === pending) projectLoadPromiseRef.current = null;
    }
  };

  // Compatibility aliases keep existing save/publish callbacks on the same
  // canonical project loader while the remaining mode-specific views are migrated.
  const loadProjects = loadUnifiedProjects;
  const loadCodeProjects = loadUnifiedProjects;

  const renameProject = async (project, title, projectMode) => {
    if (!project?.id || !title?.trim()) throw new Error("Enter a project name.");
    await base44.entities.CodeProject.update(project.id, { title: title.trim() });
    if (projectMode === "code") {
      setCodeProjects((current) => current.map((item) => item.id === project.id ? { ...item, title: title.trim() } : item));
      setActiveCodeProject((current) => current?.id === project.id ? { ...current, title: title.trim() } : current);
    } else {
      setProjects((current) => current.map((item) => item.id === project.id ? { ...item, title: title.trim() } : item));
      setActiveProject((current) => current?.id === project.id ? { ...current, title: title.trim() } : current);
    }
  };

  const deleteProject = async (project, projectMode) => {
    if (!project?.id) throw new Error("Project not found.");
    projectSelectionRef.current++;
    await base44.entities.CodeProject.delete(project.id);
    if (projectMode === "code") {
      setCodeProjects((current) => current.filter((item) => item.id !== project.id));
      if (activeCodeProject?.id === project.id) void newProject({ skipSave: true });
    } else {
      setProjects((current) => current.filter((item) => item.id !== project.id));
      if (activeProject?.id === project.id) void newProject({ skipSave: true });
    }
  };


  const selectCodeProject = async (proj) => {
    if (activeProject?.id === proj.id) return;
    const selectionId = ++projectSelectionRef.current;
    const previousProject = activeProject;
    if (previousProject?.id && isLocalWorkspaceProject(previousProject)) {
      try {
        await saveCodeProjectFiles(base44.entities, previousProject, codeFiles);
        await base44.entities.CodeProject.update(previousProject.id, { code_files: codeFiles });
      } catch (error) {
        if (projectSelectionRef.current === selectionId) {
          setCodeMessages((current) => [...current, {
            role: "error",
            text: error?.message || "Unable to save the current workspace before switching projects.",
            timestamp: new Date().toISOString(),
          }]);
        }
        return;
      }
    }
    if (projectSelectionRef.current !== selectionId) return;
    runRef.current++;
    codeRunRef.current++;
    runActiveRef.current = false;
    setBusy(false);
    stopRef.current = false;
    setCodeFiles([]);
    setActiveFile(null);
    setInput("");
    setSourceContext("");
    setReferenceUrls([]);
    setBuilderConnectors(new Set());
    setSupabaseRequested(false);
    try {
      const refreshedConnections = await loadConnections();
      if (projectSelectionRef.current !== selectionId) return;
      const full = await base44.entities.CodeProject.get(proj.id);
      if (projectSelectionRef.current !== selectionId) return;
      setActiveCodeProject(full);
      const availableConnectorIds = new Set((refreshedConnections?.connected_connectors || []).map((item) => item.id));
      const selectedConnectors = (Array.isArray(full.active_connectors) ? full.active_connectors : [])
        .filter((id) => availableConnectorIds.has(id));
      setActiveConnectors(new Set(selectedConnectors));
      setCodeLanguage(full.source_settings?.__code_language || "auto");
      setSourceSelection(full.source_settings && typeof full.source_settings === "object" ? full.source_settings : {});
      const files = await loadCodeProjectFiles(base44.entities, full, Array.isArray(full.code_files) ? full.code_files : []);
      if (projectSelectionRef.current !== selectionId) return;
      setCodeFiles(files);
      setCodeMessages(Array.isArray(full.messages) ? full.messages : []);
      setActiveFile(files[0]?.path || null);
      setCodeView("code");
      setCodeWorkspaceTab("editor");
    } catch (error) {
      if (projectSelectionRef.current !== selectionId) return;
      setActiveCodeProject(proj);
      setActiveConnectors(new Set());
      setCodeFiles([]);
      setCodeMessages((current) => [...current, {
        role: "error",
        text: error?.message || "Unable to load this workspace's saved files.",
        timestamp: new Date().toISOString(),
      }]);
    }
    setPreviewUrl(null);
    setDeployStatus(null);
    setMobileTab("chat");
  };

  const selectProject = async (proj) => {
    if (activeProject?.id === proj.id) return;
    const selectionId = ++projectSelectionRef.current;
    const previousProject = activeProject;
    if (previousProject?.id && isLocalWorkspaceProject(previousProject)) {
      try {
        await saveCodeProjectFiles(base44.entities, previousProject, codeFiles);
        await base44.entities.CodeProject.update(previousProject.id, { code_files: codeFiles });
      } catch (error) {
        if (projectSelectionRef.current === selectionId) {
          setCodeMessages((current) => [...current, {
            role: "error",
            text: error?.message || "Unable to save the current workspace before switching projects.",
            timestamp: new Date().toISOString(),
          }]);
        }
        return;
      }
    }
    if (projectSelectionRef.current !== selectionId) return;
    runRef.current++;
    codeRunRef.current++;
    runActiveRef.current = false;
    setBusy(false);
    stopRef.current = false;
    setCodeFiles([]);
    setActiveFile(null);
    setInput("");
    setSourceContext("");
    setReferenceUrls([]);
    setActiveConnectors(new Set());
    const refreshedConnections = await loadConnections();
    if (projectSelectionRef.current !== selectionId) return;
    try {
      const full = await base44.entities.CodeProject.get(proj.id);
      if (projectSelectionRef.current !== selectionId) return;
      setActiveProject(full);
      setSourceSelection(full.source_settings && typeof full.source_settings === "object" ? full.source_settings : {});
      const localFiles = isLocalWorkspaceProject(full)
        ? await loadCodeProjectFiles(base44.entities, full, Array.isArray(full.code_files) ? full.code_files : [])
        : [];
      if (projectSelectionRef.current !== selectionId) return;
      setCodeFiles(localFiles);
      setActiveFile(localFiles[0]?.path || null);
      const supabaseId = (refreshedConnections?.connected_connectors || []).find((item) => item.provider_id === "supabase")?.id;
      const selectedSupabase = !!(supabaseId && (full.active_connectors || []).includes(supabaseId));
      setBuilderConnectors(new Set(selectedSupabase ? [supabaseId] : []));
      setSupabaseRequested(selectedSupabase);
      syncMessages(full.messages || []);
      setPreviewUrl(full.deployment_url || null);
      setDeployStatus(full.deploy_status || null);
      setSelectedHosting("cloudflare");
    } catch {
      if (projectSelectionRef.current !== selectionId) return;
      setActiveProject(proj);
      setSourceSelection(proj.source_settings && typeof proj.source_settings === "object" ? proj.source_settings : {});
      const supabaseId = (refreshedConnections?.connected_connectors || []).find((item) => item.provider_id === "supabase")?.id;
      const selectedSupabase = !!(supabaseId && (proj.active_connectors || []).includes(supabaseId));
      setBuilderConnectors(new Set(selectedSupabase ? [supabaseId] : []));
      setSupabaseRequested(selectedSupabase);
      syncMessages([]);
      setPreviewUrl(proj.deployment_url || null);
    }
    setMobileTab("chat");
  };

  const selectUnifiedProject = async (project) => {
    if (!project?.id) return;
    const nextMode = getProjectMode(project);
    const nextHash = nextMode === "builder" ? "#VIBE" : "";
    window.history.replaceState(null, "", window.location.pathname + window.location.search + nextHash);
    if (nextMode === "code") await selectCodeProject(project);
    else await selectProject(project);
  };

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const requestedId = params.get("project");
    if (!requestedId || loadingProjects || loadingCodeProjects) return;
    const project = unifiedProjects.find((item) => item.id === requestedId);
    if (!project) return;
    if (activeProject?.id !== requestedId) void selectUnifiedProject(project);
  }, [location.search, unifiedProjects, loadingProjects, loadingCodeProjects, activeProject?.id]);

  const importCodeProject = async (codeProject) => {
    if (!codeProject?.repo_full_name) return;
    const existing = projects.find((project) => isSameProjectIdentity(project, codeProject));
    if (existing) {
      await selectProject(existing);
      pendingImportedBuildRef.current = true;
      return;
    }
    try {
      const imported = await base44.entities.CodeProject.create({
        title: codeProject.title || codeProject.repo_name || codeProject.repo_full_name.split("/").pop(),
        description: codeProject.description || `Imported from Code workspace: ${codeProject.title || codeProject.repo_full_name}`,
        mode: "builder",
        status: "idle",
        repo_name: codeProject.repo_name || codeProject.repo_full_name.split("/").pop(),
        repo_full_name: codeProject.repo_full_name,
        repo_url: codeProject.repo_url || `https://github.com/${codeProject.repo_full_name}`,
        branch: codeProject.branch || "main",
        framework: codeProject.framework || "",
        hosting_provider: selectedHosting,
        github_connection_id: connections?.github?.id || "",
        hosting_connection_id: connections?.[selectedHosting]?.id || "",
      });
      setActiveProject(imported);
      pendingImportedBuildRef.current = true;
      setSourceSelection({});
      setSourceContext("");
      setReferenceUrls([]);
      syncMessages([]);
      setPreviewUrl(null);
      setDeployStatus(null);
      setSelectedHosting("cloudflare");
      setProjects((current) => [imported, ...current.filter((item) => item.id !== imported.id)]);
      loadProjects();
    } catch (error) {
      addMessage("error", error?.message || "Could not use this Code project.", "import_code_project");
    }
  };

  const startImportedCodeBuild = async (providerId, connectionsSnapshot = connections) => {
    if (!pendingImportedBuildRef.current || importedBuildStartingRef.current || busy || !activeProject?.id) return;
    const hostingConnection = connectionsSnapshot?.[providerId];
    if (!hostingConnection) return;
    pendingImportedBuildRef.current = false;
    importedBuildStartingRef.current = true;
    setSelectedHosting(providerId);
    const projectId = activeProject.id;
    const isCurrent = startRun();
    if (!isCurrent) {
      importedBuildStartingRef.current = false;
      pendingImportedBuildRef.current = true;
      return;
    }
    const providerName = "Cloudflare Pages";
    try {
      // Reset through the backend so a previous provider's site identity cannot be
      // mistaken for the selected provider's deployment.
      await codeBuilder("switch_hosting", { project_id: projectId, provider: providerId });
      const hostingUpdate = { hosting_provider: providerId, hosting_connection_id: hostingConnection.id || "", status: "planning", deploy_status: "building", error_message: "" };
      const updated = await base44.entities.CodeProject.update(projectId, hostingUpdate);
      setActiveProject((current) => current?.id === projectId ? { ...current, ...updated, ...hostingUpdate } : current);
      addMessage("progress", `Connecting your existing GitHub repository to ${providerName}…`, "deploy");
      const liveUrl = await deployExistingRepository({
        projectId,
        log: (...args) => isCurrent() && addMessage(...args),
        stopped: () => stopRef.current || !isCurrent(),
        onProject: (project) => isCurrent() && setActiveProject(project),
      });
      if (!isCurrent()) return;
      if (liveUrl) {
        setPreviewUrl(liveUrl);
        setDeployStatus("published");
        addMessage("assistant", `Your existing site is live at ${liveUrl}. The original GitHub repository was deployed without replacing its files.`);
        setMobileTab("preview");
      } else {
        pendingImportedBuildRef.current = true;
        addMessage("progress", `The repository and ${providerName} connection are saved. The provider has not reported the deployment yet; select the hosting provider again to check its status.`, "resume");
      }
    } catch (error) {
      await handleFailure(error, projectId, isCurrent);
      pendingImportedBuildRef.current = true;
    } finally {
      importedBuildStartingRef.current = false;
      await finishRun(projectId, isCurrent);
    }
  };

  const handleSelectHosting = (providerId) => {
    setSelectedHosting(providerId);
    if (pendingImportedBuildRef.current && connections?.[providerId]) void startImportedCodeBuild(providerId, connections);
  };

  const handleBuilderConnected = async () => {
    const next = await loadConnections();
    if (pendingImportedBuildRef.current && next?.[selectedHosting]) void startImportedCodeBuild(selectedHosting, next);
  };

  const newProject = async ({ skipSave = false } = {}) => {
    const previousProject = activeProject;
    if (!skipSave && previousProject?.id && isLocalWorkspaceProject(previousProject)) {
      try {
        await saveCodeProjectFiles(base44.entities, previousProject, codeFiles);
        await base44.entities.CodeProject.update(previousProject.id, { code_files: codeFiles });
      } catch (error) {
        setCodeMessages((current) => [...current, {
          role: "error",
          text: error?.message || "Unable to save the current workspace before creating another.",
          timestamp: new Date().toISOString(),
        }]);
        return false;
      }
    }
    pendingImportedBuildRef.current = false;
    importedBuildStartingRef.current = false;
    projectSelectionRef.current++;
    runRef.current++;
    codeRunRef.current++;
    runActiveRef.current = false;
    setBusy(false);
    setActiveProject(null);
    setCodeFiles([]);
    setCodeLanguage("auto");
    setActiveConnectors(new Set());
    setBuilderConnectors(new Set());
    setSupabaseRequested(false);
    setRepoRefreshKey(0);
    setActiveFile(null);
    setCodeView("code");
    setCodeWorkspaceTab("editor");
    setCodeMessages([]);
    setSourceSelection({});
    setSourceContext("");
    setReferenceUrls([]);
    setBuilderConnectors(new Set());
    syncMessages([]);
    setPreviewUrl(null);
    setDeployStatus(null);
    setInput("");
    setMobileTab("chat");
    return true;
  };

  const newLocalWorkspace = async () => {
    const prepared = await newProject();
    if (!prepared) return;
    const selectionId = projectSelectionRef.current;
    try {
      const created = await base44.entities.CodeProject.create({
        title: "Untitled project",
        description: "A new HUDBY project workspace.",
        mode: "builder",
        hosting_provider: "local",
        status: "idle",
        code_files: [],
        messages: [],
        source_settings: { __code_language: "auto" },
      });
      setAllProjects((current) => sortCodeProjects([created, ...current.filter((item) => item.id !== created.id)]));
      if (projectSelectionRef.current === selectionId) {
        // Every new workspace starts on the High coding tier, regardless of
        // the previous project's explicit tier choice.
        setCostTier("high");
        setCostTierExplicit(false);
        setActiveProject(created);
        setCodeFiles([]);
        setCodeMessages([]);
        setCodeWorkspaceTab("editor");
        setCodeView("code");
      }
    } catch (error) {
      if (projectSelectionRef.current === selectionId) {
        setCodeMessages((current) => [...current, {
          role: "error",
          text: error?.message || "Unable to create a local workspace.",
          timestamp: new Date().toISOString(),
        }]);
      }
    }
  };

  const addMessage = useCallback((role, text, type, file_path) => {
    const msg = { role, text, type, file_path, timestamp: new Date().toISOString() };
    messagesRef.current = [...messagesRef.current, msg];
    setMessages(prev => [...prev, msg]);
  }, []);

  const syncMessages = (msgs) => {
    messagesRef.current = msgs;
    setMessages(msgs);
  };

  const persistMessages = async (projectId) => {
    if (!projectId) return;
    try {
      await base44.entities.CodeProject.update(projectId, { messages: messagesRef.current.slice(-80) });
    } catch {}
  };

  // ─── Run helpers ───
  const startRun = () => {
    if (runActiveRef.current) return null;
    runActiveRef.current = true;
    const runId = ++runRef.current;
    setBusy(true);
    stopRef.current = false;
    return () => runRef.current === runId;
  };

  // Runs the orchestration and shows its outcome. Errors bubble up to the caller.
  const runOrchestration = async ({ projectId, message = "", isNew = false, resume = false, isCurrent, requestId = "", activeConnectors = builderConnectors }) => {
    const result = await orchestrate({
      projectId,
      message,
      isNew,
      resume,
      model,
      costTier,
      costTierExplicit,
      activeConnectors,
      botId: botContext?.id,
      requestId,
      log: (...args) => isCurrent() && addMessage(...args),
      stopped: () => stopRef.current || !isCurrent(),
      onProject: (p) => isCurrent() && setActiveProject(p),
      onPermissionRequest: requestPermission,
    });
    if (!isCurrent()) return;

    // If the AI just answered without code changes
    if (result?.noChanges) {
      addMessage("assistant", result.reply);
      return;
    }

    if (result?.local && result.completed) {
      const updated = await base44.entities.CodeProject.get(projectId);
      const files = await loadCodeProjectFiles(base44.entities, updated, Array.isArray(updated.code_files) ? updated.code_files : []);
      if (!isCurrent()) return;
      setActiveProject(updated);
      setCodeFiles(files);
      setActiveFile(files[0]?.path || null);
      setCodeWorkspaceTab("preview");
      setMobileTab("preview");
      addMessage("assistant", "Your project is saved in your private HUDBY workspace. Open Preview to run it in your browser; GitHub and hosting are optional.");
      return;
    }

    if (typeof result === "string") {
      setPreviewUrl(result);
      setDeployStatus("published");
      addMessage("assistant", `Your site is live at ${result}. Ask for any change and I'll inspect the repo, update the code, and redeploy.`);
      setMobileTab("preview");
    } else if (stopRef.current) {
      addMessage("progress", "Build paused. Click Continue to pick up where it left off.", "resume");
    }
  };

  // Everything already committed is kept — the Continue button resumes from the next unfinished step.
  const handleFailure = async (err, projectId, isCurrent) => {
    if (!isCurrent()) return;
    const message = String(err?.message || "Something went wrong.");
    const resumable = ["builder_continue", "output_limit", "timeout", "request_timeout", "user_concurrency", "openrouter_free_queue_timeout", "ai_busy"].includes(err?.code) ||
      Number(err?.status) === 429 ||
      /earlier files are safely saved|previous completed files are saved|click continue to retry|response was too long|got cut off|output limit|timed? out|truncated|maximum number of AI requests running|another AI request is still running|processing earlier requests/i.test(message);
    if (resumable) {
      const detail = /maximum number of AI requests running|another AI request is still running|processing earlier requests|user_concurrency|openrouter_free_queue_timeout|ai_busy/i.test(message)
        ? "The AI request was temporarily queued or blocked by concurrency protection."
        : /output limit|response was too long|got cut off|timed? out|truncated|execution limit|worker_resource_limit|\b546\b/i.test(message)
          ? "The current generation reached a response or time limit."
          : "The current file needs another pass.";
      addMessage("progress", `${detail} Completed files are saved. I'll continue from the next unfinished step, finish the site, and publish it. Click Continue when you're ready.`, "resume");
      if (projectId) {
        const updated = await base44.entities.CodeProject.update(projectId, {
          status: "generating",
          error_message: "",
        }).catch(() => null);
        if (updated) setActiveProject(updated);
      }
      return;
    }
    addMessage("error", message, err.code);
    // Credit and rate-limit failures stop this request, not the already-created website.
    // Preserve the live project's deployed state so a billing pause cannot masquerade as a build failure.
    if (["insufficient_credits", "rate_limit", "github_rate_limit"].includes(err?.code) || Number(err?.status) === 402) return;
    if (projectId) {
      const updated = await base44.entities.CodeProject.update(projectId, { status: "error", error_message: message }).catch(() => null);
      if (updated) setActiveProject(updated);
    }
    if (["github_reconnect", "cloudflare_reconnect"].includes(err.code)) loadConnections();
  };

  const finishRun = async (projectId, isCurrent) => {
    if (isCurrent()) {
      if (projectId) await persistMessages(projectId);
      // Refresh the canonical workspace even after a failed/interrupted build.
      // File writes are now persisted per checkpoint, so partial progress should
      // immediately appear in the editor and be available to the browser preview.
      if (projectId) {
        try {
          const refreshed = await base44.entities.CodeProject.get(projectId);
          if (isCurrent() && isLocalWorkspaceProject(refreshed)) {
            const files = await loadCodeProjectFiles(base44.entities, refreshed, Array.isArray(refreshed.code_files) ? refreshed.code_files : []);
            if (isCurrent()) {
              setActiveProject(refreshed);
              setCodeFiles(files);
              setActiveFile((current) => current && files.some((file) => file.path === current) ? current : files[0]?.path || null);
            }
          }
        } catch (error) {
          console.warn("[Code] Could not refresh partial local workspace checkpoints:", error?.message || error);
        }
      }
      if (isCurrent()) {
        runActiveRef.current = false;
        setBusy(false);
        stopRef.current = false;
      }
    }
    loadProjects();
  };

  const saveBuilderIntegration = async (connection, config, projectOverride = activeProject) => {
    const project = projectOverride || activeProject;
    const projectId = typeof projectOverride === "string" ? projectOverride : project?.id;
    if (!connection?.id || !projectId || !config || connection.provider_id !== "supabase") return false;
    const previousConfig = project?.integration_config || {};
    // Keep the connector out of active build context until Supabase returns a verified project_ref.
    const pendingIds = new Set(project?.active_connectors || []);
    pendingIds.delete(connection.id);
    const ids = [...pendingIds];
    const pendingConfig = {
      ...previousConfig,
      [connection.id]: {
        ...(previousConfig[connection.id] || {}),
        provider_id: "supabase",
        provider_name: connection.provider_name || connection.name || "Supabase",
        mode: "create",
        resource_reference: "",
        resource_message: "Creating a dedicated Supabase project for this app.",
        resource_status: "provisioning",
        updated_at: new Date().toISOString(),
      },
    };
    setBuilderConnectors(new Set());
    setSupabaseRequested(false);
    setActiveProject((current) => current?.id === projectId ? { ...current, active_connectors: ids, integration_config: pendingConfig } : current);
    try {
      const result = await codeBuilderWithPermission("provision_project_integration", {
        project_id: projectId, connection_id: connection.id, mode: "create", resource_reference: "",
        provision_input: config.provision_input || "", model, cost_tier: costTier,
        cost_tier_explicit: costTierExplicit,
      }, requestPermission);
      const savedIds = Array.isArray(result?.active_connectors) ? result.active_connectors : ids;
      const savedConfig = result?.integration_config || pendingConfig;
      const ready = result?.status === "ready" && savedIds.includes(connection.id);
      setBuilderConnectors(new Set(ready ? [connection.id] : []));
      setSupabaseRequested(ready);
      setActiveProject((current) => current?.id === projectId ? { ...current, active_connectors: savedIds, integration_config: savedConfig } : current);
      if (result?.message) addMessage("assistant", result.message);
      return result || { status: "failed", message: "Supabase setup returned no result." };
    } catch (error) {
      const rawMessage = error?.message || "Hudby could not set up Supabase. Your saved app files are unchanged.";
      const canContinue = ["builder_continue", "output_limit", "timeout"].includes(error?.code) || /timed? out|request timeout|output limit|truncated|execution limit/i.test(rawMessage);
      const status = error?.code === "connector_permission_denied" || canContinue ? "needs_input" : "failed";
      const message = canContinue ? "Supabase setup was interrupted. Retry setup; Hudby will check the existing project before attempting creation again." : rawMessage;
      const failedConfig = { ...pendingConfig, [connection.id]: { ...pendingConfig[connection.id], resource_status: status, resource_message: message, updated_at: new Date().toISOString() } };
      await base44.entities.CodeProject.update(projectId, { active_connectors: ids, integration_config: failedConfig }).catch(() => null);
      setBuilderConnectors(new Set());
      setSupabaseRequested(false);
      setActiveProject((current) => current?.id === projectId ? { ...current, active_connectors: ids, integration_config: failedConfig } : current);
      return { status, message };
    }
  };

  const handleSupabaseConnected = async () => {
    setSupabaseRequested(false);
    const next = await loadConnections();
    const connection = (next.connected_connectors || []).find((item) => item.provider_id === "supabase");
    if (activeProject && connection) await saveBuilderIntegration({ ...connection, provider_name: connection.name }, { mode: "create" }, activeProject);
  };
  const saveSupabaseProductionConfig = async (connection, values, project = activeProject) => {
    if (!connection?.id || connection.provider_id !== "supabase" || !project?.id) return false;
    const url = String(values?.production_project_url || "").trim().replace(/\/$/, "");
    const key = String(values?.production_publishable_key || "").trim();
    const validUrl = /^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(url);
    let validKey = /^sb_publishable_[a-z0-9_-]{12,}$/i.test(key);
    if (!validKey && key.split(".").length === 3 && key.startsWith("eyJ")) {
      try {
        const encoded = key.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
        const payload = JSON.parse(atob(encoded.padEnd(Math.ceil(encoded.length / 4) * 4, "=")));
        validKey = payload?.role === "anon";
      } catch { validKey = false; }
    }
    if (!validUrl || !validKey) return false;
    const existing = project.integration_config || {};
    const nextConfig = {
      ...existing,
      [connection.id]: {
        ...(existing[connection.id] || {}),
        provider_id: "supabase",
        production_project_url: url,
        production_publishable_key: key,
        production_project_ref: url.replace(/^https:\/\//i, "").split(".")[0],
        production_configured_at: new Date().toISOString(),
      },
    };
    try {
      await base44.entities.CodeProject.update(project.id, { integration_config: nextConfig });
      setActiveProject((current) => current?.id === project.id ? { ...current, integration_config: nextConfig } : current);
      addMessage("assistant", "Production Supabase settings saved. The next build can use this separate project for visitor-facing app traffic. Apply the migration files under supabase/migrations and deploy the Supabase Edge Functions to the production project before sending live traffic; MCP remains connected only to the development project.");
      return true;
    } catch (error) {
      addMessage("error", error?.message || "Could not save production Supabase settings. No project files were changed.");
      return false;
    }
  };
  // ─── Main build flow ───
  // New project: plan → create record → pipeline. Existing project: the pipeline inspects the repo,
  // plans the task, writes the files one by one, reviews, and deploys.
  const handlePlanSend = async () => {
    const prompt = input.trim();
    if (!prompt || busy) return;
    const previousHistory = messagesRef.current.filter((message) => message.role === "user" || message.role === "assistant").slice(-12);
    const isCurrent = startRun();
    if (!isCurrent) return;
    setInput("");
    addMessage("user", prompt);
    try {
      const result = await codeBuilder("plan_chat", { project_id: activeProject?.id, message: sourceContext ? prompt + "\n\nSelected sources:\n" + sourceContext : prompt, history: previousHistory, model, cost_tier: costTier,
        cost_tier_explicit: costTierExplicit, bot_id: botContext?.id });
      if (!isCurrent() || stopRef.current) return;
      addMessage("assistant", result?.reply || "Let us work through the next part of the plan.");
    } catch (error) {
      if (isCurrent() && !stopRef.current) addMessage("error", error?.message || "Plan chat is temporarily unavailable. No project files were changed.", error?.code);
    } finally {
      await finishRun(activeProject?.id, isCurrent);
    }
  };
  const handleSend = async () => {
    const prompt = input.trim();
    if (!prompt || busy) return;
    // New builds and existing local workspaces run entirely inside HUDBY.
    // Only legacy repository-backed projects require their connected GitHub/hosting integrations.
    const requiresConnectedIntegrations = Boolean(activeProject && !isLocalWorkspaceProject(activeProject));
    if (requiresConnectedIntegrations && !connections?.github) {
      addMessage("error", "Reconnect GitHub to continue editing this repository-backed project.", "needs_github");
      return;
    }
    const hostingConn = connections?.[selectedHosting];
    if (requiresConnectedIntegrations && !hostingConn) {
      addMessage("error", `Connect the selected hosting provider to continue this repository-backed project.`, "needs_hosting");
      return;
    }

    const priorMessages = messagesRef.current.filter((message) => message.role === "user" || message.role === "assistant").slice(-12);
    if (priorMessages[priorMessages.length - 1]?.role === "user" && priorMessages[priorMessages.length - 1]?.text === prompt) priorMessages.pop();
    const planningHistory = priorMessages.map((message) => message.role + ": " + String(message.text || "").slice(0, 1200)).join("\n");
    const promptWithPlan = planningHistory ? "Planning discussion so far:\n" + planningHistory + "\n\nBuild this request:\n" + prompt : prompt;
    const fullPrompt = [promptWithPlan, referenceUrls.length ? "Reference links (selected by the user — use as context for this build): " + referenceUrls.join(", ") : "", sourceContext ? "Selected source material (use as primary context when relevant):\n\n" + sourceContext : ""].filter(Boolean).join("\n\n");

    const isCurrent = startRun();
    if (!isCurrent) return;
    const requestId = globalThis.crypto?.randomUUID?.() || `req-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    setInput("");
    addMessage("user", prompt);

    let projectId = activeProject?.id;
    const isNew = !projectId;
    try {
      if (isNew) {
        addMessage("progress", "Planning your application...", "plan");
        const supabaseConnection = (connections?.connected_connectors || []).find((item) => item.provider_id === "supabase");
        const initialConnectorIds = supabaseRequested && supabaseConnection ? [supabaseConnection.id] : [];
        const { plan, connector_documentation } = await codeBuilderWithPermission("plan", { prompt: fullPrompt, model, cost_tier: costTier,
        cost_tier_explicit: costTierExplicit, request_id: requestId, active_connectors: initialConnectorIds, bot_id: botContext?.id }, requestPermission);
        if (!isCurrent()) return;
        if (!plan?.is_build_request || !plan.files?.length) {
          addMessage("assistant", plan?.reply || "Tell me what you'd like to build — for example a landing page, a portfolio, or a small web app.");
          return;
        }
        addMessage("assistant", plan.summary || `I'll build ${plan.project_name}.`);
        const created = await base44.entities.CodeProject.create({
          title: plan.project_name || "Untitled",
          source_settings: { ...sourceSelection, __execution_mode: "local" },
          description: prompt,
          status: "planning",
          mode: "builder",
          framework: plan.framework || "",
          build_command: plan.build_command || "",
          output_dir: plan.output_dir || "",
          repo_name: plan.repo_name,
          branch: "main",
          hosting_provider: "local",
          plan,
          connector_documentation: connector_documentation || '',
          active_connectors: initialConnectorIds,
          integration_config: Object.fromEntries(initialConnectorIds.map((id) => [id, {
            provider_id: id,
            mode: "unspecified",
            resource_reference: "",
          }])),
          files: plan.files.map(f => ({ path: f.path, status: "pending" })),
          env_vars: plan.env_vars || [],
        });
        projectId = created.id;
        setActiveProject(created);
        if (initialConnectorIds.length && supabaseConnection) {
          const setup = await saveBuilderIntegration({ ...supabaseConnection, provider_name: supabaseConnection.name }, { mode: "create" }, created);
          if (setup?.status !== "ready") {
            setInput(prompt);
            return;
          }
        }
      } else if (supabaseRequested) {
        const supabaseConnection = (connections?.connected_connectors || []).find((item) => item.provider_id === "supabase");
        const currentConfig = supabaseConnection ? activeProject?.integration_config?.[supabaseConnection.id] : null;
        if (supabaseConnection && currentConfig?.resource_status !== "ready") {
          const setup = await saveBuilderIntegration({ ...supabaseConnection, provider_name: supabaseConnection.name }, { mode: "create" }, activeProject);
          if (setup?.status !== "ready") {
            setInput(prompt);
            return;
          }
        }
      }

      if (!isNew && !isLocalWorkspaceProject(activeProject) && activeProject.hosting_provider !== selectedHosting) {
        await codeBuilder("switch_hosting", { project_id: projectId, provider: selectedHosting });
        const updatedProject = await base44.entities.CodeProject.get(projectId);
        setActiveProject(updatedProject);
      }
      await persistMessages(projectId);
      const supabaseConnectionId = (connections?.connected_connectors || []).find((item) => item.provider_id === "supabase")?.id;
      const activeBuilderConnectors = supabaseConnectionId && (supabaseRequested || builderConnectors.has(supabaseConnectionId)) ? new Set([supabaseConnectionId]) : new Set();
      await runOrchestration({ projectId, message: fullPrompt, isNew, requestId, isCurrent, activeConnectors: activeBuilderConnectors });
    } catch (err) {
      await handleFailure(err, projectId, isCurrent);
    } finally {
      await finishRun(projectId, isCurrent);
    }
  };

  // Resumes the project's unfinished build from the next step that hasn't completed.
  const handleContinue = async () => {
    if (busy || !activeProject) return;
    const isCurrent = startRun();
    if (!isCurrent) return;
    const projectId = activeProject.id;
    try {
      if (!isLocalWorkspaceProject(activeProject) && activeProject.hosting_provider !== "cloudflare") {
        if (!connections?.cloudflare) throw new Error("This project used legacy Netlify hosting. Connect Cloudflare Pages to migrate it before continuing.");
        await codeBuilder("switch_hosting", { project_id: projectId, provider: "cloudflare" });
        const updatedProject = await base44.entities.CodeProject.get(projectId);
        setActiveProject(updatedProject);
      }
      await runOrchestration({ projectId, isNew: !activeProject.current_task_id, resume: true, isCurrent });
    } catch (err) {
      await handleFailure(err, projectId, isCurrent);
    } finally {
      await finishRun(projectId, isCurrent);
    }
  };

  const stop = () => { stopRef.current = true; };

  // Fetch deploy logs (if not already provided) and have the AI diagnose + fix the failure.
  const handleContinueWithLogs = async (logs) => {
    if (busy || !activeProject) return;
    const isCurrent = startRun();
    if (!isCurrent) return;
    const projectId = activeProject.id;
    try {
      if (isLocalWorkspaceProject(activeProject)) {
        addMessage("progress", "Reading browser preview diagnostics and preparing a targeted repair...", "plan");
        const diagnostics = sanitizeBuildLogs(logs, 9000);
        const message = `The local browser preview failed to compile or run. Diagnose the exact error below and make the smallest safe correction in the workspace files. Preserve the current design, routes, responsive behaviour, existing working features and Supabase integration. Do not create a GitHub repository, push code, or deploy anything. Validate the changed files and keep the project browser-compatible.

Browser preview diagnostics:
${diagnostics || "The preview reported an error but did not provide a detailed diagnostic."}`;
        await runOrchestration({
          projectId,
          message,
          isNew: false,
          requestId: globalThis.crypto?.randomUUID?.() || `preview-repair-${Date.now()}`,
          isCurrent,
        });
        return;
      }
      addMessage("progress", "Reading deploy logs and fixing the build...", "plan");
      // If logs weren't passed from the UI, fetch them here so the AI always gets them.
      let logText = logs;
      if (!logText) {
        try {
          const res = await codeBuilder("deploy_logs", { project_id: projectId });
          logText = res.logs || "";
        } catch { logText = ""; }
      }
      const logSummary = sanitizeBuildLogs(logText, 9000);
      const message = logSummary
        ? `The deployment failed. Here are the build logs:\n\n${logSummary}\n\nFix the build errors and redeploy.`
        : `The previous build failed${activeProject.error_message ? ` with: ${activeProject.error_message}` : ""}. Inspect the repository, find the bug, fix it, and redeploy.`;
      await runOrchestration({
        projectId,
        message,
        isNew: false,
        requestId: globalThis.crypto?.randomUUID?.() || `repair-${Date.now()}`,
        isCurrent,
      });
    } catch (err) {
      await handleFailure(err, projectId, isCurrent);
    } finally {
      await finishRun(projectId, isCurrent);
    }
  };

  // Restore an earlier commit: creates a revert commit on GitHub (preserving history),
  // then watches the hosting provider deploy it — same watch loop as the main pipeline.
  const handleRevert = async (commitSha, commitMessage) => {
    if (busy || !activeProject) return;
    const isCurrent = startRun();
    if (!isCurrent) return;
    const projectId = activeProject.id;
    const providerName = "Cloudflare Pages";
    try {
      if (activeProject.hosting_provider !== "cloudflare") {
        if (!connections?.cloudflare) throw new Error("This project used legacy Netlify hosting. Connect Cloudflare Pages to migrate it before restoring a commit.");
        await codeBuilder("switch_hosting", { project_id: projectId, provider: "cloudflare" });
        await codeBuilder("link_hosting", { project_id: projectId });
        const updatedProject = await base44.entities.CodeProject.get(projectId);
        setActiveProject(updatedProject);
      }
      addMessage("progress", `Restoring to: ${commitMessage?.slice(0, 60) || commitSha.slice(0, 7)}`, "plan");
      addMessage("progress", `Publishing revert — ${providerName} deploys it automatically...`, "deploy");
      let failures = 0;
      let last = "waiting";
      for (let i = 0; i < 75; i++) {
        if (stopRef.current || !isCurrent()) return;
        await new Promise((r) => setTimeout(r, 4000));
        let s;
        try {
          s = await codeBuilder("deploy_status", { project_id: projectId, commit_sha: commitSha });
          failures = 0;
        } catch (e) {
          if (++failures >= 3) throw e;
          continue;
        }
        if (s.status === "published") {
          setPreviewUrl(s.url);
          setDeployStatus("published");
          addMessage("progress", `✓ Restored and live at ${s.url}`, "deploy");
          const updated = await base44.entities.CodeProject.get(projectId);
          if (isCurrent()) setActiveProject(updated);
          setMobileTab("preview");
          return;
        }
        if (s.status === "failed") throw new Error(s.error);
        if (s.status === "building" && last !== "building") addMessage("progress", `${providerName} is building your site...`, "deploy");
        last = s.status;
      }
    } catch (err) {
      await handleFailure(err, projectId, isCurrent);
    } finally {
      await finishRun(projectId, isCurrent);
    }
  };

  // ─── Code mode (pure code, no deploy) ───
  // retry: re-runs the last prompt in place of the error instead of adding it again.
  const sendCode = async (prompt, retry = false) => {
    if (!prompt || codeBusy) return;

    const runId = ++codeRunRef.current;
    const projectAtStart = activeCodeProject;
    const filesAtStart = codeFiles;
    const sourceSettingsAtStart = sourceSelection;
    const languageAtStart = codeLanguage;
    const referencesAtStart = [...referenceUrls];
    const sourceContextAtStart = sourceContext;
    const connectorsAtStart = [...activeConnectors];
    const botIdAtStart = botContext?.id;
    const costTierAtStart = costTier;
    const costTierExplicitAtStart = costTierExplicit;
    const maxFiles = Math.max(0, Number(sourceSettingsAtStart.__code_max_files ?? projectAtStart?.source_settings?.__code_max_files ?? 0) || 0);
    const limitedPrompt = maxFiles > 0
      ? `${prompt}\n\nFILE OUTPUT LIMIT: Return no more than ${maxFiles} changed or newly created files. Prioritize the most important files and do not exceed this limit.`
      : prompt;
    const fullPrompt = referencesAtStart.length
      ? `${limitedPrompt}\n\nReference links (selected by the user — use as context): ${referencesAtStart.join(", ")}`
      : limitedPrompt;
    const isCurrentRun = () => codeRunRef.current === runId;

    setCodeBusy(true);
    let baseMessages;
    if (retry) {
      baseMessages = codeMessages[codeMessages.length - 1]?.role === "error" ? codeMessages.slice(0, -1) : codeMessages;
    } else {
      setCodeInput("");
      baseMessages = [...codeMessages, { role: "user", text: prompt, timestamp: new Date().toISOString() }];
    }
    setCodeMessages(baseMessages);

    try {
      // Save the user's request before invoking the model. A refresh or provider
      // timeout must not erase the request from an existing project.
      if (projectAtStart?.id) {
        const preflightPatch = { messages: baseMessages.slice(-80) };
        if (!projectAtStart.repo_full_name) {
          await saveCodeProjectFiles(base44.entities, projectAtStart, filesAtStart);
          preflightPatch.code_files = filesAtStart;
        }
        const savedProject = await base44.entities.CodeProject.update(projectAtStart.id, preflightPatch);
        setActiveCodeProject((current) => current?.id === projectAtStart.id
          ? { ...current, ...savedProject, ...preflightPatch }
          : current);
      }
      if (!isCurrentRun()) return;

      const res = await codeBuilder("code_chat", {
        prompt: fullPrompt,
        project_id: projectAtStart?.id,
        language: languageAtStart,
        frozen_paths: Array.isArray(sourceSettingsAtStart.__frozen_paths)
          ? sourceSettingsAtStart.__frozen_paths
          : Array.isArray(projectAtStart?.source_settings?.__frozen_paths)
            ? projectAtStart.source_settings.__frozen_paths
            : [],
        source_context: sourceContextAtStart,
        files: filesAtStart.map((file) => ({ path: file.path, content: file.content })),
        model,
        cost_tier: costTierAtStart,
        cost_tier_explicit: costTierExplicitAtStart,
        active_connectors: connectorsAtStart,
        bot_id: botIdAtStart,
      });
      if (!isCurrentRun()) return;

      const newFiles = res.files || [];
      const fileMap = new Map(filesAtStart.map((file) => [file.path, file]));
      newFiles.forEach((file) => fileMap.set(file.path, file));
      const merged = [...fileMap.values()];
      const assistantMsg = {
        role: "assistant",
        text: res.reply || "Done.",
        timestamp: new Date().toISOString(),
      };
      const updatedMessages = [...baseMessages, assistantMsg];

      // Persist the result to the project that started this request even if the
      // user has since selected another project. Only update visible editor/chat
      // state when this is still the active request.
      if (projectAtStart?.id) {
        const nextSettings = {
          ...(projectAtStart.source_settings || {}),
          ...sourceSettingsAtStart,
          __code_language: languageAtStart,
        };
        const patch = {
          messages: updatedMessages.slice(-80),
          source_settings: nextSettings,
        };
        if (!projectAtStart.repo_full_name) {
          await saveCodeProjectFiles(base44.entities, projectAtStart, merged);
          patch.code_files = merged;
        }
        if (projectAtStart.repo_full_name && res.commit_sha) patch.last_commit_sha = res.commit_sha;

        const updated = await base44.entities.CodeProject.update(projectAtStart.id, patch);
        setActiveCodeProject((current) => current?.id === projectAtStart.id
          ? { ...current, ...updated, ...patch }
          : current);
      } else {
        const title = (prompt || baseMessages.find((message) => message.role === "user")?.text || "Code project").slice(0, 40);
        const created = await base44.entities.CodeProject.create({
          title,
          mode: "code",
          status: "idle",
          code_files: merged,
          messages: updatedMessages.slice(-80),
          source_settings: { ...sourceSettingsAtStart, __code_language: languageAtStart },
        });
        await saveCodeProjectFiles(base44.entities, created, merged);
        if (isCurrentRun()) setActiveCodeProject(created);
      }

      if (isCurrentRun()) {
        setCodeFiles(merged);
        if (!activeFile && merged.length) setActiveFile(merged[0].path);
        setCodeView("code");
        setCodeMessages(updatedMessages);
        if (projectAtStart?.repo_full_name && res.commit_sha) {
          setRepoRefreshKey((value) => value + 1);
        }
      }
      void loadCodeProjects();
    } catch (error) {
      const errorMessage = {
        role: "error",
        text: error?.message || "Something went wrong.",
        code: error?.code,
        timestamp: new Date().toISOString(),
      };
      const failedMessages = [...baseMessages, errorMessage];
      if (isCurrentRun()) {
        if (projectAtStart?.id) {
          await base44.entities.CodeProject.update(projectAtStart.id, {
            messages: failedMessages.slice(-80),
          }).catch(() => {});
        }
        setCodeMessages(failedMessages);
      }
    } finally {
      if (isCurrentRun()) setCodeBusy(false);
    }
  };

  const handleCodeSend = () => sendCode(codeInput.trim());
  const retryCode = () => {
    const last = [...codeMessages].reverse().find((m) => m.role === "user");
    if (last) sendCode(last.text, true);
  };

  const handleEditFile = (path, content) => {
    if (codeBusy) return;
    setCodeFiles((prev) => prev.map((f) => (f.path === path ? { ...f, content } : f)));
  };

  const handleCreateCodeFile = (path) => {
    if (codeBusy) return false;
    const cleanPath = String(path || "").trim().replace(/\\/g, "/").replace(/^\/+/, "");
    if (!cleanPath || cleanPath.split("/").some((part) => !part || part === "." || part === "..") || codeFiles.some((file) => file.path === cleanPath)) return false;
    const next = [...codeFiles, { path: cleanPath, content: "" }];
    setCodeFiles(next);
    setActiveFile(cleanPath);
    setCodeView("code");
    return true;
  };

  const handleCodeLanguageChange = async (nextLanguage) => {
    setCodeLanguage(nextLanguage);
    setCodeView("code");
    if (activeCodeProject?.id) {
      const settings = { ...(activeCodeProject.source_settings || {}), __code_language: nextLanguage };
      setSourceSelection(settings);
      setActiveCodeProject((current) => current?.id === activeCodeProject.id ? { ...current, source_settings: settings } : current);
      await base44.entities.CodeProject.update(activeCodeProject.id, { source_settings: settings }).catch(() => {});
    }
  };

  const handleSelectCodeRepository = async (repo) => {
    if (!repo?.full_name) return;
    try {
      const settings = { ...(activeCodeProject?.source_settings || sourceSelection), __code_language: codeLanguage };
      const repoFields = {
        repo_name: repo.name || repo.full_name.split("/").pop(),
        repo_full_name: repo.full_name,
        repo_url: repo.html_url || ("https://github.com/" + repo.full_name),
        branch: repo.default_branch || "main",
        github_connection_id: connections?.github?.id || "",
        source_settings: settings,
      };
      setSourceSelection(settings);
      if (activeCodeProject?.id) {
        const updated = await base44.entities.CodeProject.update(activeCodeProject.id, repoFields);
        setActiveCodeProject((current) => current?.id === activeCodeProject.id ? { ...current, ...updated, ...repoFields } : current);
      } else {
        const created = await base44.entities.CodeProject.create({
          title: repo.name || repo.full_name.split("/").pop() || "Repository",
          mode: "code", status: "idle", code_files: [], messages: [], ...repoFields,
        });
        setActiveCodeProject(created);
        setCodeFiles([]);
        setCodeMessages([]);
        setActiveFile(null);
      }
      setRepoRefreshKey((value) => value + 1);
      loadCodeProjects();
    } catch (error) {
      setCodeMessages((current) => [...current, { role: "error", text: error?.message || "Could not connect this repository.", timestamp: new Date().toISOString() }]);
    }
  };

  const handleCodeMaxFilesChange = async (value) => {
    const nextValue = Math.max(0, Number(value) || 0);
    const settings = { ...(activeCodeProject?.source_settings || {}), ...sourceSelection, __code_max_files: nextValue };
    setSourceSelection(settings);
    setActiveCodeProject((current) => activeCodeProject?.id && current?.id === activeCodeProject.id ? { ...current, source_settings: settings } : current);
    if (activeCodeProject?.id) await base44.entities.CodeProject.update(activeCodeProject.id, { source_settings: settings }).catch(() => {});
  };

  const handleToggleFreezeAll = async (paths, lock) => {
    const settings = { ...(activeCodeProject?.source_settings || {}), ...sourceSelection, __frozen_paths: lock ? [...new Set(paths.filter(Boolean))] : [] };
    setSourceSelection(settings);
    setActiveCodeProject((current) => activeCodeProject?.id && current?.id === activeCodeProject.id ? { ...current, source_settings: settings } : current);
    if (activeCodeProject?.id) await base44.entities.CodeProject.update(activeCodeProject.id, { source_settings: settings }).catch(() => {});
  };

  const handleOnlyThisFile = async (path, paths = []) => {
    if (!path) return;
    const settings = { ...(activeCodeProject?.source_settings || {}), ...sourceSelection, __frozen_paths: [...new Set(paths.filter((item) => item && item !== path))] };
    setSourceSelection(settings);
    setActiveCodeProject((current) => activeCodeProject?.id && current?.id === activeCodeProject.id ? { ...current, source_settings: settings } : current);
    if (activeCodeProject?.id) await base44.entities.CodeProject.update(activeCodeProject.id, { source_settings: settings }).catch(() => {});
    setCodeMessages((current) => [...current, { role: "assistant", text: `Editing scope set to ${path}. The next request will only change this file.`, timestamp: new Date().toISOString() }]);
    setCodeInput(`Only modify ${path}. Do not create, edit, rename, or delete any other file.\n\n`);
  };

  const toggleFrozenPath = async (path) => {
    if (!activeCodeProject?.id || !path) return;
    const settings = { ...(activeCodeProject.source_settings || {}), ...sourceSelection };
    const frozen = new Set(Array.isArray(settings.__frozen_paths) ? settings.__frozen_paths : []);
    if (frozen.has(path)) frozen.delete(path); else frozen.add(path);
    settings.__frozen_paths = [...frozen];
    setSourceSelection(settings);
    setActiveCodeProject((current) => current?.id === activeCodeProject.id ? { ...current, source_settings: settings } : current);
    await base44.entities.CodeProject.update(activeCodeProject.id, { source_settings: settings }).catch(() => {});
  };

  const updateBuilderFileSettings = async (patch) => {
    if (!activeProject?.id) return;
    const settings = { ...(activeProject.source_settings || {}), ...sourceSelection, ...patch };
    setSourceSelection(settings);
    setActiveProject((current) => current?.id === activeProject.id ? { ...current, source_settings: settings } : current);
    await base44.entities.CodeProject.update(activeProject.id, { source_settings: settings }).catch(() => {});
  };

  const handleBuilderMaxFilesChange = (value) => updateBuilderFileSettings({ __code_max_files: Math.max(0, Number(value) || 0) });

  const handleBuilderToggleFreezeAll = (paths, lock) => updateBuilderFileSettings({ __frozen_paths: lock ? [...new Set(paths.filter(Boolean))] : [] });

  const toggleBuilderFrozenPath = async (path) => {
    if (!path || !activeProject?.id) return;
    const currentPaths = Array.isArray(activeProject.source_settings?.__frozen_paths)
      ? activeProject.source_settings.__frozen_paths
      : Array.isArray(sourceSelection.__frozen_paths) ? sourceSelection.__frozen_paths : [];
    const frozen = new Set(currentPaths);
    if (frozen.has(path)) frozen.delete(path); else frozen.add(path);
    await updateBuilderFileSettings({ __frozen_paths: [...frozen] });
  };

  const handleBuilderOnlyThisFile = async (path, paths = []) => {
    if (!path) return;
    await updateBuilderFileSettings({ __frozen_paths: [...new Set(paths.filter((item) => item && item !== path))] });
    addMessage("assistant", `Editing scope set to ${path}. The next request will only change this file.`);
    setInput(`Only modify ${path}. Do not create, edit, rename, or delete any other file.\n\n`);
  };

  return (
    <div className="hudby-code-page flex h-full min-h-0 flex-col overflow-hidden">
      {/* Unified project toolbar and connected-service controls */}
      <div className="hudby-code-toolbar hudby-border flex min-h-[52px] items-center gap-2 border-b px-3 py-2 sm:px-4">
        <CodeProjectsDropdown
          projects={unifiedProjects}
          activeProject={activeProject}
          onSelect={selectUnifiedProject}
          onNew={newLocalWorkspace}
          loading={loadingProjects || loadingCodeProjects}
          mode="all"
          onRename={renameProject}
          onDelete={deleteProject}
        />
        <div className="hidden h-6 w-px shrink-0 bg-white/10 sm:block" />
        <div className="hudby-muted hidden text-xs sm:block">Workspace</div>
        <div className="flex-1" />
        {mode === "builder" && activeProject && (
          <CodeProjectToolbar
            project={activeProject}
            githubControl={isLocalWorkspaceProject(activeProject) ? (
              connections?.github ? (
                <CodeGitHubPushButton
                  project={activeProject}
                  files={codeFiles}
                  disabled={busy}
                  onPushed={(updated) => {
                    setActiveProject((current) => current?.id === updated?.id ? { ...current, ...updated } : current);
                    loadProjects();
                  }}
                />
              ) : (
                <CodeConnectButton providerId="github" connected={false} onConnected={loadConnections} label="Push to GitHub" />
              )
            ) : null}
            supabaseControl={
              <CodeSupabaseButton
                project={activeProject}
                connections={connections?.connected_connectors || []}
                integrationConfig={activeProject?.integration_config || {}}
                enabled={supabaseRequested}
                onEnable={() => setSupabaseRequested(true)}
                onSetup={saveBuilderIntegration}
                onSaveProduction={saveSupabaseProductionConfig}
                onConnected={handleSupabaseConnected}
                disabled={busy}
              />
            }
          />
        )}
        {mode === "builder" && !activeProject && (
          <CodeSupabaseButton
            project={null}
            connections={connections?.connected_connectors || []}
            integrationConfig={{}}
            enabled={supabaseRequested}
            onEnable={() => setSupabaseRequested(true)}
            onSetup={saveBuilderIntegration}
            onSaveProduction={saveSupabaseProductionConfig}
            onConnected={handleSupabaseConnected}
            disabled={busy}
          />
        )}
        <div className="w-2" />
        {mode === "code" && (
          <>
            <CodeLanguagePicker value={codeLanguage} onChange={handleCodeLanguageChange} />
            <CodeRepositoryPicker connected={Boolean(connections?.github)} currentRepository={activeCodeProject?.repo_full_name} onSelect={handleSelectCodeRepository} onConnected={loadConnections} disabled={codeBusy || loadingProjects || loadingCodeProjects} excludeRepositories={[]} />
            {activeCodeProject && !activeCodeProject.repo_full_name && connections?.github && (
              <CodeGitHubPushButton project={activeCodeProject} files={codeFiles} disabled={codeBusy} onPushed={(updated) => {
                setActiveCodeProject((current) => current?.id === updated?.id ? { ...current, ...updated } : current);
                loadCodeProjects();
                setRepoRefreshKey((value) => value + 1);
              }} />
            )}
          </>
        )}
      </div>

      {/* One responsive workspace shell for every project. Project type selects
          the internal execution/editor adapter, never a separate page or mode UI. */}
      <div className="hudby-border flex border-b md:hidden">
        <button
          onClick={() => setMobileTab("chat")}
          className={`flex flex-1 items-center justify-center gap-2 py-2.5 text-[13px] font-medium transition-colors ${mobileTab === "chat" ? "hudby-text-bright" : "hudby-muted"}`}
          style={mobileTab === "chat" ? { borderBottom: "2px solid rgb(var(--hudby-accent-rgb))" } : undefined}
        >
          <MessageSquare size={15} /> {t("code.chat")}
        </button>
        <button
          onClick={() => setMobileTab("preview")}
          className={`flex flex-1 items-center justify-center gap-2 py-2.5 text-[13px] font-medium transition-colors ${mobileTab === "preview" ? "hudby-text-bright" : "hudby-muted"}`}
          style={mobileTab === "preview" ? { borderBottom: "2px solid rgb(var(--hudby-accent-rgb))" } : undefined}
        >
          <Eye size={15} /> {mode === "code" ? t("code.code") : t("code.preview")}
        </button>
      </div>

      <div className="hudby-code-workspace flex min-h-0 flex-1">
        <div className={`hudby-code-chat-column hudby-code-chat-mobile min-w-0 w-full shrink-0 ${mobileTab === "chat" ? "block" : "hidden"} md:block md:w-[380px] lg:w-[400px]`}>
          <CodeChatPanel
            codeMode={mode === "code"}
            activeConnectors={activeConnectors}
            onToggleConnector={toggleConnector}
            messages={messages}
            input={input}
            setInput={setInput}
            onSubmit={mode === "code" ? handleCodeSend : builderMode === "plan" ? handlePlanSend : handleSend}
            builderMode={builderMode}
            onBuilderModeChange={setBuilderMode}
            // Code chat runs as a single server-side Edge Function request and has no
            // cancellation endpoint. Do not fake a stop by clearing busy state; that
            // would permit overlapping paid generations against the same project.
            onStop={mode === "code" ? undefined : stop}
            onRetry={mode === "code" ? retryCode : isLocalWorkspaceProject(activeProject) ? handleContinue : handleContinueWithLogs}
            busy={busy}
            costTier={costTier}
            onCostTierChange={handleCostTierChange}
            botContext={botContext}
            onSelectBot={selectBot}
            onClearBot={clearBot}
            onEnabledUrlsChange={setReferenceUrls}
            onSourceContextChange={setSourceContext}
            sourceSelection={sourceSelection}
            onSourceSelectionChange={setSourceSelection}
            projects={projects}
            activeProject={activeProject}
            onSelectProject={selectProject}
            onNewProject={newLocalWorkspace}
            loadingProjects={loadingProjects}
            connections={connections}
            selectedHosting={selectedHosting}
            permissionRequest={permissionRequest}
            onApprovePermission={() => resolvePermission("approve")}
            onDenyPermission={() => resolvePermission("deny")}
            onAlwaysAllowPermission={() => resolvePermission("always_allow")}
            onContinue={handleContinue}
          />
        </div>

        <div className={`hudby-code-preview-column min-h-0 min-w-0 flex-1 overflow-hidden ${mobileTab === "preview" ? "block" : "hidden"} md:block`}>
          {mode === "code" ? (
            activeCodeProject?.repo_full_name ? (
              <div className="h-full min-h-0">
                <CodeRepoWorkspacePanel
                  key={activeCodeProject.id + ":" + repoRefreshKey}
                  project={activeCodeProject}
                  busy={codeBusy}
                  deployState={activeCodeProject.deploy_status ? { status: activeCodeProject.deploy_status, error: activeCodeProject.error_message } : null}

                  onContinueWithLogs={undefined}
                  freezeControls
                  frozenPaths={activeCodeProject.source_settings?.__frozen_paths || sourceSelection.__frozen_paths || []}
                  maxFiles={Number(activeCodeProject.source_settings?.__code_max_files ?? sourceSelection.__code_max_files ?? 0)}
                  onMaxFilesChange={handleCodeMaxFilesChange}
                  onToggleFreeze={toggleFrozenPath}
                  onToggleFreezeAll={handleToggleFreezeAll}
                  onOnlyThisFile={handleOnlyThisFile}
                  onSaveCommitted={() => setRepoRefreshKey((value) => value + 1)}
                />
              </div>
            ) : (
              <div className="flex h-full min-h-0 flex-col">
                <div className="hudby-border flex items-center justify-between gap-2 border-b px-3 py-2">
                  <div className="flex items-center gap-1 rounded-lg p-0.5" style={{ background: "rgba(var(--hudby-border-rgb),.18)" }}>
                    <button type="button" onClick={() => setCodeWorkspaceTab("editor")} className={"rounded-md px-3 py-1.5 text-[11px] font-medium transition-colors " + (codeWorkspaceTab === "editor" ? "bg-white/[.09] text-white" : "hudby-muted hover:hudby-text")}>
                      <Code2 size={12} className="mr-1.5 inline" /> Editor
                    </button>
                    <button type="button" onClick={() => setCodeWorkspaceTab("runtime")} className={"rounded-md px-3 py-1.5 text-[11px] font-medium transition-colors " + (codeWorkspaceTab === "runtime" ? "bg-white/[.09] text-white" : "hudby-muted hover:hudby-text")}>
                      <Eye size={12} className="mr-1.5 inline" /> Preview
                    </button>
                  </div>
                  <span className="hudby-muted text-[10px] tabular-nums">{codeFiles.length} {codeFiles.length === 1 ? "file" : "files"}</span>
                </div>
                <div className="min-h-0 flex-1">
                  {codeWorkspaceTab === "runtime" ? (
                    <CodeRuntimePanel
                      key={activeCodeProject?.id || "new-code-runtime"}
                      project={activeCodeProject}
                      files={codeFiles}
                      busy={codeBusy}
                      onSave={flushCodeFiles}
                    />
                  ) : (
                    <CodePlayground
                      files={codeFiles}
                      view={codeView}
                      setView={setCodeView}
                      activeFile={activeFile}
                      setActiveFile={setActiveFile}
                      onEditFile={handleEditFile}
                      onCreateFile={handleCreateCodeFile}
                      language={codeLanguage}
                      readOnly={codeBusy}
                      onSave={flushCodeFiles}
                      maxFiles={Number(activeCodeProject?.source_settings?.__code_max_files ?? sourceSelection.__code_max_files ?? 0)}
                      frozenPaths={activeCodeProject?.source_settings?.__frozen_paths || sourceSelection.__frozen_paths || []}
                      onMaxFilesChange={handleCodeMaxFilesChange}
                      onToggleFreeze={toggleFrozenPath}
                      onToggleFreezeAll={handleToggleFreezeAll}
                      onOnlyThisFile={handleOnlyThisFile}
                    />
                  )}
                </div>
              </div>
            )
          ) : (
            <CodePreviewPanel
              project={activeProject}
              busy={busy}
              deployStatus={deployStatus}
              previewUrl={previewUrl}
              onRefresh={refreshBuilderProject}
              connections={connections}
              selectedHosting={selectedHosting}
              onSelectHosting={handleSelectHosting}
              onConnected={handleBuilderConnected}
              onRevert={handleRevert}
              onContinueWithLogs={handleContinueWithLogs}
              codeProjects={codeProjects.filter((project) => Boolean(project.repo_full_name))}
              codeProjectsLoading={loadingCodeProjects}
              onSelectCodeProject={importCodeProject}
              maxFiles={Number(activeProject?.source_settings?.__code_max_files ?? sourceSelection.__code_max_files ?? 0)}
              frozenPaths={activeProject?.source_settings?.__frozen_paths || sourceSelection.__frozen_paths || []}
              onMaxFilesChange={handleBuilderMaxFilesChange}
              onToggleFreeze={toggleBuilderFrozenPath}
              onToggleFreezeAll={handleBuilderToggleFreezeAll}
              onOnlyThisFile={handleBuilderOnlyThisFile}
              localFiles={codeFiles}
              localActiveFile={activeFile}
              setLocalActiveFile={setActiveFile}
              localCodeView={codeView}
              setLocalCodeView={setCodeView}
              localLanguage={codeLanguage}
              onLocalEditFile={handleEditFile}
              onLocalCreateFile={handleCreateCodeFile}
              onLocalSave={flushBuilderFiles}
            />
          )}
        </div>
      </div>
    </div>
  );
}