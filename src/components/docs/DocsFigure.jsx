// Reusable figure wrapper — border, rounded surface, optional caption.
// Wraps any visual (UI mockup, diagram, table) for consistent presentation.
export default function DocsFigure({ caption, children, pad = true }) {
  return (
    <figure className="my-6">
      <div
        className="hudby-surface-2 hudby-border overflow-hidden rounded-xl border"
        style={{ padding: pad ? "1.5rem" : 0 }}
      >
        {children}
      </div>
      {caption && (
        <figcaption className="hudby-muted mt-2.5 text-center text-[12.5px] leading-relaxed">
          {caption}
        </figcaption>
      )}
    </figure>
  );
}