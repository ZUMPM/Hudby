import { motion } from "framer-motion";

// Same look as the home chat send button: glass purple gradient, soft chrome sheen, light streak on hover.
// variant "ghost" rests as a quiet grey button and turns into the glass style on hover.
const GLASS = {
  background: "linear-gradient(180deg, rgba(177,151,252,0.98) 0%, rgba(139,92,246,0.9) 42%, rgba(109,40,217,0.85) 100%)",
  boxShadow: "inset 0 1px 0 rgba(255,255,255,0.3), inset 0 -2px 3px rgba(60,30,110,0.35)",
};

export default function GlassButton({ children, variant = "solid", className = "", ...rest }) {
  const ghost = variant === "ghost";
  const reveal = ghost ? "opacity-0 transition-opacity duration-300 group-hover:opacity-100" : "";
  const tone = ghost
    ? "border-[rgb(var(--hudby-border-rgb))] bg-[rgb(var(--hudby-surface-3-rgb))] text-[rgb(var(--hudby-text-rgb))] hover:border-[rgba(196,170,255,0.6)] hover:text-white hover:shadow-[0_8px_26px_-5px_rgba(124,58,237,0.5)]"
    : "border-[rgba(196,170,255,0.6)] text-white shadow-[0_6px_20px_-6px_rgba(124,58,237,0.45)] hover:shadow-[0_8px_26px_-5px_rgba(124,58,237,0.6)]";

  return (
    <motion.button
      whileTap={{ scale: 0.97 }}
      className={`group relative flex items-center justify-center gap-1.5 overflow-hidden rounded-[10px] border font-semibold transition-all duration-300 disabled:cursor-default disabled:opacity-50 ${tone} ${className}`}
      {...rest}
    >
      <span className={`pointer-events-none absolute inset-0 ${reveal}`} style={GLASS} />
      <span className={`pointer-events-none absolute inset-0 ${reveal}`}>
        <span className="absolute inset-0" style={{ background: "linear-gradient(180deg, rgba(255,255,255,0.22) 0%, rgba(255,255,255,0.04) 40%, rgba(255,255,255,0) 58%)" }} />
        <span className="absolute inset-0 -translate-x-full transition-transform duration-700 ease-out group-hover:translate-x-full" style={{ background: "linear-gradient(115deg, rgba(255,255,255,0) 40%, rgba(255,255,255,0.16) 50%, rgba(255,255,255,0) 60%)" }} />
      </span>
      <span className="relative flex items-center gap-1.5 group-hover:drop-shadow-[0_1px_2px_rgba(60,30,110,0.5)]">{children}</span>
    </motion.button>
  );
}