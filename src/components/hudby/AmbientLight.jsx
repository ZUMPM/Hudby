// HUDby atmospheric backdrop for the chat surface.
//
// Matches the reference: a near-black charcoal field with a single soft
// purple radial spill emanating from the top-right corner. `active` lifts
// the spill slightly (typing / generating) but the composition is always
// the same — one calm light source, not a light show.

import { motion } from "framer-motion";

export default function AmbientLight({ intensity = 0 }) {
  const active = intensity >= 1;
  const generating = intensity >= 2;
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