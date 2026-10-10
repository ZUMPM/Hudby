import { useState, useEffect, useCallback, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { MessageSquare, Eye } from "lucide-react";
import { base44 } from "@/api/base44Client";
import CodeChatPanel from "@/components/code/CodeChatPanel";
import CodePreviewPanel from "@/components/code/CodePreviewPanel";
import CodeConnectorBar from "@/components/code/CodeConnectorBar";

export default function Code() {
  const [connections, setConnections] = useState(null);
  const [projects, setProjects] = useState([]);
  const [loadingProjects, setLoadingProjects] = useState(true);
  const [activeProject, setActiveProject] = useState(null);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [deployStatus, setDeployStatus] = useState(null);
  const [mobileTab, setMobileTab] = useState("chat");
  const [selectedHosting, setSelectedHosting] = useState("netlify");
  const stopRef = useRef(false);
  const messagesRef = useRef([]);

  // Load connections and projects on mount
  useEffect(() => {
    loadConnections();
    loadProjects();
  }, []);

  const loadConnections = async () => {
    try {
      const res = await base44.functions.invoke("codeBuilder", { action: "get_state" });
      setConnections(res.data?.connections || {});
      // Auto-select hosting provider based on what's connected
      const conns = res.data?.connections || {};
      if (conns.netlify) setSelectedHosting("netlify");
      else if (conns.aws) setSelectedHosting("aws_amplify");
    } catch { setConnections({}); }
  };

  const loadProjects = async () => {
    setLoadingProjects(true);
    try {
      const res = await base44.functions.invoke("codeBuilder", { action: "list_projects" });
      setProjects(res.data?.projects || []);
    } catch { setProjects([]); }
    finally { setLoadingProjects(false); }
  };

  const selectProject = async (proj) => {
    if (activeProject?.id === proj.id) return;
    setBusy(false); stopRef.current = true;
    try {
      const full = await base44.entities.CodeProject.get(proj.id);
      setActiveProject(full);
      syncMessages(full.messages || []);
      setPreviewUrl(full.deployment_url || null);
      setDeployStatus(full.deploy_status || null);
    } catch {
      setActiveProject(proj);
      syncMessages([]);
      setPreviewUrl(proj.deployment_url || null);
    }
    setMobileTab("chat");
  };

  const newProject = () => {
    setActiveProject(null);
    syncMessages([]);
    setPreviewUrl(null);
    setDeployStatus(null);
    setInput("");
    setMobileTab("chat");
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

  // ─── Main build flow ───
  const handleSend = async () => {
    const prompt = input.trim();
    if (!prompt || busy) return;

    // Check required connections
    if (!connections?.github) {
      addMessage("error", "Connect your GitHub account first (Connectors page) — Code needs it to create repositories.");
      return;
    }
    if (!connections?.netlify && !connections?.aws) {
      addMessage("error", "Connect a hosting provider (Netlify or AWS) first — Code needs it to deploy your app.");
      return;
    }

    setInput("");
    setBusy(true);
    stopRef.current = false;
    addMessage("user", prompt);

    const isExisting = !!activeProject?.repo_name;
    let projectId = activeProject?.id;
    let owner = "";
    let repoName = "";
    let branch = "main";
    let buildCommand = "";
    let outputDir = "";
    let framework = "";

    try {
      // ─── Step 1: Plan ───
      addMessage("progress", "Planning your application...", "plan");

      const planRes = await base44.functions.invoke("codeBuilder", {
        action: isExisting ? "chat" : "plan",
        prompt,
        project_id: isExisting ? projectId : undefined,
        hosting_provider: selectedHosting,
      });

      if (stopRef.current) return;
      const plan = planRes.data?.plan;
      if (!plan) throw new Error("Failed to generate a plan");

      addMessage("assistant", plan.summary || `I'll build a ${plan.framework || "web app"} with ${plan.files?.length || 0} files.`);

      if (!isExisting) {
        // ─── Step 2: Create project entity ───
        const created = await base44.entities.CodeProject.create({
          title: plan.project_name || "Untitled",
          description: prompt,
          status: "planning",
          framework: plan.framework || "",
          build_command: plan.build_command || "npm run build",
          output_dir: plan.output_dir || "dist",
          repo_name: plan.repo_name || plan.project_name?.toLowerCase().replace(/\s+/g, "-").slice(0, 40),
          branch: "main",
          hosting_provider: selectedHosting,
          plan: plan,
          files: (plan.files || []).map(f => ({ path: f.path, status: "pending" })),
          env_vars: plan.env_vars || [],
          github_connection_id: connections.github?.id,
          hosting_connection_id: (selectedHosting === "netlify" ? connections.netlify?.id : connections.aws?.id),
        });
        projectId = created.id;
        repoName = created.repo_name;
        buildCommand = created.build_command;
        outputDir = created.output_dir;
        framework = created.framework;
        setActiveProject(created);
      } else {
        repoName = activeProject.repo_name;
        buildCommand = activeProject.build_command;
        outputDir = activeProject.output_dir;
        framework = activeProject.framework;
        owner = activeProject.repo_full_name?.split("/")[0] || "";
        branch = activeProject.branch || "main";
      }

      await persistMessages(projectId);

      const filesToBuild = plan.files || [];
      if (filesToBuild.length === 0) {
        addMessage("error", "The plan didn't include any files to generate.");
        return;
      }

      // ─── Step 3: Create repo (new projects only) ───
      if (!isExisting) {
        await base44.entities.CodeProject.update(projectId, { status: "repo_created" });
        addMessage("progress", "Creating GitHub repository...", "repo");

        const repoRes = await base44.functions.invoke("codeBuilder", {
          action: "create_repo",
          repo_name: repoName,
          description: plan.description || prompt.slice(0, 200),
          github_connection_id: connections.github.id,
        });

        if (stopRef.current) return;
        if (repoRes.data?.error) throw new Error(repoRes.data.error);

        owner = repoRes.data.owner || "";
        const repoUrl = repoRes.data.repo_url || "";
        const repoFullName = repoRes.data.repo_full_name || "";

        await base44.entities.CodeProject.update(projectId, {
          repo_url: repoUrl,
          repo_full_name: repoFullName,
        });

        addMessage("progress", `✓ Repository created: ${repoFullName || repoName}`, "repo");
        await persistMessages(projectId);
      }

      // ─── Step 4: Generate and push files (batched) ───
      await base44.entities.CodeProject.update(projectId, { status: "generating" });

      const batchSize = 4;
      let pushedCount = 0;
      let failedCount = 0;

      for (let i = 0; i < filesToBuild.length; i += batchSize) {
        if (stopRef.current) return;

        const batch = filesToBuild.slice(i, i + batchSize);
        const batchNum = Math.floor(i / batchSize) + 1;
        const totalBatches = Math.ceil(filesToBuild.length / batchSize);
        addMessage("progress", `Generating files ${i + 1}-${Math.min(i + batchSize, filesToBuild.length)} of ${filesToBuild.length}...`, "file");

        const genRes = await base44.functions.invoke("codeBuilder", {
          action: "generate_and_push",
          project_id: projectId,
          files_to_generate: batch,
          github_connection_id: connections.github.id,
          repo_name: repoName,
          branch,
          owner,
        });

        if (stopRef.current) return;
        if (genRes.data?.error) throw new Error(genRes.data.error);

        const pushedFiles = genRes.data?.files || [];
        for (const f of pushedFiles) {
          if (f.status === "pushed") {
            pushedCount++;
            addMessage("progress", `✓ ${f.path}`, "file", f.path);
          } else {
            failedCount++;
            addMessage("progress", `✗ ${f.path}: ${f.error || "failed"}`, "file", f.path);
          }
        }
      }

      addMessage("progress", `✓ ${pushedCount} files committed to GitHub${failedCount > 0 ? ` (${failedCount} failed)` : ""}`, "file");
      await persistMessages(projectId);

      // ─── Step 5: Deploy ───
      if (stopRef.current) return;
      await base44.entities.CodeProject.update(projectId, { status: "deploying" });
      addMessage("progress", "Deploying to " + (selectedHosting === "netlify" ? "Netlify" : "AWS Amplify") + "...", "deploy");

      const hostingConnectionId = selectedHosting === "netlify" ? connections.netlify?.id : connections.aws?.id;

      const deployRes = await base44.functions.invoke("codeBuilder", {
        action: "deploy",
        hosting_provider: selectedHosting,
        repo_name: repoName,
        branch,
        build_command: buildCommand,
        output_dir: outputDir,
        owner,
      });

      if (stopRef.current) return;
      if (deployRes.data?.error) throw new Error(deployRes.data.error);

      const siteId = deployRes.data.site_id || "";
      const siteUrl = deployRes.data.site_url || "";
      const deployId = deployRes.data.deploy_id || "";
      const actualHostingConnId = deployRes.data.connection_id || hostingConnectionId;

      await base44.entities.CodeProject.update(projectId, {
        site_id: siteId,
        hosting_connection_id: actualHostingConnId,
      });

      if (siteUrl) {
        addMessage("progress", `✓ Site created: ${siteUrl}`, "deploy");
      }

      // ─── Step 6: Poll deployment status ───
      addMessage("progress", "Waiting for build to complete...", "deploy");

      let finalUrl = siteUrl;
      let finalStatus = "building";
      let pollAttempts = 0;
      const maxPolls = 36; // 3 minutes at 5s intervals

      while (pollAttempts < maxPolls && !stopRef.current) {
        pollAttempts++;
        await new Promise(r => setTimeout(r, 5000));

        try {
          const statusRes = await base44.functions.invoke("codeBuilder", {
            action: "deploy_status",
            site_id: siteId,
            connection_id: actualHostingConnId,
          });

          if (statusRes.data?.error) {
            // Status check failed — keep waiting
            continue;
          }

          finalStatus = statusRes.data.status || "building";
          finalUrl = statusRes.data.url || finalUrl;

          if (finalStatus === "published") {
            break;
          }
          if (finalStatus === "failed") {
            throw new Error("The hosting provider reported a failed build. Check your build logs.");
          }
        } catch (e) {
          // If it's a real failure, break
          if (e.message?.includes("failed") || e.message?.includes("error")) {
            throw e;
          }
          // Otherwise keep polling
        }
      }

      if (stopRef.current) return;

      if (finalStatus === "published" && finalUrl) {
        await base44.entities.CodeProject.update(projectId, {
          status: "deployed",
          deployment_url: finalUrl,
          deploy_status: "published",
          deploy_id: deployId,
        });

        setPreviewUrl(finalUrl);
        setDeployStatus("published");
        addMessage("progress", `✓ Deployed! Your app is live at ${finalUrl}`, "deploy");
        addMessage("assistant", `Your application is now live! You can view it in the preview panel or open it directly at ${finalUrl}. Request any changes in the chat and I'll update the code and redeploy.`);
        setMobileTab("preview");
      } else if (finalStatus === "building" && pollAttempts >= maxPolls) {
        // Still building after timeout — not an error, just slow
        await base44.entities.CodeProject.update(projectId, {
          deploy_status: "building",
        });
        addMessage("progress", "Build is still in progress. Check your hosting provider dashboard for updates. The preview will load once the build completes.", "deploy");
      } else {
        throw new Error(`Deployment status: ${finalStatus}`);
      }

      await persistMessages(projectId);
      loadProjects();
    } catch (err) {
      const errorMsg = err?.response?.data?.error || err.message || "An unexpected error occurred";
      addMessage("error", errorMsg);
      if (projectId) {
        try {
          await base44.entities.CodeProject.update(projectId, {
            status: "error",
            error_message: errorMsg,
          });
        } catch {}
      }
    } finally {
      setBusy(false);
      stopRef.current = false;
      loadProjects();
    }
  };

  const stop = () => { stopRef.current = true; };

  return (
    <div className="flex h-full flex-col">
      {/* Connector bar */}
      <CodeConnectorBar connections={connections} onRefresh={loadConnections} />

      {/* Mobile tab switcher */}
      <div className="hudby-border flex border-b md:hidden">
        <button
          onClick={() => setMobileTab("chat")}
          className={`flex flex-1 items-center justify-center gap-2 py-2.5 text-[13px] font-medium transition-colors ${mobileTab === "chat" ? "hudby-text-bright" : "hudby-muted"}`}
          style={mobileTab === "chat" ? { borderBottom: "2px solid rgb(var(--hudby-accent-rgb))" } : undefined}
        >
          <MessageSquare size={15} /> Chat
        </button>
        <button
          onClick={() => setMobileTab("preview")}
          className={`flex flex-1 items-center justify-center gap-2 py-2.5 text-[13px] font-medium transition-colors ${mobileTab === "preview" ? "hudby-text-bright" : "hudby-muted"}`}
          style={mobileTab === "preview" ? { borderBottom: "2px solid rgb(var(--hudby-accent-rgb))" } : undefined}
        >
          <Eye size={15} /> Preview
        </button>
      </div>

      {/* Main workspace */}
      <div className="flex min-h-0 flex-1">
        {/* Chat panel — desktop */}
        <div className="hidden w-[380px] shrink-0 md:block lg:w-[400px]">
          <CodeChatPanel
            messages={messages}
            input={input}
            setInput={setInput}
            onSubmit={handleSend}
            onStop={stop}
            busy={busy}
            projects={projects}
            activeProject={activeProject}
            onSelectProject={selectProject}
            onNewProject={newProject}
            loadingProjects={loadingProjects}
            connections={connections}
          />
        </div>

        {/* Chat panel — mobile */}
        <div className={`min-w-0 flex-1 ${mobileTab === "chat" ? "block" : "hidden"} md:hidden`}>
          <CodeChatPanel
            messages={messages}
            input={input}
            setInput={setInput}
            onSubmit={handleSend}
            onStop={stop}
            busy={busy}
            projects={projects}
            activeProject={activeProject}
            onSelectProject={selectProject}
            onNewProject={newProject}
            loadingProjects={loadingProjects}
            connections={connections}
          />
        </div>

        {/* Preview panel */}
        <div className={`min-w-0 flex-1 ${mobileTab === "preview" ? "block" : "hidden"} md:block`}>
          <CodePreviewPanel
            project={activeProject}
            busy={busy}
            deployStatus={deployStatus}
            previewUrl={previewUrl}
            onRefresh={loadConnections}
            connections={connections}
          />
        </div>
      </div>
    </div>
  );
}