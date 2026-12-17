import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { Folder, Loader2, ArrowUpRight, Globe, Code2, ChevronLeft, ChevronRight, ExternalLink } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { listCreativeProjects } from "@/lib/creativeProjects";
import { Image as ImageIcon, Film } from "lucide-react";

const PAGE_SIZE = 8;

// Projects panel with a Webapp / Code switcher, scrollable list, and next/back pagination.
// Styled to match the connector page card aesthetic.
export default function ProjectsPanel() {
  const [tab, setTab] = useState("builder");
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(0);
  const [creative,setCreative]=useState([]);
  const [creativeLoading,setCreativeLoading]=useState(true);
  const [creativeError,setCreativeError]=useState("");
  useEffect(()=>{let live=true;listCreativeProjects().then(rows=>{if(live)setCreative(rows);}).catch(e=>{if(live)setCreativeError(e.message);}).finally(()=>{if(live)setCreativeLoading(false);});return()=>{live=false;};},[]);

  useEffect(() => {
    (async () => {
      try {
        const page = await base44.entities.CodeProject.filter(
          {},
          { sort: "-updated_date", limit: 100, fields: ["title", "mode", "status", "deployment_url", "repo_url", "updated_date"] },
        );
        setProjects(page.items || []);
      } catch { setProjects([]); }
      finally { setLoading(false); }
    })();
  }, []);

  const filtered = projects.filter((p) => p.mode === tab);
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages - 1);
  const start = currentPage * PAGE_SIZE;
  const pageItems = filtered.slice(start, start + PAGE_SIZE);

  const switchTab = (newTab) => {
    setTab(newTab);
    setPage(0);
  };

  const fmtDate = (d) => {
    if (!d) return "";
    const date = new Date(d);
    const now = new Date();
    const diff = (now - date) / 1000;
    if (diff < 60) return "just now";
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
    if (diff < 604800) return `${Math.floor(diff / 86400)}d ago`;
    return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  };

  return (
    <div className="flex flex-col">
      {/* Switcher + count */}
      <div className="mb-3 flex items-center justify-between">
        <div className="inline-flex items-center gap-1 rounded-xl border border-[rgb(var(--hudby-surface-3-rgb))] bg-[rgb(var(--hudby-surface-rgb))] p-1">
          <button
            onClick={() => switchTab("builder")}
            className="relative rounded-lg px-3.5 py-1.5 text-[13px] font-medium transition-colors"
            style={tab === "builder" ? { color: "rgb(var(--hudby-text-bright-rgb))" } : { color: "rgb(var(--hudby-muted-rgb))" }}
          >
            {tab === "builder" && (
              <span className="absolute inset-0 rounded-lg" style={{ background: "rgb(var(--hudby-surface-3-rgb))", border: "1px solid rgb(var(--hudby-border-rgb))" }} />
            )}
            <span className="relative flex items-center gap-1.5"><Globe size={12} /> Webapps</span>
          </button>
          <button
            onClick={() => switchTab("code")}
            className="relative rounded-lg px-3.5 py-1.5 text-[13px] font-medium transition-colors"
            style={tab === "code" ? { color: "rgb(var(--hudby-text-bright-rgb))" } : { color: "rgb(var(--hudby-muted-rgb))" }}
          >
            {tab === "code" && (
              <span className="absolute inset-0 rounded-lg" style={{ background: "rgb(var(--hudby-surface-3-rgb))", border: "1px solid rgb(var(--hudby-border-rgb))" }} />
            )}
            <span className="relative flex items-center gap-1.5"><Code2 size={12} /> Code</span>
          </button>
          <button onClick={()=>switchTab("creative")} className={"relative rounded-lg px-3.5 py-1.5 text-[13px] font-medium "+(tab==="creative"?"hudby-surface-3 hudby-text-bright":"hudby-muted")}>Creative</button>
        </div>
        {tab!=="creative" && !loading && filtered.length > 0 && (
          <span className="hudby-muted text-[11.5px] font-medium">
            {filtered.length} {filtered.length === 1 ? "project" : "projects"}
          </span>
        )}
      </div>

      {/* Scrollable list — shows PAGE_SIZE items before scroll */}
      <div className="hudby-scroll max-h-[420px] min-h-0 flex-1 overflow-y-auto pr-1">
        {tab==="creative" ? creativeLoading ? <div className="p-6 flex justify-center"><Loader2 size={16} className="animate-spin"/></div> : creativeError ? <p className="p-4 text-xs hudby-muted">{creativeError}</p> : !creative.length ? <div className="py-10 text-center text-xs hudby-muted">No creative projects yet. <Link to="/library" className="underline">Open Library</Link> to create one.</div> : <div className="space-y-2">{creative.map(p=><Link key={p.id} to={"/library?project="+encodeURIComponent(p.id)} className="flex items-center gap-3 rounded-xl border hudby-border hudby-surface p-3"><span className="rounded-lg hudby-surface-2 p-3">{p.kind==="image"?<ImageIcon size={17}/>:<Film size={17}/>}</span><span className="flex-1 min-w-0"><span className="block truncate text-[13px] font-semibold">{p.name}</span><span className="hudby-muted text-[11px] capitalize">{p.kind} · {fmtDate(p.createdAt)}</span></span><ArrowUpRight size={14}/></Link>)}</div> : loading ? (
          <div className="flex items-center justify-center py-10">
            <Loader2 size={16} className="animate-spin hudby-muted" />
          </div>
        ) : !filtered.length ? (
          <div className="flex flex-col items-center justify-center py-10 text-center">
            <div className="hudby-muted mb-2 flex h-10 w-10 items-center justify-center rounded-full hudby-surface-3">
              <Folder size={18} />
            </div>
            <p className="hudby-text text-[13px] font-medium">No {tab === "builder" ? "webapps" : "code projects"} yet</p>
            <p className="hudby-muted mt-0.5 text-[12px]">Head to the Code page to start building.</p>
          </div>
        ) : (
          <div className="space-y-2">
            {pageItems.map((p) => (
              <Link
                key={p.id}
                to="/code"
                className="group flex items-center gap-3 rounded-xl border border-[rgb(var(--hudby-surface-3-rgb))] bg-[rgb(var(--hudby-surface-rgb))] p-3 transition-colors duration-300 hover:border-[rgb(var(--hudby-border-rgb))] hover:bg-[rgb(var(--hudby-surface-2-rgb))]"
              >
                <div
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg"
                  style={{ background: "linear-gradient(135deg, rgba(var(--hudby-accent-rgb),0.15), rgba(var(--hudby-accent-deep-rgb),0.08))" }}
                >
                  {p.mode === "builder" ? <Globe size={15} style={{ color: "rgb(var(--hudby-accent-rgb))" }} /> : <Code2 size={15} style={{ color: "rgb(var(--hudby-accent-rgb))" }} />}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="hudby-text-bright truncate text-[13px] font-semibold">{p.title}</div>
                  <div className="hudby-muted flex items-center gap-1.5 text-[11px]">
                    <span className="capitalize">{p.status?.replace(/_/g, " ") || "idle"}</span>
                    {p.updated_date && (
                      <>
                        <span>·</span>
                        <span>{fmtDate(p.updated_date)}</span>
                      </>
                    )}
                  </div>
                </div>
                {p.deployment_url && (
                  <a
                    href={p.deployment_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className="hudby-muted hover:text-[rgb(var(--hudby-accent-rgb))] flex h-7 w-7 items-center justify-center rounded-md transition-colors hover:bg-[rgba(var(--hudby-accent-rgb),0.08)]"
                    title="Open live site"
                  >
                    <ExternalLink size={12} />
                  </a>
                )}
                <ArrowUpRight size={14} className="hudby-muted shrink-0 opacity-0 transition-opacity group-hover:opacity-100" />
              </Link>
            ))}
          </div>
        )}
      </div>

      {/* Pagination — next/back buttons */}
      {tab!=="creative" && !loading && filtered.length > PAGE_SIZE && (
        <div className="hudby-border mt-3 flex items-center justify-between border-t pt-3">
          <button
            onClick={() => setPage((p) => Math.max(0, p - 1))}
            disabled={currentPage === 0}
            className="hudby-glass-btn-ghost flex items-center gap-1 px-3 py-1.5 text-[12px] disabled:opacity-30"
          >
            <ChevronLeft size={13} /> Prev
          </button>
          <span className="hudby-muted text-[11.5px] font-medium">
            Page {currentPage + 1} of {totalPages}
          </span>
          <button
            onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
            disabled={currentPage >= totalPages - 1}
            className="hudby-glass-btn-ghost flex items-center gap-1 px-3 py-1.5 text-[12px] disabled:opacity-30"
          >
            Next <ChevronRight size={13} />
          </button>
        </div>
      )}
    </div>
  );
}