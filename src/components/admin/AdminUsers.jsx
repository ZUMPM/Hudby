import { useState, useEffect, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Search, Wallet, Loader2, Download, Trash2, ChevronDown, ShieldAlert, Ban,
  ShieldCheck, User as UserIcon, X,
} from "lucide-react";
import { base44 } from "@/api/base44Client";

const ROLES = [
  { value: "admin", label: "Admin", icon: ShieldCheck, color: "var(--hudby-accent-rgb)" },
  { value: "user", label: "User", icon: UserIcon, color: "var(--hudby-muted-rgb)" },
  { value: "high_risk", label: "High Risk", icon: ShieldAlert, color: "var(--hudby-warning-rgb)" },
  { value: "banned", label: "Banned", icon: Ban, color: "var(--hudby-danger-rgb)" },
];

export default function AdminUsers() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [updatingRole, setUpdatingRole] = useState(null);
  const [exporting, setExporting] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState(null);
  const [flash, setFlash] = useState(null);

  useEffect(() => { loadUsers(); }, []);

  const loadUsers = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await base44.functions.invoke("adminAction", { action: "list_users" });
      setUsers(res.data?.users || []);
    } catch (e) {
      setError(e?.response?.data?.error || e?.message || "Failed to load users");
    } finally { setLoading(false); }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return users;
    return users.filter((u) =>
      [u.full_name, u.email].some((v) => String(v || "").toLowerCase().includes(q))
    );
  }, [users, search]);

  const changeRole = async (userId, role) => {
    setUpdatingRole(userId);
    setError(null);
    try {
      await base44.functions.invoke("adminAction", { action: "update_role", user_id: userId, role });
      setUsers((prev) => prev.map((u) => (u.id === userId ? { ...u, role } : u)));
      setFlash({ id: userId, msg: `Role changed to ${ROLES.find((r) => r.value === role)?.label}` });
      setTimeout(() => setFlash((f) => (f?.id === userId ? null : f)), 3000);
    } catch (e) {
      setError(e?.response?.data?.error || e?.message || "Failed to update role");
    } finally { setUpdatingRole(null); }
  };

  const exportUser = async (u) => {
    setExporting(u.id);
    try {
      const res = await base44.functions.invoke("adminAction", { action: "export_user_data", user_id: u.id });
      const blob = new Blob([JSON.stringify(res.data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `hudby_user_${u.email || u.id}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setError(e?.response?.data?.error || e?.message || "Failed to export user data");
    } finally { setExporting(null); }
  };

  const deleteUser = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await base44.functions.invoke("adminAction", { action: "delete_user_data", user_id: deleteTarget.id });
      setUsers((prev) => prev.map((u) => (u.id === deleteTarget.id ? { ...u, full_name: "Deleted User", email: "—" } : u)));
      setFlash({ id: deleteTarget.id, msg: "User data deleted" });
      setTimeout(() => setFlash((f) => (f?.id === deleteTarget.id ? null : f)), 3000);
      setDeleteTarget(null);
    } catch (e) {
      setError(e?.response?.data?.error || e?.message || "Failed to delete user data");
    } finally { setDeleting(false); }
  };

  return (
    <div>
      <div className="mb-6">
        <h1 className="hudby-text-bright text-[22px] font-semibold tracking-tight">Users</h1>
        <p className="hudby-muted mt-1 text-[13px]">Manage user roles, export data, and delete accounts.</p>
      </div>

      {/* Search */}
      <div className="hudby-surface hudby-border mb-4 flex items-center gap-2 rounded-xl border px-3 py-2">
        <Search size={15} className="hudby-muted" />
        <input
          value={search} onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by name or email..."
          className="hudby-text-bright flex-1 bg-transparent text-[13.5px] outline-none placeholder:hudby-muted"
        />
        {loading && <Loader2 size={14} className="hudby-muted animate-spin" />}
      </div>

      {error && (
        <div className="mb-4 rounded-lg p-3 text-[12.5px]" style={{ background: "rgba(var(--hudby-danger-rgb),0.08)", color: "rgb(var(--hudby-danger-rgb))" }}>
          {error}
        </div>
      )}

      {/* User list */}
      <div className="space-y-2.5">
        {filtered.map((u) => (
          <motion.div key={u.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
            className="hudby-surface hudby-border rounded-xl border p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[12px] font-semibold text-white"
                  style={{ background: "linear-gradient(135deg, rgb(var(--hudby-accent-rgb)), rgb(var(--hudby-accent-deep-rgb)))" }}>
                  {(u.full_name?.[0] || u.email?.[0] || "U").toUpperCase()}
                </div>
                <div className="min-w-0">
                  <div className="hudby-text-bright text-[14px] font-semibold truncate">{u.full_name || u.email?.split("@")[0] || "Unknown"}</div>
                  <div className="hudby-muted truncate text-[12px]">{u.email || "—"}</div>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <span className="hudby-muted flex items-center gap-1 text-[12px]">
                  <Wallet size={12} /> {((u.balance || 0) / 100).toFixed(2)} cr
                </span>
              </div>
            </div>

            {/* Actions row */}
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {/* Role selector */}
              <RoleSelector
                value={u.role}
                onChange={(role) => changeRole(u.id, role)}
                disabled={updatingRole === u.id}
              />

              {/* Export */}
              <button
                onClick={() => exportUser(u)}
                disabled={exporting === u.id}
                className="hudby-muted hover:hudby-text hudby-border flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[12px] transition-colors"
              >
                {exporting === u.id ? <Loader2 size={13} className="animate-spin" /> : <Download size={13} />}
                Export
              </button>

              {/* Delete */}
              <button
                onClick={() => setDeleteTarget(u)}
                className="flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[12px] transition-colors"
                style={{ borderColor: "rgba(var(--hudby-danger-rgb),0.3)", color: "rgb(var(--hudby-danger-rgb))" }}
              >
                <Trash2 size={13} /> Delete data
              </button>
            </div>

            {flash?.id === u.id && (
              <div className="mt-2 flex items-center gap-1.5 text-[12px]" style={{ color: "rgb(var(--hudby-success-rgb))" }}>
                <ShieldCheck size={13} /> {flash.msg}
              </div>
            )}
          </motion.div>
        ))}

        {!loading && filtered.length === 0 && (
          <div className="hudby-muted py-10 text-center text-[13px]">
            {search ? "No users match your search." : "No users found."}
          </div>
        )}
      </div>

      {/* Delete confirm modal */}
      <AnimatePresence>
        {deleteTarget && (
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
            onClick={() => setDeleteTarget(null)}
          >
            <motion.div
              initial={{ scale: 0.96, opacity: 0, y: 10 }} animate={{ scale: 1, opacity: 1, y: 0 }} exit={{ scale: 0.96, opacity: 0, y: 10 }}
              className="hudby-surface hudby-border w-full max-w-md overflow-hidden rounded-2xl border shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="hudby-border flex items-center gap-3 border-b px-5 py-4" style={{ borderColor: "rgba(var(--hudby-border-rgb),0.6)" }}>
                <div className="flex h-9 w-9 items-center justify-center rounded-xl" style={{ background: "rgba(var(--hudby-danger-rgb),0.1)" }}>
                  <Trash2 size={17} style={{ color: "rgb(var(--hudby-danger-rgb))" }} />
                </div>
                <div className="flex-1">
                  <h3 className="hudby-text-bright text-[15px] font-semibold">Delete user data</h3>
                </div>
                <button onClick={() => setDeleteTarget(null)} className="hudby-muted hover:hudby-text flex h-8 w-8 items-center justify-center rounded-lg">
                  <X size={16} />
                </button>
              </div>
              <div className="px-5 py-5">
                <p className="hudby-muted text-[13px]">
                  This will permanently delete all personal data for{" "}
                  <span className="hudby-text font-medium">{deleteTarget.full_name || deleteTarget.email}</span> —
                  conversations, bots, projects, API keys, and connectors. Payment and usage
                  records will be retained for compliance. This cannot be undone.
                </p>
                <div className="mt-6 flex justify-end gap-2">
                  <button onClick={() => setDeleteTarget(null)} className="hudby-muted hover:hudby-text rounded-lg px-3.5 py-2 text-[13px] font-medium">Cancel</button>
                  <button onClick={deleteUser} disabled={deleting}
                    className="flex items-center gap-2 rounded-lg bg-[rgb(var(--hudby-danger-rgb))] px-4 py-2 text-[13px] font-medium text-white disabled:opacity-50">
                    {deleting ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />} Delete data
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function RoleSelector({ value, onChange, disabled }) {
  const [open, setOpen] = useState(false);
  const current = ROLES.find((r) => r.value === value) || ROLES[1];

  return (
    <div className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        disabled={disabled}
        className="hudby-border flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[12px] font-medium transition-colors disabled:opacity-50"
        style={{ color: `rgb(${current.color})` }}
      >
        {disabled ? <Loader2 size={13} className="animate-spin" /> : <current.icon size={13} />}
        {current.label}
        <ChevronDown size={12} className="hudby-muted" />
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div className="hudby-surface hudby-border absolute left-0 top-full z-20 mt-1 w-40 overflow-hidden rounded-lg border shadow-xl">
            {ROLES.map((r) => (
              <button
                key={r.value}
                onClick={() => { onChange(r.value); setOpen(false); }}
                className={`flex w-full items-center gap-2 px-3 py-2 text-[12.5px] font-medium transition-colors hover:bg-[rgba(var(--hudby-accent-rgb),0.08)] ${value === r.value ? "hudby-text-bright" : "hudby-muted"}`}
              >
                <r.icon size={13} style={{ color: `rgb(${r.color})` }} /> {r.label}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}