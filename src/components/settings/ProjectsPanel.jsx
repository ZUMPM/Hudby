import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { Folder, Loader2, ArrowUpRight, Globe, Code2 } from "lucide-react";
import { base44 } from "@/api/base44Client";

// Projects panel with a Webapp / Code switcher. Clicking a project navigates to the Code page.
export default function ProjectsPanel() {
  const [tab, setTab] = useState("builder");
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);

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

  return (
    <div className="flex flex-col">
      {/* Switcher */}
      <div className="hudby-switcher mb-3 self-start">
        <button
          onClick={() => setTab("builder")}
          className={`hudby-switcher-item relative ${tab === "builder" ? "is-active" : ""}`}
        >
          {tab === "builder" && <span className="hudby-switcher-pill" />}
          <span className="relative flex items-center gap-1.5"><Globe size={12} /> Webapps</span>
        </button>
        <button
          onClick={() => setTab("code")}
          className={`hudby-switcher-item relative ${tab === "code" ? "is-active" : ""}`}
        >
          {tab === "code" && <span className="hudby-switcher-pill" />}
          <span className="relative flex items-center gap-1.5"><Code2 size={12} /> Code</span>
        </button>
      </div>

      <div className="hudby-scroll max-h-[260px] min-h-0 flex-1 overflow-y-auto pr-1">
        {loading ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 size={16} className="animate-spin hudby-muted" />
          </div>
        ) : !filtered.length ? (
          <div className="flex flex-col items-center justify-center py-8 text-center">
            <div className="hudby-muted mb-2 flex h-10 w-10 items-center justify-center rounded-full hudby-surface-3">
              <Folder size={18} />
            </div>
            <p className="hudby-text text-[13px] font-medium">No {tab === "builder" ? "webapps" : "code projects"} yet</p>
            <p className="hudby-muted mt-0.5 text-[12px]">Head to the Code page to start building.</p>
          </div>
        ) : (
          <div className="space-y-1">
            {filtered.map((p) => (
              <Link
                key={p.id}
                to="/code"
                className="hudby-border group flex items-center gap-2.5 rounded-lg border p-2.5 transition-colors hover:bg-[rgba(var(--hudby-accent-rgb),0.05)]"
              >
                <div className="flex h-8 w-8 items-center justify-center rounded-lg" style={{ background: "rgba(var(--hudby-accent-rgb),0.08)" }}>
                  {p.mode === "builder" ? <Globe size={14} style={{ color: "rgb(var(--hudby-accent-rgb))" }} /> : <Code2 size={14} style={{ color: "rgb(var(--hudby-accent-rgb))" }} />}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="hudby-text truncate text-[12.5px] font-medium">{p.title}</div>
                  <div className="hudby-muted truncate text-[11px] capitalize">{p.status?.replace(/_/g, " ") || "idle"}</div>
                </div>
                <ArrowUpRight size={13} className="hudby-muted opacity-0 transition-opacity group-hover:opacity-100" />
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}