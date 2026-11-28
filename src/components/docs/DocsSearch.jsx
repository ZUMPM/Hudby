import { useState, useRef, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { allDocs } from "@/data/docs";
import { Search } from "lucide-react";

export default function DocsSearch({ className = "" }) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const ref = useRef(null);

  useEffect(() => {
    const handler = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const results = query
    ? allDocs.filter((d) =>
        d.title.toLowerCase().includes(query.toLowerCase()) ||
        d.description.toLowerCase().includes(query.toLowerCase()) ||
        d.category.toLowerCase().includes(query.toLowerCase())
      ).slice(0, 8)
    : [];

  const go = (slug) => {
    navigate(`/docs/${slug}`);
    setOpen(false);
    setQuery("");
  };

  return (
    <div ref={ref} className={`hudby-docs-search relative w-full max-w-md ${className}`}>
      <div className="hudby-surface-2 hudby-border flex items-center gap-2 rounded-lg border px-3">
        <Search size={14} className="hudby-muted shrink-0" />
        <input
          value={query}
          onChange={(e) => { setQuery(e.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => { if (e.key === "Enter" && results[0]) go(results[0].slug); }}
          placeholder="Search documentation..."
          className="hudby-text w-full bg-transparent py-2 text-[13px] focus:outline-none"
        />
        <kbd className="hudby-muted hudby-surface-3 hidden rounded px-1.5 py-0.5 text-[10px] font-medium sm:block">⌘K</kbd>
      </div>
      {open && results.length > 0 && (
        <div className="hudby-surface hudby-border absolute top-full mt-1.5 w-full overflow-hidden rounded-lg border shadow-xl z-50">
          {results.map((r) => (
            <button
              key={r.slug}
              onClick={() => go(r.slug)}
              className="hover:bg-[rgba(var(--hudby-accent-rgb),0.06)] flex w-full items-center justify-between px-3 py-2.5 text-left transition-colors"
            >
              <div>
                <div className="hudby-text-bright text-[13px] font-medium">{r.title}</div>
                <div className="hudby-muted text-[11.5px]">{r.description}</div>
              </div>
              <span className="hudby-muted ml-2 shrink-0 text-[10px] font-medium uppercase tracking-wider">{r.category}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}