export default function ApiKeyUsage({ label, used, limit, paused, revoked }) {
  const percent = Math.min(100, (used / limit) * 100);
  const tone = revoked ? "--hudby-danger-rgb" : paused || percent > 80 ? "--hudby-warning-rgb" : "--hudby-accent-rgb";
  return (
    <div className="min-w-0 flex-1">
      <div className="hudby-muted mb-1 flex items-center justify-between gap-2 text-[10.5px]">
        <span>{label}</span>
        <span className="tabular-nums">{(used / 100).toFixed(2)} / {(limit / 100).toFixed(0)} cr</span>
      </div>
      <div className="hudby-surface-3 h-0.5 overflow-hidden rounded-full" role="progressbar" aria-label={`${label} credit usage`} aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
        <div className="h-full rounded-full" style={{ width: `${percent}%`, background: `rgb(var(${tone}))` }} />
      </div>
    </div>
  );
}