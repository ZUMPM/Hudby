export default function SurfacePanel({ icon: Icon, title, subtitle, action, footer, children, scrollClassName = "", className = "" }) {
  return (
    <section className={`settings-card api-surface flex min-w-0 flex-col rounded-2xl p-5 ${className}`}>
      <div className="flex shrink-0 items-center gap-2.5">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
          style={{ background: "linear-gradient(135deg, rgba(var(--hudby-accent-rgb),0.15), rgba(var(--hudby-accent-deep-rgb),0.08))" }}>
          <Icon size={16} className="settings-accent-text" />
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="hudby-text-bright text-[15px] font-semibold">{title}</h3>
          {subtitle && <p className="hudby-muted mt-0.5 text-[12px] leading-relaxed">{subtitle}</p>}
        </div>
        {action}
      </div>
      <div className={`hudby-scroll mt-4 min-h-0 min-w-0 ${scrollClassName}`}>{children}</div>
      {footer && <div className="settings-divider mt-4 shrink-0 border-t pt-3">{footer}</div>}
    </section>
  );
}