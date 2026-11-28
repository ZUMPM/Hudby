import { motion, AnimatePresence } from "framer-motion";
import { ChevronLeft, ChevronRight } from "lucide-react";
import Favicon from "@/components/connectors/Favicon";
import { useChatPalette } from "./chatPalette";

// Palette provided by useChatPalette() below.

// Autocomplete dropdown for connector mentions. Shown when the user types / or @
// in the chat composer. Renders connected connectors filtered by the query.
export default function ConnectorMentionDropdown({ items, activeIndex, onSelect, onHover }) {
  const C = useChatPalette();
  const safeIndex = Number.isInteger(activeIndex) ? activeIndex : 0;
  const page = Math.floor(safeIndex / 15);
  const pageCount = Math.ceil(items.length / 15);
  const visibleItems = items.slice(page * 15, (page + 1) * 15);
  return (
    <AnimatePresence>
      {items.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 8, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 8, scale: 0.96 }}
          transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
          className="hudby-overlay-surface absolute bottom-full left-0 z-50 mb-3 w-[min(360px,calc(100vw-28px))] max-h-[min(70vh,520px)] overflow-hidden rounded-2xl border shadow-2xl backdrop-blur-2xl"
          style={{
            background: "linear-gradient(145deg, rgba(39,29,58,0.97) 0%, rgba(25,21,35,0.96) 58%, rgba(19,17,27,0.98) 100%)",
            borderColor: "rgba(167,139,250,0.38)",
            boxShadow: "0 20px 55px -22px rgba(0,0,0,0.88), 0 0 0 1px rgba(167,139,250,0.08), 0 10px 32px -18px rgba(139,92,246,0.65), inset 0 1px 0 rgba(255,255,255,0.12)",
            backdropFilter: "blur(24px) saturate(155%)",
            WebkitBackdropFilter: "blur(24px) saturate(155%)",
          }}
        >
          <div className="relative border-b px-3.5 py-3" style={{ borderColor: "rgba(167,139,250,0.18)", background: "linear-gradient(90deg, rgba(139,92,246,0.14), rgba(139,92,246,0.025) 75%, transparent)" }}>
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg border" style={{ color: "#c4b5fd", borderColor: "rgba(167,139,250,0.3)", background: "rgba(139,92,246,0.16)", boxShadow: "inset 0 1px 0 rgba(255,255,255,0.12)" }}>
                <span className="text-[15px] font-semibold">@</span>
              </span>
              <div className="min-w-0">
                <p className="text-[12px] font-semibold tracking-tight" style={{ color: C.text }}>Use a connected tool</p>
                <p className="mt-0.5 text-[10px]" style={{ color: C.muted }}>Choose a connector to add it to this chat</p>
              </div>
              <span className="ml-auto rounded-md border px-1.5 py-1 text-[9px] font-semibold uppercase tracking-wider" style={{ color: "#c4b5fd", borderColor: "rgba(167,139,250,0.24)", background: "rgba(139,92,246,0.1)" }}>Tools</span>
            </div>
          </div>
          <div className="hudby-scroll max-h-[min(48vh,360px)] overflow-y-auto px-1.5 pb-1.5">
            {visibleItems.map((c, localIndex) => {
              const i = page * 15 + localIndex;
              let domain = "";
              try { domain = c.provider_url ? new URL(c.provider_url).hostname : ""; } catch {}
              return (
                <button
                  key={c.id}
                  onMouseDown={(e) => { e.preventDefault(); onSelect(i); }}
                  onMouseEnter={() => onHover?.(i)}
                  className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2.5 text-left transition-all duration-150 hover:bg-white/[0.045]"
                  style={{
                    background: i === activeIndex ? "linear-gradient(100deg, rgba(139,92,246,0.28), rgba(109,40,217,0.13))" : "transparent",
                    boxShadow: i === activeIndex ? "inset 0 0 0 1px rgba(167,139,250,0.3), inset 0 1px 0 rgba(255,255,255,0.07)" : "none",
                  }}
                >
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg" style={{
                    background: i === activeIndex ? "linear-gradient(145deg, rgba(167,139,250,0.28), rgba(109,40,217,0.16))" : "rgba(255,255,255,0.045)",
                    boxShadow: i === activeIndex ? "inset 0 1px 0 rgba(255,255,255,0.18), 0 0 14px -7px rgba(167,139,250,0.8)" : "inset 0 1px 0 rgba(255,255,255,0.045)",
                    border: "1px solid rgba(167,139,250,0.12)",
                  }}>
                    <Favicon domain={domain} url={c.favicon_url} size={18} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[12.5px] font-semibold" style={{ color: i === activeIndex ? C.sparkle : C.text }}>
                      {c.provider_name}
                    </div>
                    {c.category && (
                      <div className="truncate text-[10.5px]" style={{ color: C.muted }}>
                        {c.category}
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
          {items.length > 15 && (
            <div className="flex items-center justify-between border-t px-3 py-2" style={{ borderColor: C.border }}>
              <span className="text-[9px]" style={{ color: C.muted }}>{page * 15 + 1}–{Math.min((page + 1) * 15, items.length)} of {items.length}</span>
              <div className="flex items-center gap-1">
                <button type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => onHover?.(Math.max(0, (page - 1) * 15))} disabled={page === 0} className="flex items-center gap-1 px-1.5 py-1 text-[9px] disabled:opacity-30" style={{ color: C.muted }}><ChevronLeft size={11} /> Prev</button>
                <span className="px-1 text-[9px]" style={{ color: C.muted }}>{page + 1}/{pageCount}</span>
                <button type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => onHover?.(Math.min(items.length - 1, (page + 1) * 15))} disabled={page >= pageCount - 1} className="flex items-center gap-1 px-1.5 py-1 text-[9px] disabled:opacity-30" style={{ color: C.muted }}>Next <ChevronRight size={11} /></button>
              </div>
            </div>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}