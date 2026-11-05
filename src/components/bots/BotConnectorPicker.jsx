import { useState, useRef, useEffect } from "react";
import { ChevronDown, Search, Check, ChevronLeft, ChevronRight } from "lucide-react";
import { CATALOG } from "@/lib/connectorCatalog";
import Favicon from "@/components/connectors/Favicon";

// Multi-select dropdown of catalog connectors. Selected ones show as favicons on the bot card.
export default function BotConnectorPicker({ value = [], onChange }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [page, setPage] = useState(0);
  const ref = useRef(null);
  const selected = new Set(value);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  const filtered = CATALOG.filter((p) => p.name.toLowerCase().includes(q.toLowerCase())).slice(0, 80);
  const pageCount = Math.max(1, Math.ceil(filtered.length / 15));
  const visible = filtered.slice(page * 15, (page + 1) * 15);
  const toggle = (id) => onChange(selected.has(id) ? value.filter((v) => v !== id) : [...value, id]);

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="hudby-border hudby-surface-2 hudby-text flex w-full items-center justify-between rounded-lg border px-3 py-2 text-[13px] focus:outline-none focus:border-[rgba(var(--hudby-accent-rgb),0.4)]"
      >
        <span className="flex items-center gap-2 truncate">
          {value.length > 0 ? (
            <>
              <span className="flex items-center -space-x-1.5">
                {value.slice(0, 5).map((id) => {
                  const p = CATALOG.find((c) => c.id === id);
                  return p ? <Favicon key={id} domain={p.domain} size={18} /> : null;
                })}
              </span>
              <span className="hudby-text">{value.length} connector{value.length > 1 ? "s" : ""}</span>
            </>
          ) : (
            <span className="hudby-muted">None specified</span>
          )}
        </span>
        <ChevronDown size={14} className="hudby-muted shrink-0" />
      </button>
      {open && (
        <div className="hudby-surface hudby-border absolute z-50 mt-1 w-full rounded-lg border p-2 shadow-xl">
          <div className="relative mb-2">
            <Search size={13} className="hudby-muted absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              value={q}
              onChange={(e) => { setQ(e.target.value); setPage(0); }}
              placeholder="Search connectors..."
              className="hudby-text hudby-border hudby-surface-2 w-full rounded-md border py-1.5 pl-8 pr-2 text-[12px] focus:outline-none"
              autoFocus
            />
          </div>
          <div className="hudby-scroll max-h-56 overflow-y-auto">
            {visible.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => toggle(p.id)}
                className="flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left transition-colors hover:bg-[rgba(var(--hudby-accent-rgb),0.08)]"
              >
                <Favicon domain={p.domain} size={20} />
                <span className="hudby-text flex-1 truncate text-[12.5px]">{p.name}</span>
                {selected.has(p.id) && <Check size={14} style={{ color: "rgb(var(--hudby-accent-rgb))" }} />}
              </button>
            ))}
            {filtered.length === 0 && <p className="hudby-muted px-2 py-2 text-[12px]">No connectors found</p>}
          </div>
          {filtered.length > 15 && (
            <div className="flex items-center justify-between border-t pt-1.5 hudby-border">
              <span className="hudby-muted text-[9px]">{page * 15 + 1}–{Math.min((page + 1) * 15, filtered.length)} of {filtered.length}</span>
              <div className="flex items-center gap-1">
                <button type="button" onClick={() => setPage((p) => Math.max(0, p - 1))} disabled={page === 0} className="hudby-muted flex items-center gap-1 px-1.5 py-1 text-[9px] disabled:opacity-30"><ChevronLeft size={11} /> Prev</button>
                <span className="hudby-muted text-[9px]">{page + 1}/{pageCount}</span>
                <button type="button" onClick={() => setPage((p) => Math.min(pageCount - 1, p + 1))} disabled={page >= pageCount - 1} className="hudby-muted flex items-center gap-1 px-1.5 py-1 text-[9px] disabled:opacity-30">Next <ChevronRight size={11} /></button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}