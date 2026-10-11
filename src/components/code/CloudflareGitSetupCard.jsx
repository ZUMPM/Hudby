import { motion } from "framer-motion";
import { Cloud, Github, ExternalLink, ArrowRight } from "lucide-react";

const INSTALL_URL = "https://github.com/apps/cloudflare-workers-and-pages/installations/new";

export default function CloudflareGitSetupCard() {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="hudby-border hudby-surface overflow-hidden rounded-2xl border"
    >
      {/* Header */}
      <div
        className="flex items-center gap-3 px-4 py-3"
        style={{ background: "linear-gradient(135deg, rgba(139,92,246,0.08), rgba(109,40,217,0.04))" }}
      >
        <div className="flex h-9 w-9 items-center justify-center rounded-xl" style={{ background: "rgba(var(--hudby-accent-rgb),0.12)" }}>
          <Cloud size={18} style={{ color: "rgb(var(--hudby-accent-rgb))" }} />
        </div>
        <div>
          <p className="hudby-text-bright text-[13.5px] font-semibold">Connect Cloudflare to GitHub</p>
          <p className="hudby-muted text-[11.5px]">One-time setup so Hudby can deploy to Cloudflare Pages.</p>
        </div>
      </div>

      {/* Body */}
      <div className="px-4 py-3.5">
        <p className="hudby-text mb-3 text-[12.5px] leading-relaxed">
          Cloudflare builds from GitHub through its own GitHub app. You need to install it on your
          GitHub account once, then every project Hudby creates deploys automatically.
        </p>

        <ol className="space-y-2.5">
          <Step n={1} icon={Github}>
            Click <span className="hudby-text-bright font-medium">"Install Cloudflare app"</span> below.
            GitHub asks you to approve the <span className="hudby-text-bright font-medium">Cloudflare Workers and Pages</span> app.
          </Step>
          <Step n={2}>
            Choose <span className="hudby-text-bright font-medium">"All repositories"</span> when asked
            which repos to grant. Hudby creates a new repo for each project, so this must cover all of them.
          </Step>
          <Step n={3}>
            Come back here and click <span className="hudby-text-bright font-medium">Continue</span>.
            The build picks up where it stopped.
          </Step>
        </ol>

        <a
          href={INSTALL_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-[13px] font-medium text-white transition-opacity hover:opacity-90"
          style={{ background: "linear-gradient(135deg, rgb(var(--hudby-accent-rgb)), rgb(var(--hudby-accent-deep-rgb)))" }}
        >
          <Github size={15} />
          Install Cloudflare app
          <ExternalLink size={12} className="opacity-70" />
        </a>

        <p className="hudby-muted mt-2.5 flex items-center gap-1 text-[11px] leading-relaxed">
          <ArrowRight size={11} className="shrink-0" />
          Already installed? Make sure it's not limited to specific repos —
          edit it under GitHub → Settings → Applications → Configure.
        </p>
      </div>
    </motion.div>
  );
}

function Step({ n, icon: Icon, children }) {
  return (
    <li className="flex gap-2.5">
      <span
        className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10.5px] font-semibold"
        style={{ background: "rgba(var(--hudby-accent-rgb),0.12)", color: "rgb(var(--hudby-accent-rgb))" }}
      >
        {Icon ? <Icon size={11} /> : n}
      </span>
      <span className="hudby-muted text-[12px] leading-relaxed">{children}</span>
    </li>
  );
}