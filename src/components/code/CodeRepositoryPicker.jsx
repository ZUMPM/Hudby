import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import Favicon from "@/components/connectors/Favicon";
import { AnimatePresence, motion } from "framer-motion";
import { AlertCircle, Check, ChevronDown, GitBranch, Github, Loader2, Search } from "lucide-react";
import { base44 } from "@/api/base44Client";

export default function CodeRepositoryPicker({ connected, currentRepository, onSelect, disabled, excludeRepositories = [] }) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [repositories, setRepositories] = useState([]);
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [selected, setSelected] = useState(null);
  const rootRef = useRef(null);

  useEffect(() => {
    const close = (event) => { if (rootRef.current && !rootRef.current.contains(event.target)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const loadRepositories = async () => {
    if (loading || repositories.length) return;
    setLoading(true);
    setError("");
    try {
      const response = await base44.functions.invoke("codeBuilder", { action: "list_code_repositories" });
      const data = response?.data ?? response;
      if (data?.error) throw new Error(data.error);
      setRepositories(data?.repositories || []);
    } catch (err) {
      setError(err?.message || "Could not load GitHub repositories.");
    } finally {
      setLoading(false);
    }
  };

  const filtered = useMemo(() => {
    const excluded = new Set((excludeRepositories || []).filter(Boolean));
    const available = repositories.filter((repo) => !excluded.has(repo.full_name));
    const query = search.trim().toLowerCase();
    if (!query) return available;
    return available.filter((repo) =>
      String(repo.full_name || "").toLowerCase().includes(query) ||
      String(repo.description || "").toLowerCase().includes(query)
    );
  }, [repositories, search, excludeRepositories]);

  const toggle = () => {
    if (!connected) { navigate("/settings?section=connectors"); return; }
    const next = !open;
    setOpen(next);
    if (next) loadRepositories();
  };

  return (
    <div className="relative" ref={rootRef}>
      <button type="button" onClick={toggle} disabled={disabled} className="hudby-surface-2 hudby-border flex h-9 max-w-[220px] shrink-0 items-center gap-2 rounded-xl border px-3 text-[11.5px] font-medium hudby-text transition-all hover:border-[rgba(var(--hudby-accent-rgb),0.4)] hover:bg-white/[0.05] disabled:opacity-40">
        <Favicon domain="github.com" size={15} />
        <span className="truncate">{connected ? (currentRepository || selected?.full_name || "Repositories") : "Connect GitHub"}</span>
        <ChevronDown size={12} className="hudby-muted" />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ opacity: 0, y: 5, scale: .985 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 5, scale: .985 }} transition={{ duration: .13 }} className="hudby-surface hudby-border absolute right-0 top-full z-[90] mt-2 w-[360px] max-w-[calc(100vw-24px)] overflow-hidden rounded-xl border shadow-2xl" style={{ boxShadow: "0 18px 55px rgba(0,0,0,.42)" }}>
            <div className="hudby-border border-b p-2.5">
              <div className="flex items-center justify-between gap-2 pb-2">
                <div className="flex items-center gap-2 text-[12px] font-semibold hudby-text-bright"><Github size={14} /> GitHub repositories</div>
                <a href="/settings?section=connectors" className="hudby-muted text-[10px] transition-colors hover:text-white">Manage access ↗</a>
              </div>
              <div className="relative">
                <Search size={13} className="hudby-muted pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search repositories..." className="hudby-input h-8 w-full rounded-lg pl-8 pr-3 text-[12px]" />
              </div>
            </div>
            <div className="hudby-scroll max-h-[380px] overflow-y-auto p-1.5">
              {!connected ? (
                <div className="px-3 py-6 text-center">
                  <AlertCircle size={17} className="mx-auto mb-2 hudby-muted" />
                  <p className="text-[11.5px] hudby-text-bright">GitHub is not connected.</p>
                  <p className="hudby-muted mt-1 text-[10.5px]">Connect GitHub and grant access to the repositories you want Hudby to use.</p>
                  <button type="button" onClick={() => navigate("/settings?section=connectors")} className="hudby-glass-btn mt-3 inline-flex h-8 items-center gap-2 px-3 text-[11px]"><Github size={13} /> Open GitHub settings</button>
                </div>
              ) : loading ? (
                <div className="flex items-center justify-center gap-2 py-8 text-[11px] hudby-muted"><Loader2 size={14} className="animate-spin" /> Loading repositories...</div>
              ) : error ? (
                <div className="px-3 py-6 text-center text-[11px] text-red-300">{error}</div>
              ) : filtered.length ? filtered.map((repo) => (
                <button type="button" key={repo.full_name} onClick={() => { setSelected(repo); setOpen(false); setSearch(""); onSelect?.(repo); }} className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left hover:bg-white/[0.06]">
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/[0.05]"><Github size={14} className="hudby-muted" /></div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[11.5px] font-medium hudby-text-bright">{repo.full_name}</div>
                    <div className="mt-0.5 flex items-center gap-1.5 hudby-muted text-[10px]"><GitBranch size={10} /> {repo.default_branch || "main"} {repo.private ? "· Private" : "· Public"}</div>
                  </div>
                  {selected?.full_name === repo.full_name && <Check size={13} style={{ color: "rgb(var(--hudby-accent-rgb))" }} />}
                </button>
              )) : (
                <p className="hudby-muted px-3 py-6 text-center text-[11px]">{search ? "No repositories match your search." : "No unused repositories are available."}</p>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
