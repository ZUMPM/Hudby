const STEPS = [
  ["Copy the base URL", "Paste it into your app's API settings."],
  ["Paste your API key", "Use the full key saved when you created it."],
  ["Send a message", "Your key's selected model handles the response."],
];

export default function ApiHelpQuickStart() {
  return (
    <ol className="space-y-2">
      {STEPS.map(([title, detail], index) => (
        <li key={title} className="flex items-start gap-2">
          <span className="settings-accent-icon mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-[10px] font-semibold">{index + 1}</span>
          <div className="min-w-0 text-[11.5px] leading-relaxed">
            <span className="hudby-text font-medium">{title}. </span><span className="hudby-muted">{detail}</span>
          </div>
        </li>
      ))}
    </ol>
  );
}