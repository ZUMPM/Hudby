import { useState } from "react";
import { Check, Copy } from "lucide-react";

export default function CodeBlock({ code, label }) {
  const [copied, setCopied] = useState(false);
  const copy = () => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  return (
    <div className="hudby-docs-codeblock hudby-surface-2 hudby-border group relative my-4 rounded-lg border">
      {label && (
        <div className="hudby-border hudby-muted border-b px-3.5 py-1.5 text-[11px] font-medium uppercase tracking-wider">
          {label}
        </div>
      )}
      <button
        onClick={copy}
        className="hudby-muted hover:hudby-text absolute right-2.5 top-2.5 flex h-7 w-7 items-center justify-center rounded-md opacity-0 transition-opacity hover:bg-[rgba(var(--hudby-accent-rgb),0.08)] group-hover:opacity-100"
      >
        {copied ? <Check size={13} style={{ color: "rgb(var(--hudby-success-rgb))" }} /> : <Copy size={13} />}
      </button>
      <pre className="hudby-mono overflow-x-auto p-3.5 text-[12.5px] leading-relaxed">
        <code className="hudby-text">{code}</code>
      </pre>
    </div>
  );
}