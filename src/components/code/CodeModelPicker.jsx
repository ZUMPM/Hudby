import { useState } from "react";
import { useTheme } from "../hudby/ThemeProvider";
import { Check, ChevronDown, Search, Zap } from "lucide-react";
import ModelPriceBadge from "@/components/hudby/ModelPriceBadge";

const MODELS = [
  { id: "hudby-flash", label: "Flash" },
  { id: "hudby-pro", label: "Pro" },
];
const PROVIDER_DOMAINS = {
  openai: "openai.com", anthropic: "anthropic.com", google: "google.com", meta: "meta.com",
  "meta-llama": "meta.com", deepseek: "deepseek.com", mistral: "mistral.ai", mistralai: "mistral.ai",
  xai: "x.ai", "x-ai": "x.ai", cohere: "cohere.com", qwen: "qwen.ai", microsoft: "microsoft.com",
  perplexity: "perplexity.ai", moonshotai: "moonshot.ai", minimax: "minimax.io", nvidia: "nvidia.com",
  amazon: "amazon.com", alibaba: "alibabacloud.com", bytedance: "bytedance.com", "bytedance-seed": "bytedance.com",
  "01-ai": "01.ai", "z-ai": "z.ai", nousresearch: "nousresearch.com", deepinfra: "deepinfra.com",
  fireworks: "fireworks.ai", together: "together.ai", groq: "groq.com", cerebras: "cerebras.ai",
  sambanova: "sambanova.ai", cloudflare: "cloudflare.com", ai21: "ai21.com", ibm: "ibm.com",
  arcee: "arcee.ai", "arcee-ai": "arcee.ai",
  moonshot: "moonshot.ai",
  bytedance: "bytedance.com",
  "01ai": "01.ai",
  nous: "nousresearch.com",
  deepseek: "deepseek.com",
  arcee: "arcee.ai",
  ibm: "ibm.com",
  allenai: "allenai.org",
  stepfun: "stepfun.com",
  tencent: "tencent.com",
  baidu: "baidu.com",
  xiaomi: "mi.com",
  reka: "reka.ai",
  upstage: "upstage.ai",
  liquid: "liquid.ai",
  minimax: "minimax.io",
  nvidia: "nvidia.com",
  amazon: "amazon.com",
  perplexity: "perplexity.ai",
  cohere: "cohere.com",
  microsoft: "microsoft.com",
  ai21: "ai21.com",
  groq: "groq.com",
  cerebras: "cerebras.ai",
  sambanova: "sambanova.ai",
  deepinfra: "deepinfra.com",
  fireworks: "fireworks.ai",
  together: "together.ai",
  cloudflare: "cloudflare.com",
};
function logoFor(provider) {
  const key = String(provider || "").toLowerCase().replace(/[^a-z0-9-]/g, "");
  const domain = PROVIDER_DOMAINS[key] || `${key || "ai"}.com`;
  return `https://www.google.com/s2/favicons?domain=${domain}&sz=64`;
}
function handleLogoError(event) {
  const image = event.currentTarget;
  const fallback = image.dataset.fallback;
  const domainFallback = image.dataset.domainFallback;
  if (fallback && image.src !== fallback) { image.src = fallback; return; }
  if (domainFallback && image.src !== domainFallback) { image.src = domainFallback; return; }
  image.style.visibility = "hidden";
}

// DeepSeek keeps the original compact Flash / Pro control. OpenRouter adds a searchable catalogue.
export default function CodeModelPicker({ value, onChange, disabled, models }) {
  const { theme } = useTheme();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const rawOptions = Array.isArray(models) && models.length ? models : MODELS;
  const paidOptions = rawOptions.filter((model) => {
    const id = String(model.id || "").toLowerCase();
    const prompt = Number(model.pricing?.prompt);
    const completion = Number(model.pricing?.completion);
    const request = Number(model.pricing?.request ?? 0);
    return id !== "openrouter/free" && id !== "hudby-free" &&
      !(Number.isFinite(prompt) && prompt === 0 && Number.isFinite(completion) && completion === 0 && Number.isFinite(request) && request === 0);
  });
  const options = paidOptions.length ? paidOptions : MODELS;
  const isOpenRouter = options.some((model) => String(model.id || "").includes("/"));
  const selected = options.find((model) => model.id === value) || options[0];

  if (!isOpenRouter) {
    return (
      <div className="hudby-border inline-flex shrink-0 rounded-lg border p-0.5">
        {MODELS.map((model) => {
          const active = value === model.id;
          return (
            <button key={model.id} type="button" disabled={disabled} onClick={() => onChange(model.id)}
              className={`rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors disabled:opacity-50 ${active ? "hudby-text-bright" : "hudby-muted"}`}
              style={active ? { background: "rgba(var(--hudby-accent-rgb),0.15)" } : undefined}>
              {model.label}
            </button>
          );
        })}
      </div>
    );
  }

  const visible = options.filter((model) => {
    const query = search.trim().toLowerCase();
    return !query || [model.name, model.id, model.provider, model.description]
      .some((value) => String(value || "").toLowerCase().includes(query));
  });

  return (
    <div className="relative shrink-0">
      <button type="button" disabled={disabled} onClick={() => setOpen((current) => !current)}
        className="hudby-border hudby-surface-2 flex max-w-[190px] items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium disabled:opacity-50">
        {selected?.featured ? <Zap size={12} className="shrink-0" style={{ color: "rgb(var(--hudby-accent-rgb))" }} />
          : <img src={selected?.logo_url || logoFor(selected?.provider)} data-fallback={selected?.logo_fallback_url || ""} data-domain-fallback={logoFor(selected?.provider)} onError={handleLogoError} alt="" className="h-3.5 w-3.5 shrink-0 rounded-sm object-contain" style={theme === "dark" ? { filter: "brightness(0) invert(1)" } : undefined} loading="lazy" />}
        <span className="truncate hudby-text-bright">{selected?.name || selected?.label || value}</span>
        <ChevronDown size={12} className="shrink-0 hudby-muted" />
      </button>
      {open && <>
        <button type="button" aria-label="Close model picker" onClick={() => setOpen(false)} className="fixed inset-0 z-40 cursor-default" />
        <div className="hudby-popover-panel absolute bottom-full right-0 z-50 mb-2 flex max-h-[min(65vh,440px)] w-[min(340px,calc(100vw-32px))] flex-col rounded-xl border p-1.5 shadow-2xl hudby-border hudby-surface">
          <div className="relative mb-1.5">
            <Search size={13} className="hudby-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search models or providers…"
              className="hudby-text-bright hudby-surface-2 hudby-border w-full rounded-lg border py-2 pl-8 pr-3 text-[11.5px] outline-none" />
          </div>
          <div className="hudby-scroll min-h-0 flex-1 overflow-y-auto">
            {visible.map((model) => (
              <button key={model.id} type="button" onClick={() => { onChange(model.id); setOpen(false); setSearch(""); }}
                className="flex w-full items-start gap-2 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-[rgba(74,56,117,0.18)]">
                {model.featured ? <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md" style={{ background: "rgba(var(--hudby-accent-rgb),0.14)" }}><Zap size={12} style={{ color: "rgb(var(--hudby-accent-rgb))" }} /></span>
                  : <img src={model.logo_url || logoFor(model.provider)} data-fallback={model.logo_fallback_url || ""} data-domain-fallback={logoFor(model.provider)} onError={handleLogoError} alt="" className="mt-0.5 h-5 w-5 shrink-0 rounded-md object-contain" style={theme === "dark" ? { filter: "brightness(0) invert(1)" } : undefined} loading="lazy" />}
                <span className="min-w-0 flex-1">
                  <span className="flex min-w-0 items-center gap-2"><span className="hudby-text-bright min-w-0 flex-1 truncate text-[12px] font-medium">{model.name || model.id}</span><ModelPriceBadge model={model} models={options} /></span>
                  <span className="hudby-muted block truncate text-[10px]">{model.featured ? (model.id === "openrouter/auto-code" ? "Recommended · Coding router" : "Recommended · Auto Router") : `${model.provider || "OpenRouter"} · ${(model.supported_parameters || []).includes("tools") ? "Tools supported" : "No tool calling"}`}</span>
                </span>
                {value === model.id && <Check size={14} className="mt-1 shrink-0" style={{ color: "rgb(var(--hudby-accent-rgb))" }} />}
              </button>
            ))}
            {!visible.length && <p className="hudby-muted px-3 py-5 text-center text-[11px]">No matching models.</p>}
          </div>
        </div>
      </>}
    </div>
  );
}
