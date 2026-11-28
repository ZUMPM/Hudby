import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid } from "recharts";
import { Smartphone, Tablet, Monitor, Users, MousePointerClick } from "lucide-react";

const flagEmoji = (code) => {
  if (!code || code.length !== 2) return "🌐";
  return String.fromCodePoint(...[...code.toUpperCase()].map((c) => 127397 + c.charCodeAt(0)));
};

const countryName = (code) => {
  if (!code) return "Unknown";
  try { return new Intl.DisplayNames(["en"], { type: "region" }).of(code.toUpperCase()) || code; } catch { return code; }
};

// Fill the last 30 days so the chart always draws a full line (days with no clicks = 0).
function buildDays(rows) {
  const counts = {};
  (rows || []).forEach((r) => {
    const dt = new Date(r.date);
    if (isNaN(dt)) return;
    const k = dt.toISOString().slice(0, 10);
    counts[k] = (counts[k] || 0) + (r.count || 0);
  });
  return Array.from({ length: 30 }, (_, i) => {
    const dt = new Date(Date.now() - (29 - i) * 86400000);
    const k = dt.toISOString().slice(0, 10);
    return { label: dt.toLocaleDateString(undefined, { month: "short", day: "numeric", timeZone: "UTC" }), count: counts[k] || 0 };
  });
}

const DEVICES = [
  { key: "mobile", label: "Mobile", Icon: Smartphone },
  { key: "tablet", label: "Tablet", Icon: Tablet },
  { key: "desktop", label: "Desktop", Icon: Monitor },
];

export default function AffiliateTraffic({ traffic, signups }) {
  const t = traffic || {};
  const byCountry = t.by_country || [];
  const byDevice = t.by_device || [];
  const days = buildDays(t.by_day);
  const total = t.total_clicks || 0;
  const maxCountry = Math.max(1, ...byCountry.map((c) => c.count));

  return (
    <div className="affiliate-traffic space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <Stat icon={<MousePointerClick size={13} />} label="Total clicks" value={total} />
        <Stat icon={<Users size={13} />} label="Free accounts" value={signups || 0} />
      </div>

      <Panel title="Traffic" hint="Last 30 days">
        <div className="h-[130px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={days} margin={{ top: 8, right: 6, left: -18, bottom: 0 }}>
              <CartesianGrid stroke="rgb(var(--hudby-border-rgb) / 0.6)" strokeDasharray="3 4" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 10, fill: "rgb(var(--hudby-muted-rgb))" }} tickLine={false} axisLine={false} interval={6} />
              <YAxis tick={{ fontSize: 10, fill: "rgb(var(--hudby-muted-rgb))" }} tickLine={false} axisLine={false} allowDecimals={false} width={34} />
              <Tooltip
                cursor={{ stroke: "rgb(var(--hudby-accent-rgb) / 0.35)", strokeWidth: 1 }}
                contentStyle={{ background: "rgb(var(--hudby-surface-3-rgb))", border: "1px solid rgb(var(--hudby-border-rgb))", borderRadius: 10, fontSize: 11, padding: "6px 10px" }}
                labelStyle={{ color: "rgb(var(--hudby-muted-rgb))", marginBottom: 2 }}
                itemStyle={{ color: "rgb(var(--hudby-accent-bright-rgb))", padding: 0 }}
              />
              <Line
                type="monotone" dataKey="count" name="Clicks"
                stroke="rgb(var(--hudby-accent-rgb))" strokeWidth={2.25} dot={false}
                activeDot={{ r: 4, fill: "rgb(var(--hudby-accent-bright-rgb))", stroke: "rgb(var(--hudby-surface-rgb))", strokeWidth: 2 }}
                style={{ filter: "drop-shadow(0 0 6px rgb(139 92 246 / 0.45))" }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </Panel>

      <div className="grid gap-3 sm:grid-cols-2">
        <Panel title="Countries" hint={`${byCountry.length}`}>
          <div className="hudby-scroll h-[112px] space-y-1 overflow-y-auto pr-1">
            {byCountry.length ? byCountry.map((c) => (
              <Row key={c.code || "unknown"} lead={<span className="text-[14px] leading-none">{flagEmoji(c.code)}</span>} label={countryName(c.code)} value={c.count} pct={c.count / maxCountry} />
            )) : <Empty label="No visits yet" />}
          </div>
        </Panel>

        <Panel title="Devices">
          <div className="h-[112px] space-y-1">
            {DEVICES.map(({ key, label, Icon }) => {
              const count = byDevice.find((d) => d.device === key)?.count || 0;
              return <Row key={key} lead={<Icon size={13} className="hudby-muted" />} label={label} value={count} pct={total ? count / total : 0} />;
            })}
          </div>
        </Panel>
      </div>
    </div>
  );
}

function Panel({ title, hint, children }) {
  return (
    <div className="affiliate-traffic-panel hudby-surface-2 hudby-border rounded-xl border p-3">
      <div className="mb-2 flex items-center justify-between">
        <span className="hudby-text-bright text-[12px] font-semibold">{title}</span>
        {hint && <span className="hudby-muted text-[10.5px]">{hint}</span>}
      </div>
      {children}
    </div>
  );
}

function Row({ lead, label, value, pct }) {
  return (
    <div className="flex items-center gap-2 rounded-lg px-1.5 py-1.5 transition-colors hover:bg-[rgb(var(--hudby-surface-3-rgb))]">
      <span className="flex w-4 shrink-0 justify-center">{lead}</span>
      <span className="hudby-text min-w-0 flex-1 truncate text-[12px]">{label}</span>
      <div className="h-1 w-12 shrink-0 overflow-hidden rounded-full" style={{ background: "rgb(var(--hudby-border-rgb))" }}>
        <div className="h-full rounded-full" style={{ width: `${Math.round(pct * 100)}%`, background: "rgb(var(--hudby-accent-rgb))" }} />
      </div>
      <span className="hudby-text-bright w-6 shrink-0 text-right text-[11.5px] font-medium">{value}</span>
    </div>
  );
}

function Stat({ icon, label, value }) {
  return (
    <div className="affiliate-traffic-stat hudby-surface-2 hudby-border rounded-xl border px-3.5 py-2.5">
      <div className="hudby-muted flex items-center gap-1.5 text-[10.5px] font-medium">{icon} {label}</div>
      <p className="hudby-text-bright mt-0.5 text-[20px] font-semibold leading-tight tracking-tight">{value}</p>
    </div>
  );
}

function Empty({ label }) {
  return <div className="hudby-muted flex h-full items-center justify-center text-[11.5px]">{label}</div>;
}