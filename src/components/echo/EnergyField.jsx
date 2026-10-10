import { motion } from "framer-motion";
import { useTheme } from "./ThemeProvider";

// Echo color tokens per theme. Purple accents are shared; surfaces adapt.
const T = {
  dark: {
    field: "rgba(179,136,255,0.22)",
    field2: "rgba(124,77,255,0.10)",
    cool: "rgba(99,102,241,0.14)",
    haloA: "rgba(179,136,255,0.85)",
    haloB: "rgba(196,167,255,0.35)",
    haloC: "rgba(124,77,255,0.6)",
    ring: "rgba(196,167,255,0.5)",
    mote: "rgba(196,167,255,0.9)",
    moteGlow: "rgba(179,136,255,0.8)",
    baseOpacity: 0.55,
  },
  light: {
    field: "rgba(124,77,255,0.16)",
    field2: "rgba(179,136,255,0.10)",
    cool: "rgba(99,102,241,0.10)",
    haloA: "rgba(124,77,255,0.55)",
    haloB: "rgba(179,136,255,0.30)",
    haloC: "rgba(99,102,241,0.35)",
    ring: "rgba(124,77,255,0.35)",
    mote: "rgba(124,77,255,0.7)",
    moteGlow: "rgba(179,136,255,0.55)",
    baseOpacity: 0.4,
  },
};

// Living energy field: rotating conic halo tracing the edges, drifting bloom,
// a top-right spotlight, soft particles, and edge illumination.
// `active` intensifies motion (typing / generating); `theme` adapts the palette.
export default function EnergyField({ active = false }) {
  const { theme } = useTheme();
  const c = T[theme];

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {/* Top-right atmospheric spotlight */}
      <motion.div
        className="absolute -top-40 -right-32 h-[520px] w-[520px] rounded-full"
        style={{
          background: `radial-gradient(circle, ${c.field} 0%, ${c.field2} 35%, transparent 70%)`,
          filter: "blur(40px)",
        }}
        animate={{ opacity: [0.7, 1, 0.7], scale: [1, 1.06, 1] }}
        transition={{ duration: active ? 6 : 8, ease: "easeInOut", repeat: Infinity }}
      />

      {/* Secondary cool bloom, lower-left */}
      <motion.div
        className="absolute -bottom-44 -left-24 h-[420px] w-[420px] rounded-full"
        style={{
          background: `radial-gradient(circle, ${c.cool} 0%, transparent 65%)`,
          filter: "blur(50px)",
        }}
        animate={{ opacity: [0.5, 0.85, 0.5], x: [0, 30, 0], y: [0, -20, 0] }}
        transition={{ duration: active ? 9 : 12, ease: "easeInOut", repeat: Infinity }}
      />

      {/* Rotating conic halo that travels the perimeter */}
      <motion.div
        className="absolute inset-[-2px] rounded-[28px]"
        style={{
          background: `conic-gradient(from 0deg, transparent 0deg, ${c.haloA}00 40deg, ${c.haloA} 90deg, ${c.haloB} 130deg, transparent 180deg, transparent 320deg, ${c.haloC} 360deg)`,
          filter: "blur(14px)",
          opacity: active ? 0.9 : c.baseOpacity,
        }}
        animate={{ rotate: 360 }}
        transition={{ duration: active ? 6 : 12, ease: "linear", repeat: Infinity }}
      />
      {/* Inner tighter ring for crisp bloom */}
      <motion.div
        className="absolute inset-0 rounded-[26px]"
        style={{
          background: `conic-gradient(from 180deg, transparent 0deg, ${c.ring} 80deg, transparent 160deg, transparent 300deg, ${c.haloA.replace(/[\d.]+\)$/, "0.45)")} 360deg)`,
          filter: "blur(6px)",
          opacity: active ? 0.8 : 0.4,
        }}
        animate={{ rotate: -360 }}
        transition={{ duration: active ? 9 : 16, ease: "linear", repeat: Infinity }}
      />

      {/* Soft drifting particles */}
      {[0, 1, 2].map((i) => (
        <motion.div
          key={i}
          className="absolute h-1.5 w-1.5 rounded-full"
          style={{ background: c.mote, boxShadow: `0 0 16px 4px ${c.moteGlow}` }}
          animate={{
            x: [80 + i * 220, 400 + i * 120, 700 - i * 80, 420, 80 + i * 220],
            y: [60 + i * 120, 300, 120 + i * 60, 420, 60 + i * 120],
            opacity: [0, 1, 0.5, 1, 0],
            scale: [0.6, 1, 0.8, 1.1, 0.6],
          }}
          transition={{ duration: 14 + i * 3, ease: "easeInOut", repeat: Infinity, delay: i * 1.5 }}
        />
      ))}
    </div>
  );
}