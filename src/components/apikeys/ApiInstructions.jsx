import { useState } from "react";
import { Copy, Check, CheckCircle2, Code2 } from "lucide-react";

const APP_URL = "https://echo-ai-copy-4a59f7b3.base44.app";
const BASE_URL = `${APP_URL}/functions`;
const ENDPOINT = `${APP_URL}/functions/apiChat`;

// Compact, polished API instructions panel — matches the site's card aesthetic.
export default function ApiInstructions() {
  const [copied, setCopied] = useState(null);
  const copy = (id, text) => { navigator.clipboard.writeText(text); setCopied(id); setTimeout(() => setCopied(null), 2000); };

  const curlExample = `curl ${ENDPOINT} \\
  -H "Authorization: Bearer hudby_live_..." \\
  -H "Content-Type: application/json" \\
  -d '{"messages":[{"role":"user","content":"Hello!"}]}'`;

  return (
    <div className="hudby-surface hudby-border flex h-full flex-col overflow-hidden rounded-xl border">
      {/* Header */}
      <div className="hudby-border flex items-center gap-2 border-b px-3.5 py-3" style={{ borderColor: "rgba(var(--hudby-border-rgb),0.5)" }}>
        <div className="flex h-7 w-7 items-center justify-center rounded-lg" style={{ background: "rgba(var(--hudby-accent-rgb),0.1)" }}>
          <Code2 size={14} style={{ color: "rgb(var(--hudby-accent-rgb))" }} />
        </div>
        <div>
          <h3 className="hudby-text-bright text-[13px] font-semibold leading-tight">Using the API</h3>
          <p className="hudby-muted text-[10.5px]">OpenAI &amp; Anthropic compatible</p>
        </div>
      </div>

      <div className="hudby-scroll flex-1 space-y-3 overflow-y-auto px-3.5 py-3">
        {/* Quick start */}
        <div className="space-y-1.5">
          {[
            { n: 1, t: "Copy your base URL", d: "Paste it into your chat app or tool" },
            { n: 2, t: "Enter your API key", d: "Use the key you created on the left" },
            { n: 3, t: "Start sending requests", d: "That's it — the API handles the rest" },
          ].map((s) => (
            <div key={s.n} className="flex items-center gap-2">
              <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[9px] font-bold" style={{ background: "rgba(var(--hudby-accent-rgb),0.1)", color: "rgb(var(--hudby-accent-rgb))" }}>{s.n}</span>
              <span className="hudby-text text-[11.5px] font-medium">{s.t}</span>
              <span className="hudby-muted truncate text-[10.5px]">— {s.d}</span>
            </div>
          ))}
        </div>

        {/* Base URL */}
        <CopyField label="Base URL" id="url" text={BASE_URL} copied={copied === "url"} onCopy={() => copy("url", BASE_URL)} />
        <p className="hudby-muted -mt-1.5 text-[10px] leading-relaxed">
          Chat apps append <code className="hudby-mono hudby-text">/v1/chat/completions</code> automatically.
        </p>

        {/* Full endpoint */}
        <CopyField label="Full endpoint" id="ep" text={ENDPOINT} copied={copied === "ep"} onCopy={() => copy("ep", ENDPOINT)} />

        {/* Auth */}
        <div className="rounded-lg border p-2.5" style={{ borderColor: "rgba(var(--hudby-border-rgb),0.4)", background: "rgba(var(--hudby-surface-2-rgb),0.4)" }}>
          <div className="hudby-muted mb-1.5 text-[9.5px] font-semibold uppercase tracking-[0.08em]">Authentication</div>
          <div className="space-y-1">
            <AuthRow header="Authorization: Bearer hudby_live_..." label="OpenAI" />
            <AuthRow header="x-api-key: hudby_live_..." label="Anthropic" />
          </div>
        </div>

        {/* Example */}
        <div>
          <div className="hudby-muted mb-1.5 text-[9.5px] font-semibold uppercase tracking-[0.08em]">Example request</div>
          <div className="relative rounded-lg border p-2.5" style={{ borderColor: "rgba(var(--hudby-border-rgb),0.4)", background: "rgba(var(--hudby-surface-2-rgb),0.4)" }}>
            <button
              onClick={() => copy("curl", curlExample)}
              className="hudby-muted hover:hudby-text absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded transition-colors hover:bg-[rgba(var(--hudby-accent-rgb),0.08)]"
            >
              {copied === "curl" ? <Check size={10} style={{ color: "rgb(var(--hudby-success-rgb))" }} /> : <Copy size={10} />}
            </button>
            <pre className="hudby-mono hudby-scroll overflow-x-auto pr-6 text-[9.5px] leading-relaxed hudby-text">
{curlExample}
            </pre>
          </div>
        </div>

        {/* Compatibility */}
        <div className="flex flex-wrap gap-x-3 gap-y-1">
          {["OpenAI format", "Anthropic format", "Models list"].map((f) => (
            <div key={f} className="flex items-center gap-1">
              <CheckCircle2 size={11} style={{ color: "rgb(var(--hudby-success-rgb))" }} />
              <span className="hudby-text text-[10.5px]">{f}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function CopyField({ label, id, text, copied, onCopy }) {
  return (
    <div>
      <div className="hudby-muted mb-1 text-[9.5px] font-semibold uppercase tracking-[0.08em]">{label}</div>
      <div className="hudby-surface-2 hudby-border flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5" style={{ borderColor: "rgba(var(--hudby-border-rgb),0.4)" }}>
        <code className="hudby-mono hudby-text flex-1 truncate text-[10.5px]">{text}</code>
        <button onClick={onCopy} className="flex h-5 w-5 shrink-0 items-center justify-center rounded transition-colors hover:bg-[rgba(var(--hudby-accent-rgb),0.08)]">
          {copied ? <Check size={11} style={{ color: "rgb(var(--hudby-success-rgb))" }} /> : <Copy size={11} className="hudby-muted" />}
        </button>
      </div>
    </div>
  );
}

function AuthRow({ header, label }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <code className="hudby-mono hudby-text truncate text-[10px]">{header}</code>
      <span className="hudby-muted shrink-0 text-[9.5px]">{label}</span>
    </div>
  );
}