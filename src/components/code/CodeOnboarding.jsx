import { useState } from "react";
import { motion } from "framer-motion";
import { Github, Cloud, Check, Zap, FolderGit2, Plus, ArrowRight } from "lucide-react";
import CodeConnectButton from "./CodeConnectButton";
import CodeHostingPicker from "./CodeHostingPicker";
import { useT } from "@/lib/i18n";

// Onboarding is shown in the preview panel before a project exists.
// The hosting picker is ALWAYS visible — both cards show so the user can
// select or switch providers at any time, even when both are already connected.
export default function CodeOnboarding({ connections, onConnected, selectedHosting, onSelectHosting, project, codeProjects = [], codeProjectsLoading = false, onSelectCodeProject }) {
  const [setupChoice, setSetupChoice] = useState("choose");
  const githubConnected = !!connections?.github;
  const hostingConn = connections?.[selectedHosting];
  const hostingConnected = !!hostingConn;
  const allDone = githubConnected && hostingConnected && (Boolean(project?.repo_full_name) || setupChoice === "new");
  const t = useT();

  if (!project) {
    return (
      <div className="flex h-full flex-col items-center justify-center px-8">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45 }}
          className="w-full max-w-lg text-center"
        >
          <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl" style={{ background: "rgba(var(--hudby-accent-rgb),0.12)" }}>
            <Zap size={25} style={{ color: "rgb(var(--hudby-accent-rgb))" }} />
          </div>
          <h2 className="hudby-text-bright text-[22px] font-semibold tracking-tight">Build directly inside HUDBY</h2>
          <p className="hudby-muted mx-auto mt-2 max-w-md text-[13.5px] leading-relaxed">
            Describe the app you want in chat. HUDBY creates a private workspace, writes and saves your files, and lets you run a live preview and terminal here. You do not need GitHub, Cloudflare, or another hosting account.
          </p>
          <div className="hudby-border mx-auto mt-5 grid max-w-md gap-2 rounded-xl border p-3 text-left">
            {[
              "Your project files stay in your HUDBY account",
              "Run and preview your app inside the workspace",
              "Connect GitHub or hosting later only if you choose",
            ].map((item) => (
              <div key={item} className="flex items-center gap-2 text-[12px] hudby-text">
                <Check size={14} className="shrink-0" style={{ color: "rgb(var(--hudby-success-rgb))" }} />
                {item}
              </div>
            ))}
          </div>
          <div className="mt-5 flex items-center justify-center gap-2">
            {githubConnected ? (
              <span className="hudby-muted inline-flex items-center gap-2 text-[11px]"><Github size={13} /> GitHub connected (optional)</span>
            ) : (
              <CodeConnectButton providerId="github" connected={false} onConnected={onConnected} label="Connect GitHub (optional)" />
            )}
          </div>
          <p className="hudby-muted mt-4 text-[11px]">Start by describing what you want to build in the chat.</p>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col items-center justify-center px-8">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="w-full max-w-lg"
      >
        <div className="mb-6 flex flex-col items-center text-center">
          <h2 className="hudby-text-bright text-[22px] font-semibold tracking-tight">
            {githubConnected ? (project?.repo_full_name ? "Choose where to host" : setupChoice === "new" ? "Start a new project" : "Choose a project") : t("code.completeSetupToStart")}
          </h2>
          <p className="hudby-muted mt-2 max-w-md text-[13.5px] leading-relaxed">
            {githubConnected ? (project?.repo_full_name ? "Your GitHub repository is ready. Connect a hosting provider to continue." : setupChoice === "new" ? "Connect a hosting provider, then describe what you want to build." : "Use a Code project already on GitHub, or start with a clean repository.") : t("code.connectGithubDesc")}
          </p>
          {allDone && (
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: 0.2 }}
              className="mt-3 flex items-center gap-2 rounded-lg px-3 py-1.5 text-[12px] font-medium"
              style={{ background: "rgba(var(--hudby-success-rgb),0.08)", color: "rgb(var(--hudby-success-rgb))" }}
            >
              <Check size={14} /> {t("code.readyToBuild")}
            </motion.div>
          )}
        </div>

        {/* GitHub step */}
        {!githubConnected && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="relative mb-4 flex flex-col rounded-xl p-4 transition-colors duration-300"
            style={{
              border: "1px solid rgba(var(--hudby-border-rgb),0.6)",
              background: "rgb(var(--hudby-surface-rgb))",
            }}
          >
            <div className="flex items-start justify-between">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg" style={{ background: "rgb(var(--hudby-surface-3-rgb))" }}>
                <Github size={18} className="hudby-text-bright" />
              </div>
              <span className="rounded-full px-2 py-0.5 text-[10.5px] font-medium" style={{ background: "rgba(var(--hudby-muted-rgb),0.1)", color: "rgb(var(--hudby-muted-rgb))" }}>
                {t("code.step1")}
              </span>
            </div>
            <div className="mt-3 flex-1">
              <h3 className="hudby-text-bright text-[14px] font-semibold">{t("code.connectGithub")}</h3>
              <p className="hudby-muted mt-1 line-clamp-2 text-[12px] leading-relaxed">{t("code.connectGithubDesc2")}</p>
            </div>
            <div className="mt-3">
              <CodeConnectButton providerId="github" connected={false} onConnected={onConnected} label={t("code.connectGithub")} />
            </div>
          </motion.div>
        )}

        {githubConnected && !project?.repo_full_name && setupChoice === "choose" && (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              {codeProjects.length > 0 && (
                <button type="button" onClick={() => setSetupChoice("existing")} className="hudby-surface-2 hudby-border rounded-xl border p-3 text-left transition-colors hover:border-[rgba(var(--hudby-accent-rgb),0.45)]">
                  <FolderGit2 size={17} className="mb-2" style={{ color: "rgb(var(--hudby-accent-rgb))" }} />
                  <span className="block text-[12px] font-semibold hudby-text-bright">Use existing Code project</span>
                  <span className="mt-1 block text-[10px] hudby-muted">Continue from GitHub</span>
                </button>
              )}
              <button type="button" onClick={() => setSetupChoice("new")} className={`hudby-surface-2 hudby-border rounded-xl border p-3 text-left transition-colors hover:border-[rgba(var(--hudby-accent-rgb),0.45)] ${codeProjects.length ? "" : "col-span-2"}`}>
                <Plus size={17} className="mb-2 hudby-muted" />
                <span className="block text-[12px] font-semibold hudby-text-bright">Start a new project</span>
                <span className="mt-1 block text-[10px] hudby-muted">Create a new repository</span>
              </button>
            </div>
          </motion.div>
        )}

        {githubConnected && !project?.repo_full_name && setupChoice === "existing" && (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="hudby-surface hudby-border overflow-hidden rounded-xl border">
            <div className="flex items-center justify-between border-b border-white/10 px-3 py-2.5">
              <span className="text-[12px] font-semibold hudby-text-bright">Code projects on GitHub</span>
              <button type="button" onClick={() => setSetupChoice("choose")} className="hudby-muted text-[10px] hover:text-white">Back</button>
            </div>
            <div className="hudby-scroll max-h-56 overflow-y-auto p-1.5">
              {codeProjectsLoading ? <div className="hudby-muted flex items-center justify-center gap-2 py-6 text-[11px]"><span className="h-3 w-3 animate-spin rounded-full border border-current border-t-transparent" /> Loading projects...</div> : codeProjects.length ? codeProjects.map((item) => (
                <button key={item.id} type="button" onClick={() => onSelectCodeProject?.(item)} className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-white/[0.06]">
                  <Github size={14} className="shrink-0 hudby-muted" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[11.5px] font-medium hudby-text-bright">{item.title || item.repo_name}</span>
                    <span className="block truncate text-[10px] hudby-muted">{item.repo_full_name}</span>
                  </span>
                  <ArrowRight size={13} className="hudby-muted" />
                </button>
              )) : <p className="px-3 py-6 text-center text-[11px] hudby-muted">No Code projects have been pushed to GitHub yet.</p>}
            </div>
            <p className="border-t border-white/10 px-3 py-2 text-[10px] leading-relaxed hudby-muted">You must migrate a Code project to GitHub before you can use it here.</p>
          </motion.div>
        )}

        {githubConnected && (project?.repo_full_name || setupChoice === "new") && (
          <motion.div initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.1 }}>
            <div className="mb-3 flex items-center gap-2">
              <span className="hudby-muted text-[10.5px] font-semibold uppercase tracking-wider">{t("code.step2")}</span>
              <span className="text-[10.5px] font-medium" style={{ color: "rgb(var(--hudby-success-rgb))" }}>{t("code.githubConnected")}</span>
            </div>
            <CodeHostingPicker connections={connections} selected={selectedHosting} onSelect={onSelectHosting} onConnected={onConnected} />
          </motion.div>
        )}

        {allDone && (
          <div className="mt-6 flex items-center justify-center gap-6 border-t pt-5" style={{ borderColor: "rgba(var(--hudby-border-rgb),0.5)" }}>
            <div className="flex items-center gap-2 text-[12px] hudby-muted">
              <Github size={14} /> {t("code.githubRepo")}
            </div>
            <div className="flex items-center gap-2 text-[12px] hudby-muted">
              <Zap size={14} /> {t("code.autoDeploy")}
            </div>
            <div className="flex items-center gap-2 text-[12px] hudby-muted">
              <Cloud size={14} /> {t("code.liveUrl")}
            </div>
          </div>
        )}

        <p className="hudby-muted mt-5 text-center text-[11.5px] leading-relaxed">
          {t("code.needOtherServices")}
        </p>
      </motion.div>
    </div>
  );
}