// Shared glass button — matches the home chat send button (slightly less glow).
// variant "ghost" rests as a quiet grey button and turns into the glass style on hover.
// Use the `.hudby-glass-btn` / `.hudby-glass-btn-ghost` classes directly for <a>/<Link>/form submits.

export default function GlassButton({ children, variant = "solid", className = "", ...rest }) {
  const cls = variant === "ghost" ? "hudby-glass-btn-ghost" : "hudby-glass-btn";
  return (
    <button className={`group ${cls} ${className}`} {...rest}>
      {children}
    </button>
  );
}