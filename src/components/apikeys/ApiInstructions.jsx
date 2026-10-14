import { useState } from "react";
import { Code, Copy, Check, Terminal, CheckCircle2, ArrowRight } from "lucide-react";

const APP_URL = "https://echo-ai-copy-4a59f7b3.base44.app";
const BASE_URL = `${APP_URL}/functions`;
const ENDPOINT = `${APP_URL}/functions/apiChat`;

// Enhanced API instructions panel — idiot-proof, step-by-step, laid out perfectly.
export default function ApiInstructions() {
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [copiedEndpoint, setCopiedEndpoint] = useState(false);
  const [copiedCurl, setCopiedCurl] = useState(false);

  const copy = (text, setter) => { navigator.clipboard.writeText(text); setter(true); setTimeout(() => setter(false), 2000); };

  const curlExample = `curl ${ENDPOINT} \\
  -H "Authorization: Bearer hudby_live_..." \\
  -H "Content-Type: application/json" \\
  -d '{"messages":[{"role":"user","content":"Hello!"}]}'`;

  return (
    <div className="hudby-surface hudby-border flex h-full flex-col overflow-hidden rounded-2xl border">
      {/* Header */}
      <div className="hudby-border flex items-center gap-2.5 border-b px-4 py-3.5" style={{ borderColor: "rgba(var(--hudby-border-rgb),0.6)" }}>
        <div className="flex h-8 w-8 items-center justify-center rounded-lg" style={{ background: "rgba(var(--hudby-accent-rgb),0.1)" }}>
          <Code size={15} style={{ color: "rgb(var(--hudby-accent-rgb))" }} />
        </div>
        <div>
          <h3 className="hudby-text-bright text-[14px] font-semibold">Using the API</h3>
          <p className="hudby-muted text-[11.5px]">OpenAI &amp; Anthropic compatible</p>
        </div>
      </div>

      <div className="hudby-scroll flex-1 overflow-y-auto px-4 py-4">
        {/* Quick start steps */}
        <div className="space-y-2.5">
          <StepRow num={1} title="Copy your base URL" desc="Paste it into your chat app or tool" />
          <StepRow num={2} title="Enter your API key" desc="Use the key you created above" />
          <StepRow num={3} title="Start sending requests" desc="That's it — the API handles the rest" />
        </div>

        {/* Base URL */}
        <div className="mt-4">
          <Label>Base URL</Label>
          <CopyRow text={BASE_URL} copied={copiedUrl} onCopy={() => copy(BASE_URL, setCopiedUrl)} />
          <p className="hudby-muted mt-1.5 text-[11px] leading-relaxed">
            Chat apps (NextChat, LibreChat, n8n) append <code className="hudby-mono hudby-text">/v1/chat/completions</code> automatically.
          </p>
        </div>

        {/* Full endpoint */}
        <div className="mt-3.5">
          <Label>Full endpoint</Label>
          <CopyRow text={ENDPOINT} copied={copiedEndpoint} onCopy={() => copy(ENDPOINT, setCopiedEndpoint)} />
        </div>

        {/* Auth headers */}
        <div className="mt-3.5 rounded-lg border p-3" style={{ borderColor: "rgba(var(--hudby-border-rgb),0.5)", background: "rgba(var(--hudby-surface-2-rgb),0.5)" }}>
          <Label>Authentication</Label>
          <div className="space-y-1.5">
            <HeaderRow header="Authorization: Bearer hudby_live_..." label="OpenAI standard" />
            <HeaderRow header="x-api-key: hudby_live_..." label="Anthropic / generic" />
          </div>
        </div>

        {/* Example */}
        <div className="mt-3.5">
          <Label>Example request</Label>
          <div className="relative rounded-lg border p-3" style={{ borderColor: "rgba(var(--hudby-border-rgb),0.5)", background: "rgba(var(--hudby-surface-2-rgb),0.5)" }}>
            <button
              onClick={() => copy(curlExample, setCopiedCurl)}
              className="hudby-muted hover:hudby-text absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-md transition-colors hover:bg-[rgba(var(--hudby-accent-rgb),0.08)]"
            >
              {copiedCurl ? <Check size={12} style={{ color: "rgb(var(--hudby-success-rgb))" }} /> : <Copy size={12} />}
            </button>
            <pre className="hudby-mono hudby-scroll overflow-x-auto pr-7 text-[10.5px] leading-relaxed hudby-text">
{curlExample}
            </pre>
          </div>
        </div>

        {/* Compatibility */}
        <div className="mt-3.5 space-y-1.5">
          <Label>Supported formats</Label>
          <CompatRow text="OpenAI — /v1/chat/completions" />
          <CompatRow text="Anthropic — /v1/messages & /messages" />
          <CompatRow text="Models — /v1/models" />
        </div>
      </div>
    </div>
  );
}

function StepRow({ num, title, desc }) {
  return (
    <div className="flex items-start gap-2.5">
      <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold" style={{ background: "rgba(var(--hudby-accent-rgb),0.1)", color: "rgb(var(--hudby-accent-rgb))" }}>
        {num}
      </div>
      <div className="min-w-0 flex-1">
        <div className="hudby-text text-[12.5px] font-medium">{title}</div>
        <div className="hudby-muted text-[11px]">{desc}</div>
      </div>
    </div>
  );
}

function Label({ children }) {
  return <div className="hudby-muted mb-1.5 text-[10px] font-semibold uppercase tracking-[0.08em]">{children}</div>;
}

function CopyRow({ text, copied, onCopy }) {
  return (
    <div className="hudby-surface-2 hudby-border flex items-center gap-2 rounded-lg border px-3 py-2">
      <code className="hudby-mono hudby-text flex-1 truncate text-[11.5px]">{text}</code>
      <button onClick={onCopy} className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md transition-colors hover:bg-[rgba(var(--hudby-accent-rgb),0.08)]">
        {copied ? <Check size={12} style={{ color: "rgb(var(--hudby-success-rgb))" }} /> : <Copy size={12} className="hudby-muted" />}
      </button>
    </div>
  );
}

function HeaderRow({ header, label }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <code className="hudby-mono hudby-text truncate text-[10.5px]">{header}</code>
      <span className="hudby-muted shrink-0 text-[10px]">{label}</span>
    </div>
  );
}

function CompatRow({ text }) {
  return (
    <div className="flex items-center gap-2">
      <CheckCircle2 size={13} className="shrink-0" style={{ color: "rgb(var(--hudby-success-rgb))" }} />
      <span className="hudby-text text-[11.5px]">{text}</span>
    </div>
  );
}