import { useCallback, useEffect, useRef, useState } from "react";
import {
  Search, Users, Loader2, RotateCcw, Trash2, Copy, Check,
  ChevronLeft, ChevronRight, RefreshCw, ShieldCheck, Eye,
  X, Wallet, CreditCard, Activity, Clock3, ShieldAlert,
} from "lucide-react";
import { base44 } from "@/api/base44Client";

const ROLES = [
  { value: "admin", label: "Admin" },
  { value: "user", label: "User" },
  { value: "high_risk", label: "Restricted" },
  { value: "banned", label: "Banned" },
];
const SIZE = 25;
const money = (value) => (Number(value || 0) / 100).toFixed(2);
const date = (value) => value ? new Date(value).toLocaleString() : "—";

export default function AdminUsers() {
  const [users, setUsers] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [searchText, setSearchText] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [copied, setCopied] = useState("");
  const [selected, setSelected] = useState(null);
  const [details, setDetails] = useState(null);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [detailsError, setDetailsError] = useState("");
  const detailsRequest = useRef(0);
  const listRequest = useRef(0);

  const load = useCallback(async () => {
    const requestId = ++listRequest.current;
    setLoading(true);
    setError("");
    try {
      const response = await base44.functions.invoke("adminAction", {
        action: "list_users", page, per_page: SIZE, search,
      });
      if (listRequest.current === requestId) {
        setUsers(response.data?.users || []);
        setTotal(response.data?.total || 0);
        setPages(Math.max(1, response.data?.total_pages || 1));
      }
    } catch (err) {
      if (listRequest.current === requestId) {
        setError(err?.response?.data?.error || err?.message || "Could not load accounts.");
      }
    } finally {
      if (listRequest.current === requestId) setLoading(false);
    }
  }, [page, search]);

  useEffect(() => { load(); }, [load]);

  const openDetails = async (user) => {
    const requestId = ++detailsRequest.current;
    setSelected(user);
    setDetails(null);
    setDetailsError("");
    setDetailsLoading(true);
    try {
      const response = await base44.functions.invoke("adminAction", {
        action: "get_user_details", user_id: user.id,
      });
      if (detailsRequest.current === requestId) setDetails(response.data || null);
    } catch (err) {
      if (detailsRequest.current === requestId) {
        setDetailsError(err?.response?.data?.error || err?.message || "Could not load account details.");
      }
    } finally {
      if (detailsRequest.current === requestId) setDetailsLoading(false);
    }
  };

  const mutate = async (user, action, payload) => {
    setBusy(user.id);
    setError("");
    setNotice("");
    try {
      await base44.functions.invoke("adminAction", { action, user_id: user.id, ...payload });
      setNotice(action === "toggle_deleted"
        ? (payload.deleted ? "Account access disabled." : "Account access restored.")
        : "Account role updated.");
      await load();
      if (selected?.id === user.id) await openDetails({ ...user, ...payload });
    } catch (err) {
      setError(err?.response?.data?.error || err?.message || "Account update failed.");
    } finally {
      setBusy("");
    }
  };

  const copy = async (id) => {
    try {
      await navigator.clipboard.writeText(id);
      setCopied(id);
      window.setTimeout(() => setCopied(""), 1500);
    } catch {
      setError("Clipboard access unavailable.");
    }
  };

  const statusLabel = (user) => {
    if (user.permanently_removed) return "Permanently removed";
    if (user.deleted) return "Deleted";
    if (user.role === "banned") return "Banned";
    if (user.role === "high_risk") return "Restricted";
    if (user.banned_until && new Date(user.banned_until) > new Date()) return "Suspended";
    return "Active";
  };

  const statusClass = (user) => {
    const status = statusLabel(user);
    if (["Deleted", "Banned", "Permanently removed"].includes(status)) return "bg-red-500/10 text-red-400";
    if (["Restricted", "Suspended"].includes(status)) return "bg-amber-500/10 text-amber-400";
    return "bg-emerald-500/10 text-emerald-400";
  };

  return (
    <section>
      <header className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="hudby-text-bright text-xl font-semibold">Users & accounts</h2>
          <p className="hudby-muted mt-1 text-sm">Account access, identity status and retained operational records.</p>
        </div>
        <div className="hudby-surface hudby-border flex items-center gap-2 rounded-lg border px-3 py-2">
          <Users size={15} className="hudby-muted" />
          <strong className="hudby-text text-sm tabular-nums">{total.toLocaleString()}</strong>
          <span className="hudby-muted text-xs">accounts</span>
          <button onClick={load} aria-label="Refresh accounts" className="hudby-muted ml-1"><RefreshCw size={13} /></button>
        </div>
      </header>

      <form onSubmit={(event) => { event.preventDefault(); setPage(1); setSearch(searchText.trim()); }}
        className="hudby-surface hudby-border mb-4 flex items-center gap-2 rounded-xl border px-3 py-2.5">
        <Search size={15} className="hudby-muted" />
        <input value={searchText} onChange={(event) => setSearchText(event.target.value)}
          placeholder="Search email, name or account ID" className="hudby-text min-w-0 flex-1 bg-transparent text-sm outline-none" />
        {loading && <Loader2 size={14} className="hudby-muted animate-spin" />}
        <button type="submit" className="hudby-glass-btn rounded-lg px-3 py-1.5 text-xs">Search</button>
      </form>

      {error && <div role="alert" className="mb-3 rounded-lg border border-red-500/20 bg-red-500/5 p-3 text-sm text-red-400">{error}</div>}
      {notice && <div role="status" className="mb-3 rounded-lg border border-emerald-500/20 bg-emerald-500/5 p-3 text-sm text-emerald-400">{notice}</div>}

      <div className="hudby-surface hudby-border overflow-hidden rounded-xl border">
        <div className="hidden grid-cols-[minmax(220px,1.5fr)_minmax(110px,.7fr)_minmax(110px,.7fr)_minmax(190px,1fr)] gap-3 border-b px-4 py-3 md:grid">
          {["Account", "Status", "Credits", "Access & details"].map((label) =>
            <span key={label} className="hudby-muted text-[10px] font-semibold uppercase tracking-wider">{label}</span>)}
        </div>
        {loading ? (
          <div className="hudby-muted flex items-center justify-center gap-2 py-12 text-sm"><Loader2 size={16} className="animate-spin" />Loading accounts…</div>
        ) : users.length === 0 ? (
          <div className="hudby-muted py-12 text-center text-sm">No accounts found.</div>
        ) : users.map((user) => (
          <article key={user.id} className="grid gap-3 border-b px-4 py-4 last:border-0 md:grid-cols-[minmax(220px,1.5fr)_minmax(110px,.7fr)_minmax(110px,.7fr)_minmax(190px,1fr)] md:items-center"
            style={{ borderColor: "rgba(var(--hudby-border-rgb),.55)" }}>
            <div className="min-w-0">
              <div className="hudby-text truncate text-sm font-semibold">{user.full_name || user.email || "Unknown account"}</div>
              <div className="hudby-muted mt-0.5 truncate text-xs">{user.email || "Email unavailable"}</div>
              <button onClick={() => copy(user.id)} className="hudby-muted mt-1 flex items-center gap-1 font-mono text-[10px] hover:underline">
                {copied === user.id ? <Check size={10} /> : <Copy size={10} />} {user.id}
              </button>
              <div className="hudby-muted mt-1 text-[10px]">Joined {date(user.created_date)}</div><div className="hudby-muted mt-0.5 text-[10px]">Last active {date(user.last_sign_in_at)}</div>
            </div>
            <div><span className={`inline-flex rounded-full px-2 py-1 text-[11px] font-medium ${statusClass(user)}`}>{statusLabel(user)}</span></div>
            <div className="hudby-text text-sm tabular-nums">{money(user.balance)} <span className="hudby-muted text-xs">credits</span></div>
            <div className="flex flex-wrap items-center gap-2">
              <label className="sr-only" htmlFor={`role-${user.id}`}>Role for {user.email}</label>
              <select id={`role-${user.id}`} value={user.role || "user"} disabled={busy === user.id || user.deleted || user.permanently_removed}
                onChange={(event) => {
                const nextRole = event.target.value;
                if (nextRole === "admin" && user.role !== "admin" &&
                    !window.confirm(`Grant administrator access to ${user.email || "this account"}? This gives the account access to sensitive platform operations.`)) return;
                mutate(user, "update_role", { role: nextRole });
              }}
                className="hudby-surface hudby-border max-w-full rounded-lg border px-2 py-1.5 text-xs disabled:opacity-50">
                {ROLES.map((role) => <option key={role.value} value={role.value}>{role.label}</option>)}
              </select>
              {user.deleted && !user.permanently_removed ? (
                <button onClick={() => mutate(user, "toggle_deleted", { deleted: false })} disabled={busy === user.id}
                  className="flex items-center gap-1 rounded-lg border border-emerald-500/30 px-2.5 py-1.5 text-xs text-emerald-400 disabled:opacity-50">
                  {busy === user.id ? <Loader2 size={12} className="animate-spin" /> : <RotateCcw size={12} />}Restore
                </button>
              ) : user.role === "banned" && !user.permanently_removed ? (
                <button onClick={() => mutate(user, "update_role", { role: "user" })} disabled={busy === user.id}
                  className="flex items-center gap-1 rounded-lg border border-emerald-500/30 px-2.5 py-1.5 text-xs text-emerald-400 disabled:opacity-50">
                  {busy === user.id ? <Loader2 size={12} className="animate-spin" /> : <RotateCcw size={12} />}Unban
                </button>
              ) : user.role !== "admin" && !user.permanently_removed ? (
                <button onClick={() => {
                  if (window.confirm(`Suspend ${user.email || "this account"}? Sign-in and protected access will be blocked. Personal data and billing history will be retained.`))
                    mutate(user, "update_role", { role: "banned" });
                }} disabled={busy === user.id} className="hudby-muted flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs disabled:opacity-50">
                  <ShieldAlert size={12} />Suspend
                </button>
              ) : <span className="hudby-muted flex items-center gap-1 text-[11px]"><ShieldCheck size={12} />{user.permanently_removed ? "No Auth identity" : "Protected"}</span>}
              <button onClick={() => openDetails(user)} className="hudby-glass-btn flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs">
                <Eye size={12} />Details
              </button>
            </div>
          </article>
        ))}
      </div>

      <footer className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <span className="hudby-muted text-xs">Showing {users.length ? (page - 1) * SIZE + 1 : 0}–{Math.min(page * SIZE, total)} of {total.toLocaleString()}</span>
        <div className="flex items-center gap-2">
          <button disabled={page <= 1 || loading} onClick={() => setPage((value) => value - 1)} className="hudby-glass-btn flex items-center gap-1 rounded-lg px-3 py-2 text-xs disabled:opacity-40"><ChevronLeft size={13} />Previous</button>
          <span className="hudby-muted text-xs">{page} / {pages}</span>
          <button disabled={page >= pages || loading} onClick={() => setPage((value) => value + 1)} className="hudby-glass-btn flex items-center gap-1 rounded-lg px-3 py-2 text-xs disabled:opacity-40">Next<ChevronRight size={13} /></button>
        </div>
      </footer>

      {selected && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/65 p-3 md:p-6" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) { detailsRequest.current += 1; setSelected(null); } }}>
          <section role="dialog" aria-modal="true" aria-labelledby="admin-account-title"
            className="hudby-surface hudby-border hudby-scroll max-h-[92vh] w-full max-w-5xl overflow-y-auto rounded-2xl border shadow-2xl">
            <header className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b p-5"
              style={{ background: "rgb(var(--hudby-surface-1-rgb))", borderColor: "rgba(var(--hudby-border-rgb),.7)" }}>
              <div className="min-w-0">
                <div className="hudby-muted text-[10px] font-semibold uppercase tracking-[.14em]">Account record</div>
                <h3 id="admin-account-title" className="hudby-text-bright mt-1 truncate text-lg font-semibold">{selected.full_name || selected.email || selected.id}</h3>
                <p className="hudby-muted mt-1 break-all text-xs">{selected.email} · {selected.id}</p>
              </div>
              <button onClick={() => { detailsRequest.current += 1; setSelected(null); }} aria-label="Close account details" className="hudby-muted rounded-lg p-2 hover:bg-white/5"><X size={18} /></button>
            </header>
            {detailsLoading ? (
              <div className="hudby-muted flex items-center justify-center gap-2 p-12 text-sm"><Loader2 size={17} className="animate-spin" />Loading account records…</div>
            ) : detailsError ? (
              <div role="alert" className="m-5 rounded-lg border border-red-500/20 bg-red-500/5 p-4 text-sm text-red-400">{detailsError}</div>
            ) : details && (
              <div className="space-y-5 p-5">
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <Metric icon={ShieldAlert} label="Access status" value={details.account.permanently_removed ? "Permanently removed" : details.account.deleted ? "Deleted" : details.account.role === "banned" ? "Banned" : details.account.role === "high_risk" ? "Restricted" : "Active"} />
                  <Metric icon={ShieldCheck} label="MFA" value={details.account.mfa_enrolled ? `Enabled · ${details.account.mfa_factor_count} factor(s)` : "Not enrolled"} />
                  <Metric icon={Clock3} label="Last sign-in" value={date(details.account.last_sign_in_at)} />
                  <Metric icon={Wallet} label="Available balance" value={`${money(details.wallet?.balance)} credits`} />
                </div>
                <div className="grid gap-3 md:grid-cols-2">
                  <DetailCard title="Account identity">
                    <DetailRow label="Email" value={details.account.email || "—"} />
                    <DetailRow label="Role" value={details.account.role} />
                    <DetailRow label="Created" value={date(details.account.created_at)} />
                    <DetailRow label="Last sign-in" value={date(details.account.last_sign_in_at)} />
                    <DetailRow label="Suspension expiry" value={date(details.account.banned_until)} />
                  </DetailCard>
                  <DetailCard title="Credits & wallet">
                    <DetailRow label="Balance" value={money(details.wallet?.balance)} />
                    <DetailRow label="Reserved" value={money(details.wallet?.reserved)} />
                    <DetailRow label="Total credits" value={money(details.wallet?.total_credits)} />
                    <DetailRow label="Total spent" value={money(details.wallet?.total_spent)} />
                    <DetailRow label="Currency" value={details.wallet?.currency || "—"} />
                  </DetailCard>
                </div>
                <DetailCard title={`Payments · ${details.payments.length}`}>
                  <RecordTable empty="No payment records." columns={["Date", "Provider", "Amount", "Credits", "Status"]}
                    rows={details.payments.map((row) => [date(row.created_date), row.provider, money(row.amount_cents), money(row.credit_cents), row.status])} />
                </DetailCard>
                <DetailCard title={`Transactions · ${details.transactions.length}`}>
                  <RecordTable empty="No transaction records." columns={["Date", "Type", "Amount", "Provider", "Status"]}
                    rows={details.transactions.map((row) => [date(row.created_date), row.type, money(row.amount), row.provider, row.status])} />
                </DetailCard>
                <DetailCard title={`Usage · latest ${details.usage.length} records`}>
                  <RecordTable empty="No usage records." columns={["Date", "Provider", "Model", "Tokens", "Cost", "Status"]}
                    rows={details.usage.map((row) => [date(row.created_date), row.provider, row.model, Number(row.total_tokens || 0).toLocaleString(), money(row.provider_cost_cents), row.status || row.error_type])} />
                </DetailCard>
                <DetailCard title={`API activity · latest ${details.api_requests.length} requests`}>
                  <RecordTable empty="No API request records." columns={["Date", "Endpoint", "Status", "Model", "Latency", "Request ID"]}
                    rows={details.api_requests.map((row) => [date(row.created_date), row.endpoint, row.status_code, row.model, row.latency_ms ? `${row.latency_ms} ms` : "—", row.request_id])} />
                </DetailCard>
                <DetailCard title={`Administrative history · ${details.audit.length} events`}>
                  <RecordTable empty="No administrative actions recorded for this account." columns={["Date", "Action", "Administrator"]}
                    rows={details.audit.map((row) => [date(row.created_date), row.description || row.action, row.actor_email || row.actor_id])} />
                </DetailCard>
                <p className="hudby-muted flex items-center gap-2 text-[11px]"><ShieldCheck size={13} />Private conversations, message contents, generation prompts, credentials and API keys are intentionally excluded.</p>
              </div>
            )}
          </section>
        </div>
      )}
    </section>
  );
}

function Metric({ icon: Icon, label, value }) {
  return <div className="hudby-surface hudby-border rounded-xl border p-3"><div className="hudby-muted flex items-center gap-2 text-[11px]"><Icon size={13} />{label}</div><div className="hudby-text-bright mt-2 break-words text-sm font-semibold">{value}</div></div>;
}
function DetailCard({ title, children }) {
  return <section className="hudby-surface hudby-border rounded-xl border p-4"><h4 className="hudby-text-bright mb-3 text-sm font-semibold">{title}</h4>{children}</section>;
}
function DetailRow({ label, value }) {
  return <div className="flex flex-wrap justify-between gap-2 border-b py-2 last:border-0" style={{ borderColor: "rgba(var(--hudby-border-rgb),.45)" }}><span className="hudby-muted text-xs">{label}</span><span className="hudby-text text-right text-xs">{value}</span></div>;
}
function RecordTable({ columns, rows, empty }) {
  if (!rows.length) return <p className="hudby-muted py-3 text-xs">{empty}</p>;
  return <div className="overflow-x-auto"><table className="w-full min-w-[560px] text-left text-xs"><thead><tr>{columns.map((column) => <th key={column} className="hudby-muted border-b px-2 py-2 font-medium">{column}</th>)}</tr></thead><tbody>{rows.map((row, index) => <tr key={index} className="hudby-border border-b last:border-0">{row.map((cell, cellIndex) => <td key={cellIndex} className="hudby-text px-2 py-2.5">{cell ?? "—"}</td>)}</tr>)}</tbody></table></div>;
}
