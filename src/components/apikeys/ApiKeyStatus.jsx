const STATUS = {
  active: { label: "Active", tone: "--hudby-success-rgb" },
  paused: { label: "Paused", tone: "--hudby-warning-rgb" },
  revoked: { label: "Revoked", tone: "--hudby-danger-rgb" },
  expired: { label: "Expired", tone: "--hudby-warning-rgb" },
};

export default function ApiKeyStatus({ status }) {
  const state = STATUS[status] || STATUS.active;
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full px-1.5 py-0.5 text-[10.5px] font-medium"
      style={{ color: `rgb(var(${state.tone}))`, background: `rgba(var(${state.tone}),0.08)` }}>
      <span className="h-1 w-1 rounded-full bg-current" />{state.label}
    </span>
  );
}