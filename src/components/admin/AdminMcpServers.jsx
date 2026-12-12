import { useCallback, useEffect, useMemo, useState } from "react";
import { Plus, RefreshCw, Pencil, Trash2, Plug, Loader2, AlertCircle, Check, ScanSearch, Search, ChevronLeft, ChevronRight, Lock, ExternalLink } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { CATALOG } from "@/lib/connectorCatalog";

const EMPTY = { name: "", server_url: "", description: "", category: "Other", docs_url: "", setup_instructions: "", is_active: true };
const CONNECTOR_PAGE_SIZE = 25;

function getBaseDomain(hostname = "") {
  const host = String(hostname).toLowerCase().replace(/^www\./, "");
  if (host.includes(":") || /^\d{1,3}(?:\.\d{1,3}){3}$/.test(host)) return host;
  const parts = host.split(".").filter(Boolean);
  if (parts.length <= 2) return host;
  const compoundSuffixes = new Set(["co.uk", "org.uk", "ac.uk", "com.au", "net.au", "org.au", "co.nz", "com.br", "com.mx", "co.jp", "co.in", "com.sg", "com.tr", "com.cn", "com.hk", "com.tw", "com.my", "co.za"]);
  const suffix = parts.slice(-2).join(".");
  return parts.slice(compoundSuffixes.has(suffix) ? -3 : -2).join(".");
}

function Pager({ page, pages, onChange }) {
  if (pages <= 1) return null;
  return (
    <div className="mt-4 flex items-center justify-between gap-3 border-t hudby-border pt-3">
      <span className="hudby-muted text-xs">Page {page} of {pages}</span>
      <div className="flex gap-2">
        <button type="button" onClick={() => onChange(page - 1)} disabled={page <= 1} className="hudby-glass-btn flex items-center gap-1 rounded-lg px-3 py-2 text-xs disabled:opacity-40"><ChevronLeft size={13}/>Previous</button>
        <button type="button" onClick={() => onChange(page + 1)} disabled={page >= pages} className="hudby-glass-btn flex items-center gap-1 rounded-lg px-3 py-2 text-xs disabled:opacity-40">Next<ChevronRight size={13}/></button>
      </div>
    </div>
  );
}

export default function AdminMcpServers() {
  const [servers, setServers] = useState([]);
  const [builtinOverrides, setBuiltinOverrides] = useState([]);
  const [form, setForm] = useState(EMPTY);
  const [editingId, setEditingId] = useState(null);
  const [editingBuiltinId, setEditingBuiltinId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [inspectingId, setInspectingId] = useState(null);
  const [connectorSearch, setConnectorSearch] = useState("");
  const [connectorCategory, setConnectorCategory] = useState("all");
  const [connectorType, setConnectorType] = useState("all");
  const [connectorPage, setConnectorPage] = useState(1);

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const result = await base44.functions.invoke("adminMcpRegistry", { action: "list", include_inactive: true });
      const invocationError = Reflect.get(result || {}, "error");
      if (invocationError) throw invocationError;
      const data = result.data ?? result;
      setServers(Array.isArray(data.servers) ? data.servers : []);
      setBuiltinOverrides(Array.isArray(data.builtin_overrides) ? data.builtin_overrides : []);
    } catch (e) {
      setError(e?.response?.data?.error || e?.message || "Unable to load MCP servers.");
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  const allConnectors = useMemo(() => {
    const overrideById = new Map(builtinOverrides.map((item) => [item.provider_id, item]));
    const builtIns = CATALOG.map((provider) => {
      const override = overrideById.get(provider.id);
      let domain = provider.domain;
      try { if (override?.server_url) domain = new URL(override.server_url).hostname; } catch {}
      return {
        ...provider,
        ...(override ? {
          name: override.name || provider.name,
          description: override.description ?? provider.description,
          category: override.category || provider.category,
          mcp_url: override.server_url || null,
          server_url: override.server_url || "",
          docs_url: override.docs_url ?? provider.docs_url,
          setup_instructions: override.setup_instructions ?? provider.setup_instructions,
        } : {}),
        domain,
        builtinOverride: override || null,
        is_deleted: override?.is_deleted === true,
        rowId: `builtin:${provider.id}`,
        connectorType: "built-in",
        is_active: override?.is_deleted !== true,
      };
    });
    const custom = servers.map((server) => {
      let hostname = "";
      try { hostname = new URL(server.server_url).hostname; } catch {}
      return {
        ...server,
        id: `managed_${server.id}`,
        rowId: `mcp:${server.id}`,
        name: server.name,
        domain: getBaseDomain(hostname),
        connectorType: "managed",
        managedServer: server,
      };
    });
    return [...builtIns, ...custom].sort((a, b) => a.name.localeCompare(b.name));
  }, [servers, builtinOverrides]);

  const connectorCategories = useMemo(() =>
    [...new Set(allConnectors.map((item) => item.category).filter(Boolean))].sort((a, b) => a.localeCompare(b)),
  [allConnectors]);

  const filteredConnectors = useMemo(() => {
    const q = connectorSearch.trim().toLowerCase();
    return allConnectors.filter((item) => {
      const searchValues = [item.name, item.id, item.domain, item.description, item.category, item.server_url, item.server_info?.name];
      const matchesSearch = !q || searchValues.some((value) => String(value || "").toLowerCase().includes(q));
      const matchesCategory = connectorCategory === "all" || item.category === connectorCategory;
      const matchesType = connectorType === "all" ||
        (connectorType === "built-in" && item.connectorType === "built-in") ||
        (connectorType === "builtin-hidden" && item.connectorType === "built-in" && item.is_deleted) ||
        (connectorType === "managed-visible" && item.connectorType === "managed" && item.is_active !== false) ||
        (connectorType === "managed-hidden" && item.connectorType === "managed" && item.is_active === false);
      return matchesSearch && matchesCategory && matchesType;
    });
  }, [allConnectors, connectorSearch, connectorCategory, connectorType]);

  const connectorPages = Math.max(1, Math.ceil(filteredConnectors.length / CONNECTOR_PAGE_SIZE));
  const visibleConnectors = filteredConnectors.slice((connectorPage - 1) * CONNECTOR_PAGE_SIZE, connectorPage * CONNECTOR_PAGE_SIZE);

  const updateField = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const reset = () => { setForm(EMPTY); setEditingId(null); setEditingBuiltinId(null); setError(""); setNotice(""); };

  const submit = async (event) => {
    event.preventDefault(); setSaving(true); setError(""); setNotice("");
    try {
      const wasEditingBuiltin = !!editingBuiltinId;
      const wasEditing = !!editingId;
      const result = await base44.functions.invoke("adminMcpRegistry", wasEditingBuiltin
        ? { action: "update_builtin", provider_id: editingBuiltinId, ...form, is_deleted: !form.is_active }
        : {
            action: wasEditing ? "update" : "create",
            ...(wasEditing ? { id: editingId } : {}),
            ...form,
          });
      const invocationError = Reflect.get(result || {}, "error");
      if (invocationError) throw invocationError;
      const data = result.data ?? result;
      if (!data.success) throw new Error(data.error || "Unable to save MCP server.");
      reset();
      setNotice(wasEditingBuiltin ? "Built-in connector updated." : wasEditing ? "MCP server updated." : "MCP server added.");
      await load();
    } catch (e) {
      setError(e?.response?.data?.error || e?.message || "Unable to save MCP server.");
    } finally { setSaving(false); }
  };

  const inspect = async (server) => {
    setInspectingId(server.id); setError(""); setNotice("");
    try {
      const result = await base44.functions.invoke("adminMcpRegistry", { action: "inspect", id: server.id });
      const invocationError = Reflect.get(result || {}, "error");
      if (invocationError) throw invocationError;
      const data = result.data ?? result;
      if (!data.success) throw new Error(data.error || "Unable to inspect MCP server.");
      setNotice(data.inspection?.needs_auth
        ? "Server requires authentication before its MCP details can be discovered."
        : `MCP server inspected: ${data.inspection?.tools?.length || 0} tools discovered.`);
      await load();
    } catch (e) {
      setError(e?.response?.data?.error || e?.message || "Unable to inspect MCP server.");
    } finally { setInspectingId(null); }
  };

  const edit = (server) => {
    setEditingBuiltinId(null);
    setEditingId(server.id);
    setForm({
      name: server.name || "", server_url: server.server_url || "",
      description: server.description || "", category: server.category || "Other",
      docs_url: server.docs_url || "", setup_instructions: server.setup_instructions || "",
      is_active: server.is_active !== false,
    });
    setError(""); setNotice("");
  };

  const remove = async (server) => {
    if (!window.confirm(`Delete ${server.name}? This only removes its Discover listing. Existing user connections and credentials are not changed.`)) return;
    setDeletingId(server.id); setError(""); setNotice("");
    try {
      const result = await base44.functions.invoke("adminMcpRegistry", { action: "delete", id: server.id });
      const invocationError = Reflect.get(result || {}, "error");
      if (invocationError) throw invocationError;
      const data = result.data ?? result;
      if (!data.success) throw new Error(data.error || "Unable to delete MCP server.");
      if (editingId === server.id) reset();
      setNotice("MCP server removed. Existing user connections remain unchanged.");
      await load();
    } catch (e) {
      setError(e?.response?.data?.error || e?.message || "Unable to delete MCP server.");
    } finally { setDeletingId(null); }
  };

  const editBuiltin = (item) => {
    setEditingId(null);
    setEditingBuiltinId(item.id);
    setForm({
      name: item.name || "", server_url: item.mcp_url || "", description: item.description || "",
      category: item.category || "Other", docs_url: item.docs_url || "",
      setup_instructions: item.setup_instructions || "", is_active: item.is_deleted !== true,
    });
    setError(""); setNotice("");
  };

  const manageBuiltin = async (item, remove = false) => {
    if (item.id === "github") return;
    const action = remove ? "delete_builtin" : "update_builtin";
    const message = remove
      ? `Remove ${item.name} from Discover for all users? Existing user connections and credentials will remain unchanged.`
      : `Restore ${item.name} to Discover for all users?`;
    if (!window.confirm(message)) return;
    setDeletingId(item.id); setError(""); setNotice("");
    try {
      const result = await base44.functions.invoke("adminMcpRegistry", {
        action, provider_id: item.id, name: item.name, description: item.description || "",
        category: item.category || "Other", server_url: item.mcp_url || "",
        docs_url: item.docs_url || "", setup_instructions: item.setup_instructions || "",
        is_deleted: remove,
      });
      const invocationError = Reflect.get(result || {}, "error");
      if (invocationError) throw invocationError;
      const data = result.data ?? result;
      if (!data.success) throw new Error(data.error || "Unable to update built-in connector.");
      setNotice(remove ? "Built-in connector removed from Discover. Existing connections remain unchanged." : "Built-in connector restored.");
      await load();
    } catch (e) {
      setError(e?.response?.data?.error || e?.message || "Unable to update built-in connector.");
    } finally { setDeletingId(null); }
  };

  const inputClass = "hudby-border hudby-surface-2 hudby-text w-full rounded-lg border px-3 py-2.5 text-[13px] focus:outline-none focus:border-[rgb(var(--hudby-accent-rgb)/0.5)]";
  const searchClass = "hudby-border hudby-surface-2 hudby-text min-w-0 flex-1 rounded-lg border py-2.5 pl-9 pr-3 text-xs focus:outline-none focus:border-[rgb(var(--hudby-accent-rgb)/0.5)]";

  return (
    <div className="space-y-5">
      <section className="hudby-surface hudby-border rounded-xl border p-4 md:p-5">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div>
            <h2 className="hudby-text-bright font-semibold">{editingBuiltinId ? "Edit platform connector" : editingId ? "Edit MCP server" : "Add MCP server"}</h2>
            <p className="hudby-muted mt-1 text-xs">{editingBuiltinId ? "Update the platform connector listing and MCP endpoint for all users." : "Register a server once. HUDBY adds it to Discover and uses the existing MCP connection flow."}</p>
          </div>
          {(editingId || editingBuiltinId) && <button type="button" onClick={reset} className="hudby-glass-btn rounded-lg px-3 py-2 text-xs">Cancel edit</button>}
        </div>
        <form onSubmit={submit} className="grid gap-3 md:grid-cols-2">
          <label className="space-y-1.5 text-xs hudby-muted">Display name
            <input required maxLength={100} value={form.name} onChange={(e) => updateField("name", e.target.value)} placeholder="My MCP server" className={inputClass}/>
          </label>
          <label className="space-y-1.5 text-xs hudby-muted">MCP server URL
            <input required={!editingBuiltinId} type="url" maxLength={2048} value={form.server_url} onChange={(e) => updateField("server_url", e.target.value)} placeholder="https://example.com/mcp" className={inputClass}/>
          </label>
          <label className="space-y-1.5 text-xs hudby-muted">Category
            <input required maxLength={60} value={form.category} onChange={(e) => updateField("category", e.target.value)} placeholder="Developer Tools" className={inputClass}/>
          </label>
          <label className="space-y-1.5 text-xs hudby-muted">Documentation URL (optional)
            <input type="url" maxLength={2048} value={form.docs_url} onChange={(e) => updateField("docs_url", e.target.value)} placeholder="https://docs.example.com" className={inputClass}/>
          </label>
          <label className="space-y-1.5 text-xs hudby-muted md:col-span-2">Description
            <textarea rows={2} maxLength={500} value={form.description} onChange={(e) => updateField("description", e.target.value)} placeholder="What users can do with this server" className={inputClass}/>
          </label>
          <label className="space-y-1.5 text-xs hudby-muted md:col-span-2">Setup instructions (optional)
            <textarea rows={2} maxLength={2000} value={form.setup_instructions} onChange={(e) => updateField("setup_instructions", e.target.value)} placeholder="Instructions users need before connecting" className={inputClass}/>
          </label>
          <label className="flex items-center gap-2 text-xs hudby-muted md:col-span-2">
            <input type="checkbox" checked={form.is_active} onChange={(e) => updateField("is_active", e.target.checked)} />
            Visible in Connectors → Discover
          </label>
          {error && <div className="flex items-center gap-2 rounded-lg border border-red-500/30 bg-red-500/5 p-3 text-xs text-red-400 md:col-span-2"><AlertCircle size={14}/>{error}</div>}
          {notice && <div className="flex items-center gap-2 rounded-lg border border-emerald-500/20 bg-emerald-500/5 p-3 text-xs text-emerald-400 md:col-span-2"><Check size={14}/>{notice}</div>}
          <div className="flex flex-wrap gap-2 md:col-span-2">
            <button type="submit" disabled={saving} className="hudby-glass-btn flex items-center gap-2 rounded-lg px-4 py-2.5 text-xs font-semibold disabled:opacity-50">
              {saving ? <Loader2 size={14} className="animate-spin"/> : editingBuiltinId || editingId ? <Check size={14}/> : <Plus size={14}/>}
              {saving ? "Saving…" : editingBuiltinId || editingId ? "Save changes" : "Add MCP server"}
            </button>
            <button type="button" onClick={load} disabled={loading} className="hudby-glass-btn flex items-center gap-2 rounded-lg px-3 py-2.5 text-xs disabled:opacity-50"><RefreshCw size={13}/> Refresh</button>
          </div>
        </form>
      </section>

      <section className="hudby-surface hudby-border rounded-xl border p-4 md:p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="hudby-text-bright font-semibold">All connectors</h2>
            <p className="hudby-muted mt-1 text-xs">{allConnectors.length.toLocaleString()} total · {CATALOG.length.toLocaleString()} built-in · {servers.length.toLocaleString()} administrator-added MCP servers</p>
          </div>
          <Plug size={18} className="hudby-muted"/>
        </div>
        <div className="mb-3 flex flex-col gap-2 lg:flex-row">
          <div className="relative flex min-w-0 flex-1 items-center">
            <Search size={14} className="hudby-muted absolute left-3"/>
            <input aria-label="Search all connectors" value={connectorSearch} onChange={(e) => { setConnectorSearch(e.target.value); setConnectorPage(1); }} placeholder="Search all connectors by name, domain, URL or category…" className={searchClass}/>
          </div>
          <select aria-label="Filter connector category" value={connectorCategory} onChange={(e) => { setConnectorCategory(e.target.value); setConnectorPage(1); }} className={inputClass + " lg:w-48"}>
            <option value="all">All categories</option>{connectorCategories.map((category) => <option key={category} value={category}>{category}</option>)}
          </select>
          <select aria-label="Filter connector type" value={connectorType} onChange={(e) => { setConnectorType(e.target.value); setConnectorPage(1); }} className={inputClass + " lg:w-52"}>
            <option value="all">All connector types</option>
            <option value="built-in">Built-in integrations</option>
            <option value="builtin-hidden">Built-in integrations · removed</option>
            <option value="managed-visible">Added MCPs · visible</option>
            <option value="managed-hidden">Added MCPs · hidden</option>
          </select>
        </div>
        <div className="mb-2 flex items-center justify-between gap-3">
          <span className="hudby-muted text-[11px]">Showing {filteredConnectors.length ? ((connectorPage - 1) * CONNECTOR_PAGE_SIZE) + 1 : 0}–{Math.min(connectorPage * CONNECTOR_PAGE_SIZE, filteredConnectors.length)} of {filteredConnectors.length.toLocaleString()}</span>
          <button type="button" onClick={load} disabled={loading} className="hudby-glass-btn flex items-center gap-1.5 rounded-lg px-3 py-2 text-[11px] disabled:opacity-50"><RefreshCw size={12} className={loading ? "animate-spin" : ""}/>Refresh MCPs</button>
        </div>
        {loading ? <div className="hudby-muted flex items-center justify-center gap-2 py-8 text-sm"><Loader2 size={16} className="animate-spin"/>Loading connector inventory…</div>
          : filteredConnectors.length === 0 ? <p className="hudby-muted py-8 text-center text-sm">No connectors match these filters.</p>
          : <div className="divide-y divide-[rgba(var(--hudby-border-rgb),.6)]">
            {visibleConnectors.map((item) => {
              const isBuiltIn = item.connectorType === "built-in";
              const server = item.managedServer;
              const baseDomain = item.domain ? getBaseDomain(item.domain) : "";
              const storedIconHost = (() => { try { return new URL(server?.favicon_url || "").hostname; } catch { return ""; } })();
              const favicon = storedIconHost && (storedIconHost === baseDomain || storedIconHost === `www.${baseDomain}`) ? server.favicon_url : (baseDomain ? `https://www.google.com/s2/favicons?domain=${encodeURIComponent(baseDomain)}&sz=64` : "");
              return <div key={item.rowId} className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center">
                <div className="hudby-surface-3 flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg text-[11px] font-semibold hudby-muted">
                  {favicon ? <img src={favicon} alt="" width="36" height="36" className="h-9 w-9 object-contain" loading="lazy" onError={(event) => {
                    const fallback = baseDomain ? `https://www.google.com/s2/favicons?domain=${encodeURIComponent(baseDomain)}&sz=64` : "";
                    if (fallback && event.currentTarget.src !== fallback) event.currentTarget.src = fallback;
                    else event.currentTarget.style.display = "none";
                  }}/> : <Plug size={16}/>}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="hudby-text-bright text-sm font-semibold">{item.name}</span>
                    <span className="hudby-muted rounded-md hudby-surface-3 px-2 py-0.5 text-[10px]">{item.category || "Other"}</span>
                    {isBuiltIn
                      ? <span className={item.is_deleted ? "text-[10px] text-amber-400" : "hudby-muted rounded-md hudby-surface-3 px-2 py-0.5 text-[10px]"}>{item.is_deleted ? "Removed" : "Built-in"}</span>
                      : <span className={server.is_active ? "text-[10px] text-emerald-400" : "text-[10px] text-amber-400"}>{server.is_active ? "Visible" : "Hidden"}</span>}
                    {item.id === "github" && <span className="rounded-md border border-amber-500/25 bg-amber-500/5 px-2 py-0.5 text-[10px] text-amber-400">Protected integration</span>}
                  </div>
                  <p className="hudby-muted mt-1 truncate text-[11px]">{isBuiltIn ? (item.mcp_url || item.domain || item.id) : server.server_url}</p>
                  {item.description && <p className="hudby-muted mt-1 line-clamp-2 text-xs">{item.description}</p>}
                  {!isBuiltIn && server.server_info?.name && <p className="hudby-muted mt-1 text-[11px]">MCP: {server.server_info.name}{server.server_info.version ? ` · v${server.server_info.version}` : ""}</p>}
                  {!isBuiltIn && Array.isArray(server.discovered_tools) && server.discovered_tools.length > 0 && <p className="hudby-muted mt-1 line-clamp-2 text-[11px]" title={server.discovered_tools.map((tool) => tool.name).join(", ")}>{server.discovered_tools.length} tools: {server.discovered_tools.slice(0, 5).map((tool) => tool.name).join(", ")}{server.discovered_tools.length > 5 ? ", …" : ""}</p>}
                </div>
                {isBuiltIn ? <>
                  {item.docs_url && <a href={item.docs_url} target="_blank" rel="noreferrer" aria-label={`Open ${item.name} documentation`} className="hudby-muted rounded-md p-2 hover:hudby-text"><ExternalLink size={14}/></a>}
                  {item.id === "github" ? <span className="hudby-muted flex shrink-0 items-center gap-1 text-[10px]"><Lock size={11}/>Protected</span> : <div className="flex shrink-0 gap-2">
                    <button type="button" onClick={() => editBuiltin(item)} className="hudby-glass-btn flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs"><Pencil size={12}/>Edit</button>
                    {item.is_deleted
                      ? <button type="button" onClick={() => manageBuiltin(item, false)} disabled={deletingId === item.id} className="hudby-glass-btn flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs disabled:opacity-50">{deletingId === item.id ? <Loader2 size={12} className="animate-spin"/> : <RefreshCw size={12}/>}Restore</button>
                      : <button type="button" onClick={() => manageBuiltin(item, true)} disabled={deletingId === item.id} className="flex items-center gap-1.5 rounded-lg border border-red-500/30 px-3 py-2 text-xs text-red-400 disabled:opacity-50">{deletingId === item.id ? <Loader2 size={12} className="animate-spin"/> : <Trash2 size={12}/>}Delete</button>}
                  </div>}
                </> : <div className="flex shrink-0 gap-2">
                  <button type="button" onClick={() => inspect(server)} disabled={inspectingId === server.id} className="hudby-glass-btn flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs disabled:opacity-50">{inspectingId === server.id ? <Loader2 size={12} className="animate-spin"/> : <ScanSearch size={12}/>}Inspect</button>
                  <button type="button" onClick={() => edit(server)} className="hudby-glass-btn flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs"><Pencil size={12}/>Edit</button>
                  <button type="button" onClick={() => remove(server)} disabled={deletingId === server.id} className="flex items-center gap-1.5 rounded-lg border border-red-500/30 px-3 py-2 text-xs text-red-400 disabled:opacity-50">{deletingId === server.id ? <Loader2 size={12} className="animate-spin"/> : <Trash2 size={12}/>}Delete</button>
                </div>}
              </div>;
            })}
          </div>}
        <Pager page={connectorPage} pages={connectorPages} onChange={setConnectorPage}/>
        {error && <div className="mt-3 flex items-center gap-2 rounded-lg border border-red-500/30 bg-red-500/5 p-3 text-xs text-red-400"><AlertCircle size={14}/>{error}</div>}
        {notice && <div className="mt-3 flex items-center gap-2 rounded-lg border border-emerald-500/20 bg-emerald-500/5 p-3 text-xs text-emerald-400"><Check size={14}/>{notice}</div>}
      </section>
    </div>
  );
}
