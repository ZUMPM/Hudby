import { motion } from "framer-motion";

// Circular stylized swirl "Echo" mark. Color adapts to theme via currentColor.
export default function EchoLogo({ size = 28, animated = false, glow = true }) {
  const swirl = (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="echoGradL" x1="6" y1="6" x2="42" y2="42" gradientUnits="userSpaceOnUse">
          <stop stopColor="#c4a7ff" />
          <stop offset="0.5" stopColor="#b388ff" />
          <stop offset="1" stopColor="#7c4dff" />
        </linearGradient>
        <radialGradient id="echoCoreL" cx="24" cy="24" r="10" gradientUnits="userSpaceOnUse">
          <stop stopColor="#ffffff" stopOpacity="0.9" />
          <stop offset="1" stopColor="#b388ff" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="24" cy="24" r="22" stroke="url(#echoGradL)" strokeWidth="1.5" opacity="0.35" />
      <path
        d="M24 6c10 0 18 8 18 18 0 6-4 10-10 10-4 0-7-3-7-6 0-2 1.5-3.5 3.5-3.5 1.3 0 2.5 1 2.5 2.3 0 .8-.6 1.4-1.4 1.4"
        stroke="url(#echoGradL)"
        strokeWidth="2.4"
        strokeLinecap="round"
        fill="none"
      />
      <path
        d="M24 42c-10 0-18-8-18-18 0-6 4-10 10-10 4 0 7 3 7 6 0 2-1.5 3.5-3.5 3.5-1.3 0-2.5-1-2.5-2.3 0-.8.6-1.4 1.4-1.4"
        stroke="url(#echoGradL)"
        strokeWidth="2.4"
        strokeLinecap="round"
        fill="none"
        opacity="0.7"
      />
      <circle cx="24" cy="24" r="9" fill="url(#echoCoreL)" />
    </svg>
  );

  const glowClass = glow ? "drop-shadow-[0_0_10px_rgba(179,136,255,0.45)]" : "";

  if (!animated) return <div className={glowClass}>{swirl}</div>;

  return (
    <motion.div
      className={glow ? "drop-shadow-[0_0_12px_rgba(179,136,255,0.55)]" : ""}
      animate={{ rotate: 360 }}
      transition={{ duration: 18, ease: "linear", repeat: Infinity }}
    >
      {swirl}
    </motion.div>
  );
}