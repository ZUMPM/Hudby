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
      <div className="mt-4 flex items-center gap-4">
        <div className="h-[100px] w-[100px] shrink-0 animate-pulse rounded-full bg-[rgba(var(--hudby-accent-rgb),0.04)]" />
        <div className="flex-1 space-y-2">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-4 animate-pulse rounded bg-[rgba(var(--hudby-accent-rgb),0.04)]" />
          ))}
        </div>
      </div>
    );
  }

  const categories = CATEGORIES.map((c) => ({ ...c, credits: data[c.key] || 0 }));
  const total = categories.reduce((s, c) => s + c.credits, 0);
  const chartData = categories.filter((c) => c.credits > 0);
  const hasData = chartData.length > 0;
  const maxCategory = [...categories].sort((a, b) => b.credits - a.credits)[0];

  if (!hasData) {
    return (
      <div className="mt-4 flex items-center gap-3 rounded-lg hudby-surface-2 p-3">
        <div className="hudby-muted flex h-9 w-9 items-center justify-center rounded-full hudby-surface-3">
          <TrendingDown size={16} />
        </div>
        <div>
          <p className="hudby-text text-[12.5px] font-medium">No usage yet</p>
          <p className="hudby-muted text-[11.5px]">Credits burned will appear here</p>
        </div>
      </div>
    );
  }

  return (
    <div className="mt-4 flex items-center gap-5">
      {/* Donut chart — compact */}
      <div className="relative shrink-0" style={{ width: 104, height: 104 }}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={chartData}
              dataKey="credits"
              nameKey="label"
              cx="50%"
              cy="50%"
              innerRadius={28}
              outerRadius={46}
              paddingAngle={2}
              stroke="none"
            >
              {chartData.map((entry) => (
                <Cell key={entry.key} fill={entry.color} />
              ))}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="hudby-muted text-[8px] font-medium uppercase tracking-wider">Total</span>
          <span className="hudby-text-bright text-[13px] font-semibold leading-tight">{fmtCredits(total)}</span>
        </div>
      </div>

      {/* Legend — compact 2-col grid */}
      <div className="grid flex-1 grid-cols-2 gap-x-4 gap-y-1.5">
        {categories.map((c) => {
          const Icon = c.icon;
          const isMax = maxCategory.key === c.key && c.credits > 0;
          return (
            <div key={c.key} className="flex items-center gap-2">
              <div className="flex h-5 w-5 shrink-0 items-center justify-center rounded" style={{ background: `${c.color}1a` }}>
                <Icon size={10} style={{ color: c.color }} />
              </div>
              <span className={`truncate text-[11.5px] ${isMax ? "hudby-text-bright font-medium" : "hudby-text"}`}>
                {c.label}
              </span>
              <span className="hudby-mono hudby-muted ml-auto text-[11px]" style={{ minWidth: 42, textAlign: "right" }}>
                {fmtCredits(c.credits)}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}