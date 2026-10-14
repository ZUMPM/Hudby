import { useState } from "react";
import { CheckCircle2, Code2 } from "lucide-react";
import ApiHelpQuickStart from "@/components/apikeys/ApiHelpQuickStart";
import ApiHelpCopyField from "@/components/apikeys/ApiHelpCopyField";
import ApiHelpAuthentication from "@/components/apikeys/ApiHelpAuthentication";
import ApiHelpRequest from "@/components/apikeys/ApiHelpRequest";

const BASE_URL = "https://echo-ai-copy-4a59f7b3.base44.app/functions";
const ENDPOINT = `${BASE_URL}/apiChat`;
const EXAMPLE = `curl ${ENDPOINT} \\
  -H "Authorization: Bearer hudby_live_..." \\
  -H "Content-Type: application/json" \\
  -d '{"messages":[{"role":"user","content":"Hello!"}]}'`;

export default function ApiInstructions() {
  const [copied, setCopied] = useState(null);
  const copy = async (id, text) => {
    await navigator.clipboard.writeText(text);
    setCopied(id);
    setTimeout(() => setCopied(current => current === id ? null : current), 2000);
  };
  return (
    <div className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-[rgb(var(--hudby-surface-3-rgb))] bg-[rgb(var(--hudby-surface-rgb))] lg:max-h-[480px]">
      <div className="flex shrink-0 items-center gap-2.5 border-b border-[rgb(var(--hudby-surface-3-rgb))] px-3.5 py-3">
        <div className="settings-accent-icon flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"><Code2 size={14} /></div>
        <div>
          <h3 className="hudby-text-bright text-[13px] font-semibold leading-tight">Using the API</h3>
          <p className="hudby-muted mt-0.5 text-[11px]">OpenAI &amp; Anthropic compatible</p>
        </div>
      </div>
      <div className="hudby-scroll min-h-0 min-w-0 flex-1 space-y-3 overflow-y-auto p-3.5">
        <ApiHelpQuickStart />
        <div>
          <ApiHelpCopyField label="Base URL · for chat apps" text={BASE_URL} copied={copied === "url"} onCopy={() => copy("url", BASE_URL)} />
          <p className="hudby-muted mt-1 text-[11px] leading-relaxed">Chat apps append <code className="hudby-mono break-all">/v1/chat/completions</code> automatically.</p>
        </div>
        <ApiHelpCopyField label="Full endpoint · for direct requests" text={ENDPOINT} copied={copied === "ep"} onCopy={() => copy("ep", ENDPOINT)} />
        <ApiHelpAuthentication />
        <ApiHelpRequest example={EXAMPLE} copied={copied === "curl"} onCopy={() => copy("curl", EXAMPLE)} />
        <div className="hudby-muted flex flex-wrap gap-x-3 gap-y-1 text-[10.5px]">
          {["OpenAI format", "Anthropic format", "Models list"].map(format => <span key={format} className="inline-flex items-center gap-1"><CheckCircle2 size={11} className="settings-accent-text" />{format}</span>)}
        </div>
      </div>
    </div>
  );
}