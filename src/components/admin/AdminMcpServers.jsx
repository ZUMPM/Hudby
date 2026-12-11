import { useCallback, useEffect, useMemo, useState } from "react";
import { Plus, RefreshCw, Pencil, Trash2, Plug, Loader2, AlertCircle, Check, ScanSearch, Search, ChevronLeft, ChevronRight, Lock, ExternalLink } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { CATALOG, CATEGORIES } from "@/lib/connectorCatalog";

const EMPTY = { name: "", server_url: "", description: "", category: "Other", docs_url: "", setup_instructions: "", is_active: true };
const SERVER_PAGE_SIZE = 15;
const CATALOG_PAGE_SIZE = 24;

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
  const [form, setForm] = useState(EMPTY);
  const [editingId, setEditingId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [inspectingId, setInspectingId] = useState(null);
  const [serverSearch, setServerSearch] = useState("");
  const [serverVisibility, setServerVisibility] = useState("all");
  const [serverPage, setServerPage] = useState(1);
  const [catalogSearch, setCatalogSearch] = useState("");
  const [catalogCategory, setCatalogCategory] = useState("all");
  const [catalogPage, setCatalogPage] = useState(1);

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const result = await base44.functions.invoke("adminMcpRegistry", { action: "list", include_inactive: true });
      const invocationError = Reflect.get(result || {}, "error");
      if (invocationError) throw invocationError;
      const data = result.data ?? result;
      setServers(Array.isArray(data.servers) ? data.servers : []);
    } catch (e) {
      setError(e?.response?.data?.error || e?.message || "Unable to load MCP servers.");
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  const filteredServers = useMemo(() => {
    const q = serverSearch.trim().toLowerCase();
    return servers.filter((server) => {
      const matchesSearch = !q || [server.name, server.server_url, server.description, server.category, server.server_info?.name]
        .some((value) => String(value || "").toLowerCase().includes(q));
      const matchesVisibility = serverVisibility === "all" || (serverVisibility === "visible" ? server.is_active : !server.is_active);
      return matchesSearch && matchesVisibility;
    });
  }, [servers, serverSearch, serverVisibility]);
  const serverPages = Math.max(1, Math.ceil(filteredServers.length / SERVER_PAGE_SIZE));
  const visibleServers = filteredServers.slice((serverPage - 1) * SERVER_PAGE_SIZE, serverPage * SERVER_PAGE_SIZE);

  const filteredCatalog = useMemo(() => {
    const q = catalogSearch.trim().toLowerCase();
    return CATALOG.filter((provider) => {
      const matchesSearch = !q || [provider.name, provider.id, provider.domain, provider.description, provider.category]
        .some((value) => String(value || "").toLowerCase().includes(q));
      return matchesSearch && (catalogCategory === "all" || provider.category === catalogCategory);
    }).sort((a, b) => a.name.localeCompare(b.name));
  }, [catalogSearch, catalogCategory]);
  const catalogPages = Math.max(1, Math.ceil(filteredCatalog.length / CATALOG_PAGE_SIZE));
  const visibleCatalog = filteredCatalog.slice((catalogPage - 1) * CATALOG_PAGE_SIZE, catalogPage * CATALOG_PAGE_SIZE);

  const updateField = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const reset = () => { setForm(EMPTY); setEditingId(null); setError(""); setNotice(""); };

  const submit = async (event) => {
    event.preventDefault(); setSaving(true); setError(""); setNotice("");
    try {
      const wasEditing = !!editingId;
      const result = await base44.functions.invoke("adminMcpRegistry", {
        action: wasEditing ? "update" : "create",
        ...(wasEditing ? { id: editingId } : {}),
        ...form,
      });
      const invocationError = Reflect.get(result || {}, "error");
      if (invocationError) throw invocationError;
      const data = result.data ?? result;
      if (!data.success) throw new Error(data.error || "Unable to save MCP server.");
      reset();
      setNotice(wasEditing ? "MCP server updated." : "MCP server added.");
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

  const inputClass = "hudby-border hudby-surface-2 hudby-text w-full rounded-lg border px-3 py-2.5 text-[13px] focus:outline-none focus:border-[rgb(var(--hudby-accent-rgb)/0.5)]";
  const searchClass = "hudby-border hudby-surface-2 hudby-text min-w-0 flex-1 rounded-lg border py-2.5 pl-9 pr-3 text-xs focus:outline-none focus:border-[rgb(var(--hudby-accent-rgb)/0.5)]";

  return (
    <div className="space-y-5">
      <section className="hudby-surface hudby-border rounded-xl border p-4 md:p-5">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div>
            <h2 className="hudby-text-bright font-semibold">{editingId ? "Edit MCP server" : "Add MCP server"}</h2>
            <p className="hudby-muted mt-1 text-xs">Register a server once. HUDBY adds it to Discover and uses the existing MCP connection flow.</p>
          </div>
          {editingId && <button type="button" onClick={reset} className="hudby-glass-btn rounded-lg px-3 py-2 text-xs">Cancel edit</button>}
        </div>
        <form onSubmit={submit} className="grid gap-3 md:grid-cols-2">
          <label className="space-y-1.5 text-xs hudby-muted">Display name
            <input required maxLength={100} value={form.name} onChange={(e) => updateField("name", e.target.value)} placeholder="My MCP server" className={inputClass}/>
          </label>
          <label className="space-y-1.5 text-xs hudby-muted">MCP server URL
            <input required type="url" maxLength={2048} value={form.server_url} onChange={(e) => updateField("server_url", e.target.value)} placeholder="https://example.com/mcp" className={inputClass}/>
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
              {saving ? <Loader2 size={14} className="animate-spin"/> : editingId ? <Check size={14}/> : <Plus size={14}/>}
              {saving ? "Saving…" : editingId ? "Save changes" : "Add MCP server"}
            </button>
            <button type="button" onClick={load} disabled={loading} className="hudby-glass-btn flex items-center gap-2 rounded-lg px-3 py-2.5 text-xs disabled:opacity-50"><RefreshCw size={13}/> Refresh</button>
          </div>
        </form>
      </section>

      <section className="hudby-surface hudby-border rounded-xl border p-4 md:p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div><h2 className="hudby-text-bright font-semibold">Registered MCP servers</h2><p className="hudby-muted mt-1 text-xs">{servers.length.toLocaleString()} registered · {servers.filter((s) => s.is_active).length.toLocaleString()} visible</p></div>
          <Plug size={18} className="hudby-muted"/>
        </div>
        <div className="mb-3 flex flex-col gap-2 sm:flex-row">
          <div className="relative flex min-w-0 flex-1 items-center"><Search size={14} className="hudby-muted absolute left-3"/><input aria-label="Search registered MCP servers" value={serverSearch} onChange={(e) => { setServerSearch(e.target.value); setServerPage(1); }} placeholder="Search name, URL, category…" className={searchClass}/></div>
          <select aria-label="Filter MCP visibility" value={serverVisibility} onChange={(e) => { setServerVisibility(e.target.value); setServerPage(1); }} className={inputClass + " sm:w-40"}>
            <option value="all">All statuses</option><option value="visible">Visible</option><option value="hidden">Hidden</option>
          </select>
        </div>
        {loading ? <div className="hudby-muted flex items-center justify-center gap-2 py-8 text-sm"><Loader2 size={16} className="animate-spin"/>Loading MCP servers…</div>
          : filteredServers.length === 0 ? <p className="hudby-muted py-8 text-center text-sm">{servers.length ? "No servers match these filters." : "No administrator-managed MCP servers yet."}</p>
          : <div className="divide-y divide-[rgba(var(--hudby-border-rgb),.6)]">
            {visibleServers.map((server) => <div key={server.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2"><span className="hudby-text-bright text-sm font-semibold">{server.name}</span><span className="hudby-muted rounded-md hudby-surface-3 px-2 py-0.5 text-[10px]">{server.category}</span><span className={server.is_active ? "text-[10px] text-emerald-400" : "text-[10px] text-amber-400"}>{server.is_active ? "Visible" : "Hidden"}</span></div>
                <p className="hudby-muted mt-1 truncate text-xs">{server.server_url}</p>
                {server.description && <p className="hudby-muted mt-1 line-clamp-2 text-xs">{server.description}</p>}
                {server.server_info?.name && <p className="hudby-muted mt-1 text-[11px]">MCP: {server.server_info.name}{server.server_info.version ? ` · v${server.server_info.version}` : ""}</p>}
                {Array.isArray(server.discovered_tools) && server.discovered_tools.length > 0 && <p className="hudby-muted mt-1 line-clamp-2 text-[11px]" title={server.discovered_tools.map((tool) => tool.name).join(", ")}>{server.discovered_tools.length} tools: {server.discovered_tools.slice(0, 5).map((tool) => tool.name).join(", ")}{server.discovered_tools.length > 5 ? ", …" : ""}</p>}
                {server.server_info?.instructions && <p className="hudby-muted mt-1 line-clamp-2 text-[11px]">{server.server_info.instructions}</p>}
              </div>
              <div className="flex shrink-0 gap-2">
                <button type="button" onClick={() => inspect(server)} disabled={inspectingId === server.id} className="hudby-glass-btn flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs disabled:opacity-50">{inspectingId === server.id ? <Loader2 size={12} className="animate-spin"/> : <ScanSearch size={12}/>}Inspect</button>
                <button type="button" onClick={() => edit(server)} className="hudby-glass-btn flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs"><Pencil size={12}/>Edit</button>
                <button type="button" onClick={() => remove(server)} disabled={deletingId === server.id} className="flex items-center gap-1.5 rounded-lg border border-red-500/30 px-3 py-2 text-xs text-red-400 disabled:opacity-50">{deletingId === server.id ? <Loader2 size={12} className="animate-spin"/> : <Trash2 size={12}/>}Delete</button>
              </div>
            </div>)}
          </div>}
        <Pager page={serverPage} pages={serverPages} onChange={setServerPage}/>
        {error && <div className="mt-3 flex items-center gap-2 rounded-lg border border-red-500/30 bg-red-500/5 p-3 text-xs text-red-400"><AlertCircle size={14}/>{error}</div>}
        {notice && <div className="mt-3 flex items-center gap-2 rounded-lg border border-emerald-500/20 bg-emerald-500/5 p-3 text-xs text-emerald-400"><Check size={14}/>{notice}</div>}
      </section>

      <section className="hudby-surface hudby-border rounded-xl border p-4 md:p-5">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div><h2 className="hudby-text-bright font-semibold">Built-in connector catalog</h2><p className="hudby-muted mt-1 text-xs">Platform-managed integrations are listed here for oversight. Connection URLs, authentication and setup remain code-managed.</p></div>
          <span className="hudby-muted rounded-md hudby-surface-3 px-2.5 py-1 text-[11px]">{CATALOG.length.toLocaleString()} integrations</span>
        </div>
        <div className="mb-3 flex flex-col gap-2 sm:flex-row">
          <div className="relative flex min-w-0 flex-1 items-center"><Search size={14} className="hudby-muted absolute left-3"/><input aria-label="Search built-in connectors" value={catalogSearch} onChange={(e) => { setCatalogSearch(e.target.value); setCatalogPage(1); }} placeholder="Search integrations…" className={searchClass}/></div>
          <select aria-label="Filter connector category" value={catalogCategory} onChange={(e) => { setCatalogCategory(e.target.value); setCatalogPage(1); }} className={inputClass + " sm:w-52"}>
            <option value="all">All categories</option>{CATEGORIES.map((category) => <option key={category} value={category}>{category}</option>)}
          </select>
        </div>
        <div className="divide-y divide-[rgba(var(--hudby-border-rgb),.6)]">
          {visibleCatalog.map((provider) => <div key={provider.id} className="flex items-center gap-3 py-3">
            <div className="hudby-surface-3 flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg text-[11px] font-semibold hudby-muted">{provider.domain ? <img src={`https://www.google.com/s2/favicons?domain=${encodeURIComponent(provider.domain)}&sz=64`} alt="" width="36" height="36" className="h-9 w-9 object-contain" loading="lazy"/> : <Plug size={16}/>}</div>
            <div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><span className="hudby-text-bright text-sm font-medium">{provider.name}</span><span className="hudby-muted rounded-md hudby-surface-3 px-2 py-0.5 text-[10px]">{provider.category}</span>{provider.id === "github" && <span className="rounded-md border border-amber-500/25 bg-amber-500/5 px-2 py-0.5 text-[10px] text-amber-400">Protected integration</span>}</div><p className="hudby-muted mt-0.5 truncate text-[11px]">{provider.domain || provider.id}{provider.auth_type ? ` · ${provider.auth_type === "oauth" ? "OAuth" : "API key"}` : ""}</p></div>
            {provider.docs_url && <a href={provider.docs_url} target="_blank" rel="noreferrer" aria-label={`Open ${provider.name} documentation`} className="hudby-muted rounded-md p-2 hover:hudby-text"><ExternalLink size={14}/></a>}
            <span className="hudby-muted flex shrink-0 items-center gap-1 text-[10px]"><Lock size={11}/>{provider.id === "github" ? "Locked" : "Platform-managed"}</span>
          </div>)}
        </div>
        {filteredCatalog.length === 0 && <p className="hudby-muted py-8 text-center text-sm">No built-in integrations match this search.</p>}
        <Pager page={catalogPage} pages={catalogPages} onChange={setCatalogPage}/>
      </section>
    </div>
  );
}
