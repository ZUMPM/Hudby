export default function ApiKeyFormSection({ label, optional, children }) {
  return (
    <div className="min-w-0">
      <div className="hudby-muted mb-1.5 flex items-center gap-1.5 text-[11.5px] font-medium">
        <span>{label}</span>{optional && <span className="font-normal opacity-60">(optional)</span>}
      </div>
      {children}
    </div>
  );
}