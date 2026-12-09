import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { motion } from "framer-motion";
import { Link as LinkIcon, X } from "lucide-react";
import SourceLibrary from "./SourceLibrary";
import { useChatPalette } from "./chatPalette";

export default function LinkPicker({
  onEnabledUrlsChange,
  onSourceContextChange,
  onSelectedSourcesChange = undefined,
  selection = {},
  onSelectionChange,
  menuItem = false,
}) {
  const [open, setOpen] = useState(false);
  const [anchorRect, setAnchorRect] = useState(null);
  const rootRef = useRef(null);
  const triggerRef = useRef(null);
  const popupRef = useRef(null);
  const C = useChatPalette();

  useEffect(() => {
    const close = (event) => {
      if (rootRef.current && !rootRef.current.contains(event.target) && (!popupRef.current || !popupRef.current.contains(event.target))) setOpen(false);
    };
    const onKey = (event) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const updatePosition = () => {
      if (triggerRef.current) setAnchorRect(triggerRef.current.getBoundingClientRect());
    };
    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [open]);

  const flatCount = Object.values(selection.sources || {}).filter(Boolean).length;
  const legacyCount = Object.values(selection.links || {}).reduce((total, group) => total + (group?.enabled ? Object.values(group.items || {}).filter(Boolean).length : 0), 0)
    + Object.values(selection.files || {}).reduce((total, group) => total + (group?.enabled ? Object.values(group.items || {}).filter(Boolean).length : 0), 0)
    + Object.values(selection.code || {}).filter(Boolean).length;
  const count = flatCount || legacyCount;

  return (
    <div className="relative" ref={rootRef}>
      <button ref={triggerRef} type="button" onClick={() => setOpen((value) => !value)} title="Sources" aria-label="Sources"
        aria-expanded={open} className={menuItem ? "relative flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[12px] transition-colors hover:bg-[rgba(139,92,246,0.11)]" : "relative flex h-8 w-8 items-center justify-center rounded-lg transition-colors"}
        style={{ color: count ? C.sparkle : C.icon, background: count ? "rgba(139,92,246,0.08)" : "transparent" }}>
        <LinkIcon size={15} />{menuItem && <><span className="flex-1" style={{ color: C.text }}>Sources & links</span><span className="text-[10px]" style={{ color: C.muted }}>{count ? count + " selected" : "Optional"}</span></>}
        {count > 0 && !menuItem && <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[9px] font-semibold text-white" style={{ background: "rgb(var(--hudby-accent-rgb))" }}>{count > 99 ? "99+" : count}</span>}
      </button>
      {open && anchorRect && createPortal(
        <motion.div ref={popupRef} initial={{ opacity: 0, y: 7, scale: 0.985 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 7, scale: 0.985 }}
          transition={{ duration: 0.14 }} role="dialog" aria-label="Sources"
          className="hudby-popover-panel fixed w-[min(390px,calc(100vw-28px))] max-h-[min(82vh,680px)] overflow-hidden rounded-xl border hudby-border hudby-surface shadow-2xl"
          style={{ background: C.bg, zIndex: 10000, left: Math.max(14, Math.min(anchorRect.left, window.innerWidth - Math.min(390, window.innerWidth - 28) - 14)), bottom: Math.max(12, window.innerHeight - anchorRect.top + 8) }}>
          <SourceLibrary compact selection={selection} onSelectionChange={onSelectionChange}
            onEnabledUrlsChange={onEnabledUrlsChange} onSourceContextChange={onSourceContextChange}
            onSelectedSourcesChange={onSelectedSourcesChange} />
          <div className="flex items-center justify-end border-t px-3 py-2 hudby-border">
            <button type="button" onClick={() => setOpen(false)} className="hudby-muted flex items-center gap-1 rounded-md px-2 py-1 text-[10px] hover:hudby-text"><X size={11} /> Close</button>
          </div>
        </motion.div>,
        document.body
      )}
    </div>
  );
}
