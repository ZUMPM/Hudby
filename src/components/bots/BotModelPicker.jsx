import { useMemo, useState } from "react";
import { Check, ChevronDown, Search, X } from "lucide-react";
import { providerLogo } from "@/components/hudby/ChatComposer";

export default function BotModelPicker({ value = "", options = [], onChange }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const selected = options.find((model) => model.id === value);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return options.filter((model) => {
      const id = String(model.id || "");
      const provider = String(model.provider || id.split("/")[0] || "");
      const name = String(model.name || model.label || id);
      const normalizedName = name.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
      const isHudby = id.startsWith("hudby-") || provider.toLowerCase() === "hudby" || provider.toLowerCase() === "openrouter";
      const prompt = Number(model.pricing?.prompt);
      const completion = Number(model.pricing?.completion);
      const request = Number(model.pricing?.request ?? 0);
      const freeModel = ["openrouter/free", "hudby-free"].includes(id.toLowerCase()) ||
        (Number.isFinite(prompt) && prompt === 0 && Number.isFinite(completion) && completion === 0 && Number.isFinite(request) && request === 0);
      const hiddenHudbyModel = isHudby && ["auto router beta", "body builder beta"].includes(normalizedName);
      return !freeModel && !hiddenHudbyModel && (!q || `${name} ${provider} ${id}`.toLowerCase().includes(q));
    }).slice(0, 100);
  }, [options, query]);
  const label = selected?.name || selected?.label || (value ? value.split("/").pop() : "Use chat default");
  return (
    <div className="min-w-0">
      <label className="hudby-muted mb-1 block text-[11px] font-medium">AI model <span className="opacity-60">· Optional</span></label>
      <div className="relative">
        <button type="button" onClick={() => setOpen((current) => !current)} className="hudby-border hudby-surface-2 hudby-text flex w-full min-w-0 items-center gap-2 rounded-lg border px-3 py-2 text-left text-[12px] transition-colors hover:border-[rgba(var(--hudby-accent-rgb),0.4)]">
          {selected ? <img src={providerLogo(selected.provider || String(selected.id).split("/")[0])} alt="" className="h-4 w-4 shrink-0 rounded object-contain" /> : <span className="h-4 w-4 shrink-0 rounded bg-[rgba(var(--hudby-muted-rgb),0.12)]" />}
          <span className="min-w-0 flex-1 truncate">{label}</span><ChevronDown size={13} className="hudby-muted shrink-0" />
        </button>
        {open && <>
          <button type="button" aria-label="Close model list" className="fixed inset-0 z-40 cursor-default" onClick={() => setOpen(false)} />
          <div className="hudby-popover-panel absolute left-0 top-full z-50 mt-2 flex max-h-72 w-[min(340px,calc(100vw-56px))] flex-col overflow-hidden rounded-xl border p-1.5 shadow-2xl">
            <div className="flex items-center gap-2 px-2 pb-1.5 pt-1"><Search size={13} className="hudby-muted shrink-0" /><input autoFocus value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search models or providers…" className="hudby-text min-w-0 flex-1 bg-transparent py-1 text-[12px] outline-none" />{query && <button type="button" onClick={() => setQuery("")} className="hudby-muted"><X size={12} /></button>}</div>
            <div className="hudby-scroll min-h-0 flex-1 overflow-y-auto">
              <button type="button" onClick={() => { onChange?.("", ""); setOpen(false); setQuery(""); }} className="hudby-text flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-[12px] hover:bg-[rgba(var(--hudby-accent-rgb),0.08)]"><span>Use chat default</span>{!value && <Check size={13} className="text-[rgb(var(--hudby-accent-rgb))]" />}</button>
              {filtered.map((model) => {
                const id = String(model.id || ""), name = model.name || model.label || id, provider = model.provider || id.split("/")[0] || "AI";
                return <button key={id} type="button" onClick={() => { onChange?.(id, name); setOpen(false); setQuery(""); }} className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left hover:bg-[rgba(var(--hudby-accent-rgb),0.08)]"><img src={providerLogo(provider)} alt="" className="h-4 w-4 shrink-0 rounded object-contain" /><span className="min-w-0 flex-1"><span className="hudby-text-bright block truncate text-[12px] font-medium">{name}</span><span className="hudby-muted block truncate text-[10px]">{provider}</span></span>{value === id && <Check size={13} className="shrink-0 text-[rgb(var(--hudby-accent-rgb))]" />}</button>;
              })}
              {!filtered.length && <p className="hudby-muted px-3 py-6 text-center text-[11px]">No models found.</p>}
            </div>
          </div>
        </>}
      </div>
    </div>
  );
}
