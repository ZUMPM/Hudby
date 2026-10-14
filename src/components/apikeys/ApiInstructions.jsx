import { useState } from "react";
import { Copy, Check, CheckCircle2, Code2 } from "lucide-react";

const APP_URL = "https://echo-ai-copy-4a59f7b3.base44.app";
const BASE_URL = `${APP_URL}/functions`;
const ENDPOINT = `${APP_URL}/functions/apiChat`;

// API instructions panel — matches the connector card aesthetic.
export default function ApiInstructions() {
  const [copied, setCopied] = useState(null);
  const copy = (id, text) => { navigator.clipboard.writeText(text); setCopied(id); setTimeout(() => setCopied(null), 2000); };

  const curlExample = `curl ${ENDPOINT} \\
  -H "Authorization: Bearer hudby_live_..." \\
  -H "Content-Type: application/json" \\
  -d '{"messages":[{"role":"user","content":"Hello!"}]}'`;

  return (
    <div className="flex h-full flex-col overflow-hidden rounded-xl border border-[rgb(var(--hudby-surface-3-rgb))] bg-[rgb(var(--hudby-surface-rgb))]">
      {/* Header */}
      <div className="flex items-center gap-2.5 border-b border-[rgb(var(--hudby-surface-3-rgb))] px-4 py-3.5">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg" style={{ background: "rgba(var(--hudby-accent-rgb),0.1)" }}>
          <Code2 size={15} style={{ color: "rgb(var(--hudby-accent-rgb))" }} />
        </div>
        <div>
          <h3 className="hudby-text-bright text-[13.5px] font-semibold leading-tight">Using the API</h3>
          <p className="hudby-muted text-[11px]">OpenAI &amp; Anthropic compatible</p>
        </div>
      </div>

      <div className="hudby-scroll flex-1 space-y-3.5 overflow-y-auto px-4 py-4">
        {/* Quick start */}
        <div className="space-y-2">
          {[
            { n: 1, t: "Copy your base URL", d: "Paste it into your chat app or tool" },
            { n: 2, t: "Enter your API key", d: "Use the key you created on the left" },
            { n: 3, t: "Start sending requests", d: "That's it — the API handles the rest" },
          ].map((s) => (
            <div key={s.n} className="flex items-center gap-2.5">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold" style={{ background: "rgba(var(--hudby-accent-rgb),0.1)", color: "rgb(var(--hudby-accent-rgb))" }}>{s.n}</span>
              <div className="min-w-0">
                <span className="hudby-text text-[12px] font-medium">{s.t}</span>
                <span className="hudby-muted ml-1.5 text-[11px]">— {s.d}</span>
              </div>
            </div>
          ))}
        </div>

        {/* Base URL */}
        <CopyField label="Base URL" id="url" text={BASE_URL} copied={copied === "url"} onCopy={() => copy("url", BASE_URL)} />
        <p className="hudby-muted -mt-2 text-[10.5px] leading-relaxed">
          Chat apps append <code className="hudby-mono hudby-text">/v1/chat/completions</code> automatically.
        </p>

        {/* Full endpoint */}
        <CopyField label="Full endpoint" id="ep" text={ENDPOINT} copied={copied === "ep"} onCopy={() => copy("ep", ENDPOINT)} />

        {/* Auth */}
        <div className="rounded-lg border border-[rgb(var(--hudby-surface-3-rgb))] bg-[rgb(var(--hudby-surface-2-rgb))] p-3">
          <div className="hudby-muted mb-2 text-[10px] font-semibold uppercase tracking-[0.08em]">Authentication</div>
          <div className="space-y-1.5">
            <AuthRow header="Authorization: Bearer hudby_live_..." label="OpenAI" />
            <AuthRow header="x-api-key: hudby_live_..." label="Anthropic" />
          </div>
        </div>

        {/* Example */}
        <div>
          <div className="hudby-muted mb-1.5 text-[10px] font-semibold uppercase tracking-[0.08em]">Example request</div>
          <div className="relative rounded-lg border border-[rgb(var(--hudby-surface-3-rgb))] bg-[rgb(var(--hudby-surface-2-rgb))] p-3">
            <button
              onClick={() => copy("curl", curlExample)}
              className="hudby-muted hover:hudby-text absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-md transition-colors hover:bg-[rgba(var(--hudby-accent-rgb),0.08)]"
            >
              {copied === "curl" ? <Check size={12} style={{ color: "rgb(var(--hudby-success-rgb))" }} /> : <Copy size={12} />}
            </button>
            <pre className="hudby-mono hudby-scroll overflow-x-auto pr-7 text-[10px] leading-relaxed hudby-text">
{curlExample}
            </pre>
          </div>
        </div>

        {/* Compatibility */}
        <div className="flex flex-wrap gap-x-4 gap-y-1.5">
          {["OpenAI format", "Anthropic format", "Models list"].map((f) => (
            <div key={f} className="flex items-center gap-1.5">
              <CheckCircle2 size={12} style={{ color: "rgb(var(--hudby-success-rgb))" }} />
              <span className="hudby-text text-[11px]">{f}</span>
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
      <div className="hudby-muted mb-1.5 text-[10px] font-semibold uppercase tracking-[0.08em]">{label}</div>
      <div className="flex items-center gap-2 rounded-lg border border-[rgb(var(--hudby-surface-3-rgb))] bg-[rgb(var(--hudby-surface-2-rgb))] px-3 py-2">
        <code className="hudby-mono hudby-text flex-1 truncate text-[11px]">{text}</code>
        <button onClick={onCopy} className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md transition-colors hover:bg-[rgba(var(--hudby-accent-rgb),0.08)]">
          {copied ? <Check size={12} style={{ color: "rgb(var(--hudby-success-rgb))" }} /> : <Copy size={12} className="hudby-muted" />}
        </button>
      </div>
    </div>
  );
}

function AuthRow({ header, label }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <code className="hudby-mono hudby-text truncate text-[10.5px]">{header}</code>
      <span className="hudby-muted shrink-0 rounded-md hudby-surface-3 px-1.5 py-0.5 text-[10px]">{label}</span>
    </div>
  );
}