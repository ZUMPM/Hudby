const MODELS = [
  { id: "deepseek-flash", name: "Flash", desc: "Fast & affordable" },
  { id: "deepseek-v4-pro", name: "Pro", desc: "Smarter reasoning" },
];

export default function ApiKeyModelPicker({ value, onChange }) {
  return (
    <div className="hudby-switcher grid w-full grid-cols-2 gap-1">
      {MODELS.map(model => (
        <button key={model.id} type="button" onClick={() => onChange(model.id)} aria-pressed={value === model.id}
          className={`rounded-lg border px-3 py-2 text-left transition-colors ${value === model.id ? "hudby-surface-3 hudby-border hudby-text-bright" : "border-transparent hudby-muted hover:hudby-text"}`}>
          <div className="text-[13px] font-semibold">{model.name}</div>
          <div className="hudby-muted mt-0.5 text-[11px]">{model.desc}</div>
        </button>
      ))}
    </div>
  );
}