// HUDby atmospheric backdrop for the chat surface.
// Theme-aware: a deep charcoal field with a soft purple spill in dark mode,
// a light lavender wash in light mode.

import { motion } from "framer-motion";
import { useTheme } from "./ThemeProvider";

export default function AmbientLight({ intensity = 0 }) {
  const { theme } = useTheme();
  const dark = theme !== "light";
  const active = intensity >= 1;
  const generating = intensity >= 2;

  if (!dark) {
    const spillOpacity = generating ? 0.7 : active ? 0.55 : 0.4;
    return (
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {/* Base wash — light lavender-grey */}
        <div className="absolute inset-0" style={{ background: "#f4f5f8" }} />
        {/* Top-right soft purple spill */}
        <motion.div
          className="absolute -right-[12rem] -top-[14rem] h-[44rem] w-[44rem] rounded-full"
          style={{
            background:
              "radial-gradient(circle, rgba(196,170,255,0.5) 0%, rgba(196,170,255,0.18) 36%, transparent 70%)",
            filter: "blur(40px)",
          }}
          animate={{ opacity: [spillOpacity * 0.85, spillOpacity, spillOpacity * 0.85], scale: [1, 1.03, 1] }}
          transition={{ duration: generating ? 7 : active ? 11 : 16, ease: "easeInOut", repeat: Infinity }}
        />
        {/* Faint cool bloom low-left */}
        <motion.div
          className="absolute -bottom-[16rem] -left-[10rem] h-[34rem] w-[34rem] rounded-full"
          style={{
            background:
              "radial-gradient(circle, rgba(224,214,255,0.4) 0%, rgba(224,214,255,0.12) 45%, transparent 70%)",
            filter: "blur(48px)",
          }}
          animate={{ opacity: [0.3, 0.5, 0.3], x: [0, 16, 0] }}
          transition={{ duration: generating ? 12 : 18, ease: "easeInOut", repeat: Infinity }}
        />
      </div>
    );
  }

  const spillOpacity = generating ? 0.95 : active ? 0.8 : 0.6;
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {/* Base wash — deep charcoal */}
      <div className="absolute inset-0" style={{ background: "#0f0f12" }} />

      {/* Top-right purple spill — the signature light source */}
      <motion.div
        className="absolute -right-[12rem] -top-[14rem] h-[44rem] w-[44rem] rounded-full"
        style={{
          background:
            "radial-gradient(circle, rgba(58,42,80,0.92) 0%, rgba(40,28,64,0.5) 32%, rgba(18,18,20,0.18) 56%, transparent 72%)",
          filter: "blur(40px)",
        }}
        animate={{ opacity: [spillOpacity * 0.85, spillOpacity, spillOpacity * 0.85], scale: [1, 1.03, 1] }}
        transition={{ duration: generating ? 7 : active ? 11 : 16, ease: "easeInOut", repeat: Infinity }}
      />

      {/* A faint secondary cool bloom low-left for depth */}
      <motion.div
        className="absolute -bottom-[16rem] -left-[10rem] h-[34rem] w-[34rem] rounded-full"
        style={{
          background:
            "radial-gradient(circle, rgba(30,27,46,0.55) 0%, rgba(18,18,20,0.2) 45%, transparent 70%)",
          filter: "blur(48px)",
        }}
        animate={{ opacity: [0.45, 0.65, 0.45], x: [0, 16, 0] }}
        transition={{ duration: generating ? 12 : 18, ease: "easeInOut", repeat: Infinity }}
      />
    </div>
  );
}