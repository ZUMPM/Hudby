export default function ApiHelpAuthentication() {
  return (
    <div>
      <div className="hudby-muted mb-1.5 text-[10px] font-semibold uppercase tracking-[0.08em]">Authentication · use either header</div>
      <div className="hudby-surface-2 space-y-2 rounded-lg px-2.5 py-2">
        {[
          ["OpenAI", "Authorization: Bearer hudby_live_..."],
          ["Anthropic", "x-api-key: hudby_live_..."],
        ].map(([label, header]) => (
          <div key={label} className="flex items-start gap-2 text-[11px] leading-relaxed">
            <span className="hudby-muted w-14 shrink-0">{label}</span>
            <code className="hudby-mono hudby-text min-w-0 break-all">{header}</code>
          </div>
        ))}
      </div>
      <p className="hudby-muted mt-1 text-[11px] leading-relaxed">Replace <code className="hudby-mono">hudby_live_...</code> with your full key.</p>
    </div>
  );
}