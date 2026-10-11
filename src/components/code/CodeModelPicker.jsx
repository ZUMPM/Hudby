const MODELS = [
  { id: "deepseek-flash", label: "Flash" },
  { id: "deepseek-v4-pro", label: "Pro" },
];

// Small Flash / Pro toggle shown under the chat input.
export default function CodeModelPicker({ value, onChange, disabled }) {
  return (
    <div className="hudby-border inline-flex shrink-0 rounded-lg border p-0.5">
      {MODELS.map((m) => {
        const active = value === m.id;
        return (
          <button
            key={m.id}
            type="button"
            disabled={disabled}
            onClick={() => onChange(m.id)}
            className={`rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors disabled:opacity-50 ${active ? "hudby-text-bright" : "hudby-muted"}`}
            style={active ? { background: "rgba(var(--hudby-accent-rgb),0.15)" } : undefined}
          >
            {m.label}
          </button>
        );
      })}
    </div>
  );
}