import { motion } from "framer-motion";
import { Github, Cloud, Check, Zap } from "lucide-react";
import CodeConnectButton from "./CodeConnectButton";
import CodeHostingPicker from "./CodeHostingPicker";

export default function CodeOnboarding({ connections, onConnected, selectedHosting, onSelectHosting }) {
  const githubConnected = !!connections?.github;
  const hostingConn = connections?.[selectedHosting];
  const hostingConnected = !!hostingConn;
  const allDone = githubConnected && hostingConnected;

  // ─── Ready state ───
  if (allDone) {
    const providerName = selectedHosting === "cloudflare" ? "Cloudflare Pages" : "Netlify";
    return (
      <div className="flex h-full flex-col items-center justify-center px-8">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="max-w-lg text-center"
        >
          <h2 className="hudby-text-bright text-[24px] font-semibold tracking-tight">Ready to build</h2>
          <p className="hudby-muted mt-3 text-[14px] leading-relaxed">
            Your services are connected. Describe what you want to build in the chat panel and Hudby will
            create a GitHub repository, generate your application, and deploy it live.
          </p>
          <div className="mt-8 flex items-center justify-center gap-3">
            <div className="flex items-center gap-2 rounded-lg px-3 py-2 text-[12px] font-medium"
              style={{ background: "rgba(var(--hudby-success-rgb),0.08)", color: "rgb(var(--hudby-success-rgb))" }}>
              <Check size={14} /> GitHub
            </div>
            <div className="flex items-center gap-2 rounded-lg px-3 py-2 text-[12px] font-medium"
              style={{ background: "rgba(var(--hudby-success-rgb),0.08)", color: "rgb(var(--hudby-success-rgb))" }}>
              <Check size={14} /> {providerName}
            </div>
          </div>
          <div className="hudby-border mt-8 flex items-center justify-center gap-6 border-t pt-6">
            <div className="flex items-center gap-2 text-[12px] hudby-muted">
              <Github size={14} /> GitHub repo
            </div>
            <div className="flex items-center gap-2 text-[12px] hudby-muted">
              <Zap size={14} /> Auto-deploy
            </div>
            <div className="flex items-center gap-2 text-[12px] hudby-muted">
              <Cloud size={14} /> Live URL
            </div>
          </div>
        </motion.div>
      </div>
    );
  }

  // ─── Setup state ───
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
            {githubConnected ? "Choose your hosting provider" : "Complete setup to start building"}
          </h2>
          <p className="hudby-muted mt-2 max-w-md text-[13.5px] leading-relaxed">
            {githubConnected
              ? "Select where you want your projects deployed. You can connect a provider if you haven't already."
              : "Connect GitHub so Hudby can create repositories and deploy your apps."}
          </p>
        </div>

        {/* GitHub step — mirrors the ConnectorCard style */}
        {!githubConnected && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="relative mb-4 flex flex-col rounded-xl border border-[rgb(var(--hudby-surface-3-rgb))] bg-[rgb(var(--hudby-surface-rgb))] p-4 transition-colors duration-300 hover:border-[rgb(var(--hudby-border-rgb))] hover:bg-[rgb(var(--hudby-surface-2-rgb))]"
          >
            <div className="flex items-start justify-between">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg" style={{ background: "rgb(var(--hudby-surface-3-rgb))" }}>
                <Github size={18} className="hudby-text-bright" />
              </div>
              <span className="rounded-full px-2 py-0.5 text-[10.5px] font-medium" style={{ background: "rgba(var(--hudby-muted-rgb),0.1)", color: "rgb(var(--hudby-muted-rgb))" }}>
                STEP 1
              </span>
            </div>
            <div className="mt-3 flex-1">
              <h3 className="hudby-text-bright text-[14px] font-semibold">Connect GitHub</h3>
              <p className="hudby-muted mt-1 line-clamp-2 text-[12px] leading-relaxed">Hudby creates a repository in your GitHub account to store your project's code.</p>
            </div>
            <div className="mt-3">
              <CodeConnectButton providerId="github" connected={false} onConnected={onConnected} label="Connect GitHub" />
            </div>
          </motion.div>
        )}

        {/* Hosting picker step */}
        {githubConnected && (
          <motion.div initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.1 }}>
            <div className="mb-3 flex items-center gap-2">
              <span className="hudby-muted text-[10.5px] font-semibold uppercase tracking-wider">Step 2</span>
              <span className="text-[10.5px] font-medium" style={{ color: "rgb(var(--hudby-success-rgb))" }}>GITHUB CONNECTED</span>
            </div>
            <CodeHostingPicker
              connections={connections}
              selected={selectedHosting}
              onSelect={onSelectHosting}
              onConnected={onConnected}
            />
          </motion.div>
        )}

        <p className="hudby-muted mt-5 text-center text-[11.5px] leading-relaxed">
          Need other services? Browse 200+ connectors from the Connectors menu above.
        </p>
      </motion.div>
    </div>
  );
}