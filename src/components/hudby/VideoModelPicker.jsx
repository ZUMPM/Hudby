import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, Search, Video } from "lucide-react";
import { useTheme } from "./ThemeProvider";

const PROVIDERS = {
  google: { name: "Google", domain: "google.com" },
  alibaba: { name: "Alibaba", domain: "alibaba.com" },
  bytedance: { name: "ByteDance", domain: "bytedance.com" },
  kwaivgi: { name: "Kuaishou", domain: "kuaishou.com" },
  "x-ai": { name: "xAI", domain: "x.ai" },
  heygen: { name: "HeyGen", domain: "heygen.com" },
  runway: { name: "Runway", domain: "runwayml.com" },
  minimax: { name: "MiniMax", domain: "minimax.io" },
  "black-forest-labs": { name: "Black Forest Labs", domain: "blackforestlabs.ai" },
};

function providerFor(model) {
  const key = String(model?.provider || model?.id?.split("/")[0] || "").toLowerCase();
  return PROVIDERS[key] || { name: key.replace(/[-_]/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()), domain: key + ".com" };
}

export default function VideoModelPicker({ value, options = [], onChange, disabled = false }) {
  const { theme } = useTheme();
  const isDark = theme !== "light";
  const rootRef = useRef(null);
  const triggerRef = useRef(null);
  const panelRef = useRef(null);
  const searchRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [position, setPosition] = useState(null);
  const selected = options.find((item) => item.id === value) || null;

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return options;
    return options.filter((item) => {
      const provider = providerFor(item).name.toLowerCase();
      return [item.name, item.id, provider, item.selectorSubtitle].some((value) => String(value || "").toLowerCase().includes(term));
    });
  }, [options, search]);

  const groups = useMemo(() => {
    const grouped = new Map();
    filtered.forEach((item) => {
      const provider = providerFor(item);
      if (!grouped.has(provider.name)) grouped.set(provider.name, []);
      grouped.get(provider.name).push(item);
    });
    return [...grouped.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [filtered]);

  useEffect(() => {
    if (!open) return undefined;
    const updatePosition = () => {
      const rect = triggerRef.current?.getBoundingClientRect();
      if (!rect) return;
      const width = Math.min(Math.max(rect.width, 320), window.innerWidth - 24);
      const left = Math.min(Math.max(12, rect.left), window.innerWidth - width - 12);
      const maxHeight = Math.min(420, window.innerHeight - 32);
      const below = window.innerHeight - rect.bottom - 12;
      const above = rect.top - 12;
      const placeAbove = below < Math.min(300, maxHeight) && above > below;
      setPosition({
        left,
        width,
        maxHeight: Math.max(190, placeAbove ? above : below),
        ...(placeAbove ? { bottom: window.innerHeight - rect.top + 8 } : { top: rect.bottom + 8 }),
      });
    };
    updatePosition();
    const onPointerDown = (event) => {
      if (!rootRef.current?.contains(event.target) && !panelRef.current?.contains(event.target)) setOpen(false);
    };
    const onKeyDown = (event) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    searchRef.current?.focus();
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const choose = (item) => {
    onChange?.(item.id);
    setOpen(false);
    setSearch("");
  };

  return (
    <div className="video-model-picker" ref={rootRef}>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        className="video-model-picker__trigger"
      >
        <span className="video-model-picker__identity">
          {selected ? (
            <img className="video-model-picker__logo" src={`https://www.google.com/s2/favicons?domain=${providerFor(selected).domain}&sz=64`} alt="" />
          ) : <span className="video-model-picker__fallback"><Video size={15}/></span>}
          <span className="video-model-picker__copy">
            <span className="video-model-picker__name">{selected?.name || (options.length ? "Choose a video model" : "Loading video models…")}</span>
            <span className="video-model-picker__provider">{selected ? providerFor(selected).name + " · OpenRouter Video" : "Production video catalogue"}</span>
          </span>
        </span>
        <ChevronDown size={16} className={open ? "video-model-picker__chevron is-open" : "video-model-picker__chevron"}/>
      </button>
      {open && position && createPortal(
        <div
          ref={panelRef}
          role="listbox"
          aria-label="Available video models"
          className="hudby-popover-panel video-model-picker__panel"
          style={{ position: "fixed", left: position.left, width: position.width, maxHeight: position.maxHeight, ...(position.top !== undefined ? { top: position.top } : { bottom: position.bottom }), zIndex: 100000 }}
        >
          <div className="video-model-picker__panel-heading">
            <div>
              <div className="video-model-picker__panel-title">Video models</div>
              <div className="video-model-picker__panel-subtitle">{options.length} available · priced configurations only</div>
            </div>
            <span className="video-model-picker__count">{filtered.length}</span>
          </div>
          <div className="hudby-popup-search video-model-picker__search">
            <Search size={14}/>
            <input ref={searchRef} value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search models or providers…" aria-label="Search video models"/>
          </div>
          <div className="video-model-picker__list">
            {groups.map(([providerName, items]) => (
              <div key={providerName} className="video-model-picker__group">
                <div className="video-model-picker__group-label">{providerName}</div>
                {items.map((item) => {
                  const provider = providerFor(item);
                  const active = item.id === value;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="option"
                      aria-selected={active}
                      onClick={() => choose(item)}
                      className={active ? "video-model-picker__option is-selected" : "video-model-picker__option"}
                    >
                      <img className="video-model-picker__logo" src={`https://www.google.com/s2/favicons?domain=${provider.domain}&sz=64`} alt="" onError={(event) => { event.currentTarget.style.visibility = "hidden"; }}/>
                      <span className="video-model-picker__copy">
                        <span className="video-model-picker__name">{item.name || item.id}</span>
                        <span className="video-model-picker__provider">{item.selectorSubtitle || item.id}</span>
                      </span>
                      {active && <Check size={16} className="video-model-picker__check"/>}
                    </button>
                  );
                })}
              </div>
            ))}
            {!filtered.length && <div className="video-model-picker__empty">No video models match that search.</div>}
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
