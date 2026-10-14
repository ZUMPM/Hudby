import { useState, useEffect } from "react";
import { Link2, Loader2, Globe } from "lucide-react";
import { base44 } from "@/api/base44Client";

// Scrollable list of the user's connected integrations, shown beside Documentation on Settings.
export default function ConnectedConnectors() {
  const [connectors, setConnectors] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const page = await base44.entities.ConnectorConnection.filter(
          { status: "connected" },
          { sort: "-created_date", limit: 100, fields: ["provider_name", "favicon_url", "category", "tools", "provider_url"] },
        );
        setConnectors(page.items || []);
      } catch { setConnectors([]); }
      finally { setLoading(false); }
    })();
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-8">
        <Loader2 size={16} className="animate-spin hudby-muted" />
      </div>
    );
  }

  if (!connectors.length) {
    return (
      <div className="flex flex-col items-center justify-center py-8 text-center">
        <div className="hudby-muted mb-2 flex h-10 w-10 items-center justify-center rounded-full hudby-surface-3">
          <Link2 size={18} />
        </div>
        <p className="hudby-text text-[13px] font-medium">No connectors yet</p>
        <p className="hudby-muted mt-0.5 text-[12px]">Browse the Connectors page to link your first integration.</p>
      </div>
    );
  }

  return (
    <div className="hudby-scroll max-h-[260px] min-h-0 flex-1 overflow-y-auto pr-1">
      <div className="space-y-1">
        {connectors.map((c) => (
          <div key={c.id} className="hudby-border flex items-center gap-2.5 rounded-lg border p-2.5">
            {c.favicon_url ? (
              <img src={c.favicon_url} alt={c.provider_name} width={26} height={26} className="rounded-lg" style={{ width: 26, height: 26, objectFit: "contain" }} />
            ) : (
              <div className="flex h-[26px] w-[26px] items-center justify-center rounded-lg hudby-surface-3">
                <Globe size={13} className="hudby-muted" />
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div className="hudby-text truncate text-[12.5px] font-medium">{c.provider_name}</div>
              <div className="hudby-muted truncate text-[11px]">
                {c.tools?.length ? `${c.tools.length} tools` : c.category || "Connected"}
              </div>
            </div>
            <span className="rounded-full px-2 py-0.5 text-[10px] font-medium" style={{ background: "rgba(var(--hudby-success-rgb),0.1)", color: "rgb(var(--hudby-success-rgb))" }}>
              Connected
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}