import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid } from "recharts";
import { Smartphone, Tablet, Monitor, Globe, Users, MousePointerClick } from "lucide-react";

const flagEmoji = (code) => {
  if (!code || code.length !== 2) return "🌐";
  return String.fromCodePoint(...[...code.toUpperCase()].map((c) => 127397 + c.charCodeAt(0)));
};

const countryName = (code) => {
  if (!code) return "Unknown";
  try {
    return new Intl.DisplayNames(["en"], { type: "region" }).of(code.toUpperCase()) || "Unknown";
  } catch {
    return code;
  }
};

const fmtDay = (d) => {
  try {
    return new Date(d).toLocaleDateString(undefined, { month: "short", day: "numeric" });
  } catch {
    return d;
  }
};

export default function AffiliateTraffic({ traffic, signups }) {
  const t = traffic || {};
  const byCountry = t.by_country || [];
  const byDevice = t.by_device || [];
  const byDay = (t.by_day || []).map((d) => ({ ...d, label: fmtDay(d.date) }));
  const maxCountry = Math.max(1, ...byCountry.map((c) => c.count));
  const deviceIcon = { mobile: Smartphone, tablet: Tablet, desktop: Monitor };

  return (
    <div className="mt-5 space-y-5">
      {/* Summary */}
      <div className="grid grid-cols-2 gap-2.5">
        <Summary icon={<MousePointerClick size={15} />} label="Total clicks" value={t.total_clicks || 0} />
        <Summary icon={<Users size={15} />} label="Free accounts" value={signups || 0} />
      </div>

      {/* Traffic chart */}
      <div>
        <p className="hudby-muted mb-2 text-[11px] font-medium uppercase tracking-wider">Traffic (last 30 days)</p>
        <div className="hudby-border hudby-surface-2 rounded-xl border p-3" style={{ height: 180 }}>
          {byDay.length ? (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={byDay} margin={{ top: 6, right: 6, left: -22, bottom: 0 }}>
                <defs>
                  <linearGradient id="affGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="rgb(var(--hudby-accent-rgb))" stopOpacity={0.5} />
                    <stop offset="100%" stopColor="rgb(var(--hudby-accent-rgb))" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(var(--hudby-border-rgb),0.4)" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 10, fill: "rgb(var(--hudby-muted-rgb))" }} tickLine={false} axisLine={false} minTickGap={20} />
                <YAxis tick={{ fontSize: 10, fill: "rgb(var(--hudby-muted-rgb))" }} tickLine={false} axisLine={false} allowDecimals={false} />
                <Tooltip
                  contentStyle={{ background: "rgb(var(--hudby-surface-3-rgb))", border: "1px solid rgb(var(--hudby-border-rgb))", borderRadius: 8, fontSize: 11 }}
                  labelStyle={{ color: "rgb(var(--hudby-muted-rgb))" }}
                  itemStyle={{ color: "rgb(var(--hudby-text-bright-rgb))" }}
                />
                <Area type="monotone" dataKey="count" stroke="rgb(var(--hudby-accent-rgb))" strokeWidth={2} fill="url(#affGrad)" name="Clicks" />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <Empty label="No traffic yet" />
          )}
        </div>
      </div>

      {/* Countries */}
      <div>
        <p className="hudby-muted mb-2 text-[11px] font-medium uppercase tracking-wider">Countries</p>
        <div className="hudby-border hudby-surface-2 hudby-scroll max-h-[200px] overflow-y-auto rounded-xl border p-2 space-y-1.5">
          {byCountry.length ? byCountry.map((c) => (
            <div key={c.code || "unknown"} className="flex items-center gap-2 px-1.5">
              <span className="text-[16px] leading-none">{flagEmoji(c.code)}</span>
              <span className="hudby-text flex-1 truncate text-[12px]">{countryName(c.code)}</span>
              <div className="h-1.5 w-20 rounded-full" style={{ background: "rgba(var(--hudby-border-rgb),0.5)" }}>
                <div className="h-1.5 rounded-full" style={{ width: `${(c.count / maxCountry) * 100}%`, background: "rgb(var(--hudby-accent-rgb))" }} />
              </div>
              <span className="hudby-muted w-8 text-right text-[11px]">{c.count}</span>
            </div>
          )) : <Empty label="No country data yet" />}
        </div>
      </div>

      {/* Devices */}
      <div>
        <p className="hudby-muted mb-2 text-[11px] font-medium uppercase tracking-wider">Devices</p>
        <div className="grid grid-cols-3 gap-2.5">
          {["mobile", "tablet", "desktop"].map((d) => {
            const rec = byDevice.find((x) => x.device === d) || { count: 0 };
            const Icon = deviceIcon[d] || Globe;
            return (
              <div key={d} className="hudby-border hudby-surface-2 rounded-xl border px-2 py-2.5 text-center">
                <Icon size={16} className="hudby-muted mx-auto" />
                <p className="hudby-text-bright mt-1 text-[16px] font-semibold">{rec.count}</p>
                <p className="hudby-muted text-[10.5px] capitalize">{d}</p>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function Summary({ icon, label, value }) {
  return (
    <div className="hudby-border hudby-surface-2 rounded-xl border px-3 py-2.5">
      <div className="hudby-muted flex items-center gap-1.5 text-[10.5px] font-medium uppercase tracking-wider">{icon} {label}</div>
      <p className="hudby-text-bright mt-1 text-[20px] font-semibold tracking-tight">{value}</p>
    </div>
  );
}

function Empty({ label }) {
  return (
    <div className="flex h-full min-h-[60px] items-center justify-center">
      <p className="hudby-muted text-[12px]">{label}</p>
    </div>
  );
}