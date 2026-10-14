import React from "react";
import { motion } from "framer-motion";
import AmbientLight from "@/components/hudby/AmbientLight";
import HudbyLogo from "@/components/hudby/HudbyLogo";

// Personalized Hudby auth layout — animated logo, ambient lighting, glass card.
// The `icon` prop is accepted for backward compatibility but replaced by the Hudby mark.
export default function AuthLayout({ icon: _Icon, title, subtitle, footer, children }) {
  return (
    <div className="hudby-bg relative min-h-screen flex items-center justify-center px-4 py-8 overflow-hidden">
      <div className="pointer-events-none absolute inset-0">
        <AmbientLight intensity={1} />
      </div>

      <motion.div
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        className="relative z-10 w-full max-w-md"
      >
        <div className="mb-7 text-center">
          <motion.div
            initial={{ scale: 0.85, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
            className="inline-flex drop-shadow-[0_0_24px_rgba(139,92,246,0.45)]"
          >
            <HudbyLogo size={52} animated glow />
          </motion.div>
          <motion.h1
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.15, duration: 0.4 }}
            className="hudby-text-bright mt-5 text-[26px] font-semibold tracking-tight"
          >
            {title}
          </motion.h1>
          {subtitle && (
            <motion.p
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.22, duration: 0.4 }}
              className="hudby-muted mt-1.5 text-[14px]"
            >
              {subtitle}
            </motion.p>
          )}
        </div>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.28, duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="hudby-glass hudby-hairline rounded-2xl p-7 shadow-2xl"
          style={{ boxShadow: "0 24px 48px -12px rgba(0,0,0,0.28)" }}
        >
          {children}
        </motion.div>

        {footer && (
          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.4, duration: 0.4 }}
            className="hudby-muted mt-6 text-center text-[13px]"
          >
            {footer}
          </motion.p>
        )}
      </motion.div>
    </div>
  );
}