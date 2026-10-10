import { motion } from "framer-motion";
import EchoLogo from "./EchoLogo";

export default function Message({ role, text }) {
  const isUser = role === "user";
  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
      className={`flex gap-3 ${isUser ? "flex-row-reverse" : "flex-row"}`}
    >
      <div className="mt-0.5 shrink-0">
        {isUser ? (
          <div className="echo-text flex h-8 w-8 items-center justify-center rounded-full text-[12px] font-semibold text-white" style={{ background: "linear-gradient(135deg, rgb(var(--echo-accent-rgb)), rgb(var(--echo-accent-deep-rgb)))" }}>
            U
          </div>
        ) : (
          <div className="flex h-8 w-8 items-center justify-center rounded-full echo-surface" style={{ boxShadow: "inset 0 0 0 1px rgba(var(--echo-accent-rgb),0.25)" }}>
            <EchoLogo size={18} />
          </div>
        )}
      </div>
      <div
        className={`max-w-[80%] rounded-2xl px-4 py-3 text-[14.5px] leading-relaxed echo-text ${
          isUser ? "" : "echo-surface echo-border border"
        }`}
        style={isUser ? { background: "linear-gradient(135deg, rgba(179,136,255,0.16), rgba(124,77,255,0.08))", boxShadow: "inset 0 0 0 1px rgba(179,136,255,0.2)" } : undefined}
      >
        <p className="whitespace-pre-wrap">{text}</p>
      </div>
    </motion.div>
  );
}

export function ThinkingBubble() {
  return (
    <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} className="flex gap-3">
      <div className="mt-0.5 flex h-8 w-8 items-center justify-center rounded-full echo-surface" style={{ boxShadow: "inset 0 0 0 1px rgba(var(--echo-accent-rgb),0.25)" }}>
        <EchoLogo size={18} animated />
      </div>
      <div className="echo-surface echo-border flex items-center gap-1.5 rounded-2xl border px-4 py-3.5">
        {[0, 1, 2].map((i) => (
          <motion.span
            key={i}
            className="h-2 w-2 rounded-full"
            style={{ background: "rgb(var(--echo-accent-rgb))" }}
            animate={{ opacity: [0.3, 1, 0.3], y: [0, -3, 0] }}
            transition={{ duration: 1, ease: "easeInOut", repeat: Infinity, delay: i * 0.18 }}
          />
        ))}
      </div>
    </motion.div>
  );
}