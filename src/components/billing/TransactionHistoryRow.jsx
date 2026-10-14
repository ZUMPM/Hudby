import { Wallet } from "lucide-react";

function formatDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" }) + " · " + date.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
}

function fmtCredits(value) {
  const amount = Math.abs(value);
  if (amount >= 1) return value.toFixed(2);
  if (amount >= 0.01) return value.toFixed(4);
  return value.toFixed(6);
}

export default function TransactionHistoryRow({ transaction: tx }) {
  const positive = (tx.amount || 0) >= 0;
  return (
    <div className="hudby-border flex items-center justify-between gap-3 border-b py-2.5 last:border-0">
      <div className="flex min-w-0 items-center gap-2.5">
        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg" style={{ background: positive ? "rgba(var(--hudby-success-rgb),0.1)" : "rgba(var(--hudby-accent-rgb),0.08)" }}>
          <Wallet size={12} style={{ color: positive ? "rgb(var(--hudby-success-rgb))" : "rgb(var(--hudby-accent-rgb))" }} />
        </div>
        <div className="min-w-0">
          <div className="hudby-text truncate text-[12.5px] font-medium capitalize">{(tx.type || "").replace(/_/g, " ")}</div>
          <div className="hudby-muted text-[11px]">{formatDate(tx.created_date)}</div>
        </div>
      </div>
      <div className={`hudby-mono shrink-0 text-[13px] font-medium ${positive ? "text-[rgb(var(--hudby-success-rgb))]" : "hudby-text"}`}>
        {positive ? "+" : "-"}{fmtCredits(Math.abs(tx.amount || 0) / 100)} cr
      </div>
    </div>
  );
}