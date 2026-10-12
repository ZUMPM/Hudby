import { useState, useEffect } from "react";
import { PieChart, Pie, Cell, ResponsiveContainer } from "recharts";
import { MessageSquare, Bot, Code, KeyRound, TrendingDown } from "lucide-react";
import { base44 } from "@/api/base44Client";

const CATEGORIES = [
  { key: "chat", label: "Chat", icon: MessageSquare, color: "#8b5cf6" },
  { key: "bot", label: "Bots", icon: Bot, color: "#c4b5fd" },
  { key: "code", label: "Code", icon: Code, color: "#6d28d7" },
  { key: "api", label: "API Keys", icon: KeyRound, color: "#6366f1" },
];

function fmtCredits(c) {
  const a = Math.abs(c);
  if (a >= 1) return c.toFixed(2);
  if (a >= 0.01) return c.toFixed(4);
  return c.toFixed(6);
}

export default function UsageBreakdownChart() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const res = await base44.entities.UsageRecord.aggregate({
          groupBy: "source",
          sum: "customer_charge_cents",
        });
        const rows = res.rows || [];
        const map = {};
        rows.forEach((r) => {
          map[r.source] = (r.sum_customer_charge_cents || 0) / 100;
        });
        setData(map);
      } catch {
        setData({});
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  if (loading) {
    return (
      <div className="hudby-surface hudby-border rounded-xl border p-5">
        <div className="h-4 w-28 animate-pulse rounded bg-[rgba(var(--hudby-accent-rgb),0.06)]" />
        <div className="mt-4 flex items-center justify-center" style={{ height: 160 }}>
          <div className="h-32 w-32 animate-pulse rounded-full bg-[rgba(var(--hudby-accent-rgb),0.04)]" />
        </div>
      </div>
    );
  }

  const categories = CATEGORIES.map((c) => ({
    ...c,
    credits: data[c.key] || 0,
  }));
  const total = categories.reduce((s, c) => s + c.credits, 0);
  const chartData = categories.filter((c) => c.credits > 0);
  const hasData = chartData.length > 0;
  const maxCategory = [...categories].sort((a, b) => b.credits - a.credits)[0];

  return (
    <div className="hudby-surface hudby-border rounded-xl border p-5">
      <div className="flex items-center gap-2">
        <TrendingDown size={14} style={{ color: "rgb(var(--hudby-accent-rgb))" }} />
        <h3 className="hudby-text-bright text-[14px] font-semibold">Usage Breakdown</h3>
      </div>

      {!hasData ? (
        <div className="flex flex-col items-center justify-center py-10 text-center">
          <div className="hudby-muted mb-2 flex h-12 w-12 items-center justify-center rounded-full hudby-surface-3">
            <TrendingDown size={20} />
          </div>
          <p className="hudby-text text-[13px] font-medium">No usage yet</p>
          <p className="hudby-muted mt-0.5 text-[12px]">Credits burned will appear here</p>
        </div>
      ) : (
        <>
          {/* Donut chart */}
          <div className="relative mt-3" style={{ height: 160 }}>
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={chartData}
                  dataKey="credits"
                  nameKey="label"
                  cx="50%"
                  cy="50%"
                  innerRadius={48}
                  outerRadius={70}
                  paddingAngle={2}
                  stroke="none"
                >
                  {chartData.map((entry) => (
                    <Cell key={entry.key} fill={entry.color} />
                  ))}
                </Pie>
              </PieChart>
            </ResponsiveContainer>
            {/* Center label */}
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="hudby-muted text-[10px] font-medium uppercase tracking-wider">Total</span>
              <span className="hudby-text-bright text-[18px] font-semibold">{fmtCredits(total)}</span>
              <span className="hudby-muted text-[10px]">credits</span>
            </div>
          </div>

          {/* Legend */}
          <div className="mt-3 space-y-1.5">
            {categories.map((c) => {
              const Icon = c.icon;
              const isMax = maxCategory.key === c.key && c.credits > 0;
              const pct = total > 0 ? (c.credits / total) * 100 : 0;
              return (
                <div
                  key={c.key}
                  className={`flex items-center justify-between rounded-lg px-2.5 py-1.5 ${
                    isMax ? "bg-[rgba(var(--hudby-accent-rgb),0.06)]" : ""
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <div className="flex h-6 w-6 items-center justify-center rounded-md" style={{ background: `${c.color}1a` }}>
                      <Icon size={12} style={{ color: c.color }} />
                    </div>
                    <span className={`text-[12.5px] ${isMax ? "hudby-text-bright font-medium" : "hudby-text"}`}>
                      {c.label}
                    </span>
                    {isMax && (
                      <span
                        className="rounded-full px-1.5 py-0.5 text-[9px] font-medium"
                        style={{ background: "rgba(var(--hudby-accent-rgb),0.15)", color: "rgb(var(--hudby-accent-rgb))" }}
                      >
                        Most
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="hudby-muted text-[10.5px]">{pct.toFixed(0)}%</span>
                    <span className="hudby-mono hudby-text-bright text-[12.5px] font-medium" style={{ minWidth: 60, textAlign: "right" }}>
                      {fmtCredits(c.credits)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}