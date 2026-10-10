import { motion } from "framer-motion";

// HUDby mark — a glowing violet sphere with an orbital ring and a sparkle.
// Matches the reference: planet/sphere + ring + star-burst, soft violet glow.
export default function HudbyLogo({ size = 28, animated = false, glow = true }) {
  const gradId = "hudby-sphere";
  const ringId = "hudby-orbit";
  const coreId = "hudby-core";
  const sparkId = "hudby-spark";

  const mark = (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <radialGradient id={coreId} cx="24" cy="24" r="14" gradientUnits="userSpaceOnUse">
          <stop stopColor="#e9d5ff" />
          <stop offset="0.45" stopColor="#a78bfa" />
          <stop offset="1" stopColor="#6d28d9" />
        </radialGradient>
        <linearGradient id={gradId} x1="6" y1="6" x2="42" y2="42" gradientUnits="userSpaceOnUse">
          <stop stopColor="#c4b5fd" />
          <stop offset="1" stopColor="#7c3aed" />
        </linearGradient>
        <radialGradient id={ringId} cx="24" cy="24" r="22" gradientUnits="userSpaceOnUse">
          <stop stopColor="#8b5cf6" stopOpacity="0.3" />
          <stop offset="1" stopColor="#8b5cf6" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={sparkId} x1="30" y1="6" x2="38" y2="14" gradientUnits="userSpaceOnUse">
          <stop stopColor="#ffffff" />
          <stop offset="1" stopColor="#c4b5fd" />
        </linearGradient>
      </defs>

      {/* Ambient glow disc */}
      <circle cx="24" cy="24" r="23" fill={`url(#${ringId})`} />

      {/* Orbital ring — tilted ellipse */}
      <motion.ellipse
        cx="24" cy="24" rx="20" ry="8"
        stroke={`url(#${gradId})`} strokeWidth="1.5" fill="none" opacity="0.55"
        transform="rotate(-28 24 24)"
        style={{ transformOrigin: "center" }}
        {...(animated ? { animate: { rotate: 360 }, transition: { duration: 28, ease: "linear", repeat: Infinity } } : {})}
      />

      {/* Sphere core */}
      <circle cx="24" cy="24" r="13" fill={`url(#${coreId})`} />
      {/* Specular highlight */}
      <ellipse cx="20" cy="19" rx="5.5" ry="3.5" fill="#ffffff" fillOpacity="0.45" />

      {/* Sparkle / star-burst upper-right */}
      <motion.path
        d="M33 7 L34.2 11 L38 12.2 L34.2 13.4 L33 17.4 L31.8 13.4 L28 12.2 L31.8 11 Z"
        fill={`url(#${sparkId})`}
        {...(animated ? { animate: { opacity: [0.7, 1, 0.7], scale: [0.9, 1.05, 0.9] }, transition: { duration: 3.4, ease: "easeInOut", repeat: Infinity } } : {})}
        style={{ transformOrigin: "33px 12.2px" }}
      />
    </svg>
  );

  if (!animated) return <div className={glow ? "drop-shadow-[0_0_12px_rgba(167,139,250,0.55)]" : ""}>{mark}</div>;

  return (
    <motion.div
      className={glow ? "drop-shadow-[0_0_14px_rgba(167,139,250,0.6)]" : ""}
      animate={{ scale: [1, 1.03, 1] }}
      transition={{ duration: 6, ease: "easeInOut", repeat: Infinity }}
    >
      {mark}
    </motion.div>
  );
}