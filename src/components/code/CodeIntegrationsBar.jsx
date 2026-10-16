import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { Database, X, ExternalLink, Globe, BookOpen } from "lucide-react";

// Subtle top-bar buttons for the two optional backend integrations + custom domain.
// Airtable/Supabase deep-link into the Connectors page connect flow.
export default function CodeIntegrationsBar({ project, connections }) {
  const navigate = useNavigate();
  const [domainOpen, setDomainOpen] = useState(false);

  const connectedIds = new Set((connections ? Object.values(connections) : []).map((c) => c?.provider_id));
  const go = (id) => navigate(`/connectors?connect=${id}`);

  const btn = (label, Icon, onClick, connected, accent = "rgb(var(--hudby-accent-rgb))") => (
    <button
      onClick={onClick}
      title={connected ? `${label} connected` : `Connect ${label}`}
      className="hudby-muted hover:hudby-text hudby-surface-2 hudby-border flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11.5px] font-medium transition-colors hover:bg-[rgba(var(--hudby-accent-rgb),0.06)]"
    >
      <Icon size={13} style={connected ? { color: "rgb(var(--hudby-success-rgb))" } : { color: accent }} />
      <span className="hidden md:inline">{label}</span>
      {connected && <span className="h-1.5 w-1.5 rounded-full" style={{ background: "rgb(var(--hudby-success-rgb))" }} />}
    </button>
  );

  return (
    <div className="flex items-center gap-1.5">
      {btn("Airtable", Database, () => go("airtable"), connectedIds.has("airtable"))}
      {btn("Supabase", Database, () => go("supabase"), connectedIds.has("supabase"))}
      <button
        onClick={() => setDomainOpen(true)}
        title="Connect a custom domain"
        className="hudby-muted hover:hudby-text hudby-surface-2 hudby-border flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11.5px] font-medium transition-colors hover:bg-[rgba(var(--hudby-accent-rgb),0.06)]"
      >
        <Globe size={13} />
        <span className="hidden md:inline">Domain</span>
      </button>

      <AnimatePresence>
        {domainOpen && (
          <DomainModal project={project} onClose={() => setDomainOpen(false)} />
        )}
      </AnimatePresence>
    </div>
  );
}

function DomainModal({ project, onClose }) {
  const isCloudflare = project?.hosting_provider === "cloudflare";
  const provider = isCloudflare ? "Cloudflare Pages" : "Netlify";
  const dashboardUrl = isCloudflare
    ? `https://dash.cloudflare.com/?to=/:account/pages`
    : "https://app.netlify.com/sites";
  const siteName = project?.site_name || project?.repo_name || "your site";

  const steps = isCloudflare ? [
    "Open the Cloudflare dashboard → Pages → your project.",
    "Click \"Set up a custom domain\" and enter your domain.",
    "Cloudflare manages DNS automatically if the domain is on Cloudflare. Otherwise add a CNAME record pointing to the Pages subdomain.",
    "Wait for the certificate to provision (usually a minute). Your domain goes live automatically on the next deploy.",
  ] : [
    "Open your Netlify site → Domain settings → Add a custom domain.",
    "Enter your domain. Netlify creates the DNS records automatically if the domain uses Netlify DNS.",
    "Otherwise add a CNAME record pointing to your Netlify subdomain, and an ALIAS/A record for the apex.",
    "Enable HTTPS (Let's Encrypt) once DNS resolves. Deploys push to the custom domain automatically.",
  ];

  return (
    <motion.div
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <motion.div
        initial={{ scale: 0.96, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.96, opacity: 0 }}
        transition={{ type: "spring", stiffness: 380, damping: 30 }}
        onClick={(e) => e.stopPropagation()}
        className="hudby-surface hudby-border api-surface w-full max-w-lg rounded-2xl border p-6"
      >
        <div className="mb-4 flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl" style={{ background: "rgba(var(--hudby-accent-rgb),0.1)" }}>
              <Globe size={18} style={{ color: "rgb(var(--hudby-accent-rgb))" }} />
            </div>
            <div>
              <h2 className="hudby-text-bright text-[16px] font-semibold">Connect a custom domain</h2>
              <p className="hudby-muted text-[12px]">Host-specific setup for {provider}</p>
            </div>
          </div>
          <button onClick={onClose} className="hudby-muted hover:hudby-text rounded-lg p-1.5 transition-colors hover:bg-[rgba(var(--hudby-accent-rgb),0.06)]">
            <X size={16} />
          </button>
        </div>

        <div className="hudby-surface-2 hudby-border mb-4 rounded-xl border p-3">
          <p className="hudby-muted text-[11.5px]">Project</p>
          <p className="hudby-text-bright hudby-mono text-[12.5px] font-medium">{siteName}</p>
        </div>

        <ol className="space-y-2.5">
          {steps.map((s, i) => (
            <li key={i} className="flex gap-3">
              <span className="hudby-text-bright flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold" style={{ background: "rgba(var(--hudby-accent-rgb),0.12)", color: "rgb(var(--hudby-accent-rgb))" }}>{i + 1}</span>
              <span className="hudby-text text-[13px] leading-relaxed">{s}</span>
            </li>
          ))}
        </ol>

        <div className="mt-5 flex items-center gap-2">
          <a href={dashboardUrl} target="_blank" rel="noopener noreferrer" className="hudby-glass-btn px-4 py-2 text-[13px]">
            <ExternalLink size={14} /> Open {provider}
          </a>
          {project?.deployment_url && (
            <a href={project.deployment_url} target="_blank" rel="noopener noreferrer" className="hudby-muted hover:hudby-text text-[12px] transition-colors">
              View current deployment
            </a>
          )}
        </div>
        <p className="hudby-muted mt-4 text-[11px] leading-relaxed">
          Once your domain is set up, every build Hudby deploys goes live on it automatically — no extra steps needed.
        </p>
      </motion.div>
    </motion.div>
  );
}