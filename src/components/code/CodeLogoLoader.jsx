import { motion } from "framer-motion";
import HudbyLogo from "@/components/hudby/HudbyLogo";

// Replaces spinner loading icons with the animated Hudby logo gif.
// The gif animates on its own; this adds a gentle pulse so it reads as "working".
export default function CodeLogoLoader({ size = 24 }) {
  return (
    <motion.div
      animate={{ scale: [1, 1.08, 1], opacity: [0.85, 1, 0.85] }}
      transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut" }}
      className="drop-shadow-[0_0_10px_rgba(167,139,250,0.4)]"
    >
      <HudbyLogo size={size} glow={false} />
    </motion.div>
  );
}