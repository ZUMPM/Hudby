import { useId } from "react";
import { motion } from "framer-motion";
import { X } from "lucide-react";

export default function ApiKeyDialog({ icon: Icon, title, subtitle, tone = "accent", onClose, footer, children, wide = false }) {
  const titleId = useId();
  const tones = { accent: "--hudby-accent-rgb", success: "--hudby-success-rgb", danger: "--hudby-danger-rgb" };
  const color = tones[tone];
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-md" onClick={onClose}>
      <motion.div initial={{ scale: 0.96, opacity: 0, y: 8 }} animate={{ scale: 1, opacity: 1, y: 0 }} exit={{ scale: 0.96, opacity: 0, y: 8 }}
        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }} role="dialog" aria-modal="true" aria-labelledby={titleId}
        className={`settings-card api-dialog flex max-h-[85dvh] w-full flex-col overflow-hidden rounded-2xl shadow-2xl ${wide ? "max-w-lg" : "max-w-md"}`}
        onClick={event => event.stopPropagation()}>
        <div className="api-dialog-header api-divider flex shrink-0 items-center gap-3 border-b px-5 py-4">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
            style={{ color: `rgb(var(${color}))`, background: `linear-gradient(135deg, rgb(var(${color}) / 0.15), rgb(var(${color}) / 0.06))` }}><Icon size={16} /></div>
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="hudby-text-bright text-[15px] font-semibold leading-tight">{title}</h2>
            {subtitle && <p className="hudby-muted mt-1 text-[11.5px] leading-relaxed">{subtitle}</p>}
          </div>
          <button type="button" onClick={onClose} aria-label="Close dialog" className="hudby-muted hover:hudby-text flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors hover:bg-[rgb(var(--hudby-accent-rgb)/0.08)]"><X size={16} /></button>
        </div>
        <div className="hudby-scroll min-h-0 overflow-y-auto px-5 py-5">{children}</div>
        {footer && <div className="api-divider flex shrink-0 items-center justify-end gap-2 border-t px-5 py-3.5">{footer}</div>}
      </motion.div>
    </motion.div>
  );
}