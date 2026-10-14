import { Loader2, Check, AlertCircle, ArrowRight } from "lucide-react";

const ERROR_STEPS = [
  "Go back to Connectors and click Connect on this service again.",
  "Sign in with an account that has access, and approve every permission it asks for.",
  "If the service offers personal access tokens, you can connect with one from \"Add your own\" instead.",
];

const VIEW = {
  processing: { icon: Loader2, tone: "--hudby-accent-rgb", title: "Completing sign-in" },
  success: { icon: Check, tone: "--hudby-success-rgb", title: "Connected" },
  error: { icon: AlertCircle, tone: "--hudby-danger-rgb", title: "The connection didn't finish" },
};

// Result of a connector sign-in, shown on the page the provider sends the user back to.
export default function CallbackResultCard({ result }) {
  const { icon: Icon, tone, title } = VIEW[result.status];
  return (
    <div className="hudby-surface hudby-border w-full max-w-md rounded-2xl border p-6">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl" style={{ background: `rgb(var(${tone}) / 0.12)` }}>
          <Icon size={18} className={result.status === "processing" ? "animate-spin" : ""} style={{ color: `rgb(var(${tone}))` }} />
        </div>
        <div className="min-w-0">
          <p className="hudby-text-bright text-[15px] font-semibold">{title}</p>
          <p className="hudby-muted text-[12.5px]">{result.message || "Connecting your account securely..."}</p>
        </div>
      </div>
      {result.status === "error" && (
        <ol className="hudby-text mt-5 list-decimal space-y-1.5 pl-5 text-[12.5px]">
          {ERROR_STEPS.map((s) => <li key={s}>{s}</li>)}
        </ol>
      )}
      {result.status === "success" && result.inTab && (
        <p className="hudby-muted mt-4 text-[12.5px]">You can close this tab and go back to Hudby. Your connector is ready.</p>
      )}
      {result.status !== "processing" && (
        <a href="/connectors" className="hudby-glass-btn group mt-5 px-4 py-2 text-[13px]">
          Open Connectors <ArrowRight size={13} className="transition-transform group-hover:translate-x-0.5" />
        </a>
      )}
    </div>
  );
}