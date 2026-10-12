import { motion } from "framer-motion";
import { Github, Cloud, Check, Zap } from "lucide-react";
import HudbyLogo from "@/components/hudby/HudbyLogo";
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
          <motion.div
            initial={{ scale: 0.85, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
            className="mx-auto mb-6 drop-shadow-[0_0_24px_rgba(139,92,246,0.45)]"
          >
            <HudbyLogo size={64} glow />
          </motion.div>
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
          <motion.div
            initial={{ scale: 0.85, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
            className="mb-4 drop-shadow-[0_0_20px_rgba(139,92,246,0.4)]"
          >
            <HudbyLogo size={48} glow />
          </motion.div>
          <h2 className="hudby-text-bright text-[22px] font-semibold tracking-tight">
            {githubConnected ? "Choose your hosting provider" : "Complete setup to start building"}
          </h2>
          <p className="hudby-muted mt-2 max-w-md text-[13.5px] leading-relaxed">
            {githubConnected
              ? "Select where you want your projects deployed. You can connect a provider if you haven't already."
              : "Connect GitHub so Hudby can create repositories and deploy your apps."}
          </p>
        </div>

        {/* GitHub step */}
        {!githubConnected && (
          <motion.div
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            className="relative overflow-hidden rounded-2xl border p-4 transition-all mb-4"
            style={{
              borderColor: "rgba(var(--hudby-accent-rgb),0.3)",
              background: "rgba(var(--hudby-surface-2-rgb),0.5)",
            }}
          >
            <motion.div
              initial={{ x: "-100%" }}
              animate={{ x: "100%" }}
              transition={{ duration: 2, repeat: Infinity, ease: "linear" }}
              className="absolute inset-0 opacity-30"
              style={{ background: "linear-gradient(90deg, transparent, rgba(139,92,246,0.08), transparent)" }}
            />
            <div className="relative flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl" style={{ background: "rgba(var(--hudby-accent-rgb),0.12)" }}>
                <Github size={18} style={{ color: "rgb(var(--hudby-accent-rgb))" }} />
              </div>
              <div className="min-w-0 flex-1">
                <span className="hudby-muted text-[10.5px] font-semibold uppercase tracking-wider">Step 1</span>
                <h3 className="mt-0.5 text-[14px] font-semibold hudby-text-bright">Connect GitHub</h3>
                <p className="hudby-muted mt-1 text-[12px] leading-relaxed">Hudby creates a repository in your GitHub account to store your project's code.</p>
                <div className="mt-3">
                  <CodeConnectButton providerId="github" connected={false} onConnected={onConnected} label="Connect GitHub" />
                </div>
              </div>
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