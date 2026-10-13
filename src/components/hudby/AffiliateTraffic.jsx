import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid } from "recharts";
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
    <div className="mt-4 space-y-4">
      {/* Summary */}
      <div className="grid grid-cols-2 gap-2.5">
        <Summary icon={<MousePointerClick size={14} />} label="Total clicks" value={t.total_clicks || 0} />
        <Summary icon={<Users size={14} />} label="Free accounts" value={signups || 0} />
      </div>

      {/* Traffic chart */}
      <Section label="Traffic (last 30 days)">
        <div className="hudby-border hudby-surface-2 rounded-xl border p-2.5" style={{ height: 140 }}>
          {byDay.length ? (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={byDay} margin={{ top: 6, right: 8, left: -24, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(var(--hudby-border-rgb),0.4)" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 10, fill: "rgb(var(--hudby-muted-rgb))" }} tickLine={false} axisLine={false} minTickGap={20} />
                <YAxis tick={{ fontSize: 10, fill: "rgb(var(--hudby-muted-rgb))" }} tickLine={false} axisLine={false} allowDecimals={false} width={28} />
                <Tooltip
                  contentStyle={{ background: "rgb(var(--hudby-surface-3-rgb))", border: "1px solid rgb(var(--hudby-border-rgb))", borderRadius: 8, fontSize: 11 }}
                  labelStyle={{ color: "rgb(var(--hudby-muted-rgb))" }}
                  itemStyle={{ color: "rgb(var(--hudby-text-bright-rgb))" }}
                />
                <Line type="monotone" dataKey="count" stroke="rgb(var(--hudby-accent-rgb))" strokeWidth={2.5} dot={{ r: 2.5, fill: "rgb(var(--hudby-accent-rgb))" }} activeDot={{ r: 4 }} name="Clicks" />
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <Empty label="No traffic yet" />
          )}
        </div>
      </Section>

      {/* Countries */}
      <Section label="Countries">
        <div className="hudby-border hudby-surface-2 hudby-scroll max-h-40 overflow-y-auto rounded-xl border p-2 space-y-1.5">
          {byCountry.length ? byCountry.map((c) => (
            <div key={c.code || "unknown"} className="flex items-center gap-2 px-1.5">
              <span className="text-[15px] leading-none">{flagEmoji(c.code)}</span>
              <span className="hudby-text flex-1 truncate text-[12px]">{countryName(c.code)}</span>
              <div className="h-1.5 w-16 rounded-full" style={{ background: "rgba(var(--hudby-border-rgb),0.5)" }}>
                <div className="h-1.5 rounded-full" style={{ width: `${(c.count / maxCountry) * 100}%`, background: "rgb(var(--hudby-accent-rgb))" }} />
              </div>
              <span className="hudby-muted w-7 text-right text-[11px]">{c.count}</span>
            </div>
          )) : <Empty label="No country data yet" />}
        </div>
      </Section>

      {/* Devices */}
      <Section label="Devices">
        <div className="grid grid-cols-3 gap-2">
          {["mobile", "tablet", "desktop"].map((d) => {
            const rec = byDevice.find((x) => x.device === d) || { count: 0 };
            const Icon = deviceIcon[d] || Globe;
            return (
              <div key={d} className="hudby-border hudby-surface-2 rounded-xl border px-2 py-2 text-center">
                <Icon size={15} className="hudby-muted mx-auto" />
                <p className="hudby-text-bright mt-0.5 text-[15px] font-semibold">{rec.count}</p>
                <p className="hudby-muted text-[10px] capitalize">{d}</p>
              </div>
            );
          })}
        </div>
      </Section>
    </div>
  );
}

function Section({ label, children }) {
  return (
    <div>
      <p className="hudby-muted mb-1.5 text-[10.5px] font-semibold uppercase tracking-wider">{label}</p>
      {children}
    </div>
  );
}

function Summary({ icon, label, value }) {
  return (
    <div className="hudby-border hudby-surface-2 rounded-xl border px-3 py-2">
      <div className="hudby-muted flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider">{icon} {label}</div>
      <p className="hudby-text-bright mt-0.5 text-[18px] font-semibold tracking-tight">{value}</p>
    </div>
  );
}

function Empty({ label }) {
  return (
    <div className="flex h-full min-h-[60px] items-center justify-center">
      <p className="hudby-muted text-[11.5px]">{label}</p>
    </div>
  );
}