import { useCallback, useEffect, useState } from "react";
import { Plus, RefreshCw, Pencil, Trash2, Plug, Loader2, AlertCircle, Check, ScanSearch } from "lucide-react";
import { base44 } from "@/api/base44Client";

const EMPTY = { name: "", server_url: "", description: "", category: "Other", docs_url: "", setup_instructions: "", is_active: true };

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
        <div className="mb-4 flex items-center justify-between">
          <div><h2 className="hudby-text-bright font-semibold">Registered MCP servers</h2><p className="hudby-muted mt-1 text-xs">{servers.length} server{servers.length === 1 ? "" : "s"} registered</p></div>
          <Plug size={18} className="hudby-muted"/>
        </div>
        {loading ? <div className="hudby-muted flex items-center justify-center gap-2 py-8 text-sm"><Loader2 size={16} className="animate-spin"/>Loading MCP servers…</div>
          : servers.length === 0 ? <p className="hudby-muted py-8 text-center text-sm">No administrator-managed MCP servers yet.</p>
          : <div className="divide-y divide-[rgba(var(--hudby-border-rgb),.6)]">
            {servers.map((server) => <div key={server.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center">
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
      </section>
    </div>
  );
}
