import { useState } from "react";
import { CheckCircle2, Code2 } from "lucide-react";
import SurfacePanel from "@/components/hudby/SurfacePanel";
import ApiHelpQuickStart from "@/components/apikeys/ApiHelpQuickStart";
import ApiHelpCopyField from "@/components/apikeys/ApiHelpCopyField";
import ApiHelpAuthentication from "@/components/apikeys/ApiHelpAuthentication";
import ApiHelpRequest from "@/components/apikeys/ApiHelpRequest";

const ORIGIN = typeof window !== "undefined" ? window.location.origin : "";
const BASE_URL = `${ORIGIN}/functions`;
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
    <SurfacePanel icon={Code2} title="Using the API" subtitle="OpenAI & Anthropic compatible"
      className="api-guide-panel lg:h-[460px]" scrollClassName="lg:flex-1 lg:overflow-y-auto lg:pr-1"
      footer={<div className="hudby-muted flex flex-wrap gap-1.5 text-[11px]">
        {["OpenAI format", "Anthropic format", "Models list"].map(format => <span key={format} className="hudby-surface-3 inline-flex items-center gap-1 rounded-md px-1.5 py-0.5"><CheckCircle2 size={11} />{format}</span>)}
      </div>}>
      <div className="space-y-4">
        <ApiHelpQuickStart />
        <div>
          <ApiHelpCopyField label="Base URL · for chat apps" text={BASE_URL} copied={copied === "url"} onCopy={() => copy("url", BASE_URL)} />
          <p className="hudby-muted mt-1.5 text-[11px] leading-relaxed">Chat apps append <code className="hudby-mono break-all">/v1/chat/completions</code> automatically.</p>
        </div>
        <ApiHelpCopyField label="Full endpoint · for direct requests" text={ENDPOINT} copied={copied === "ep"} onCopy={() => copy("ep", ENDPOINT)} />
        <ApiHelpAuthentication />
        <ApiHelpRequest example={EXAMPLE} copied={copied === "curl"} onCopy={() => copy("curl", EXAMPLE)} />
      </div>
    </SurfacePanel>
  );
}