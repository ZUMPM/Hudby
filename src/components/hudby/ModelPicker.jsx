import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { AudioLines, Check, ChevronDown, Image as ImageIcon, Search, Video } from "lucide-react";
import { createPortal } from "react-dom";
import "./ModelPicker.css";

const PROVIDERS = {
  openai: { name: "OpenAI", domain: "openai.com" },
  google: { name: "Google", domain: "google.com" },
  "black-forest-labs": { name: "Black Forest Labs", domain: "blackforestlabs.ai" },
  "bytedance-seed": { name: "ByteDance", domain: "bytedance.com" },
  bytedance: { name: "ByteDance", domain: "bytedance.com" },
  stabilityai: { name: "Stability AI", domain: "stability.ai" },
  ideogram: { name: "Ideogram", domain: "ideogram.ai" },
  "x-ai": { name: "xAI", domain: "x.ai" },
  recraft: { name: "Recraft", domain: "recraft.ai" },
  runway: { name: "Runway", domain: "runwayml.com" },
  minimax: { name: "MiniMax", domain: "minimax.io" },
  qwen: { name: "Qwen", domain: "qwen.ai" },
  alibaba: { name: "Alibaba", domain: "alibaba.com" },
  kwaivgi: { name: "Kuaishou", domain: "kuaishou.com" },
  deepseek: { name: "DeepSeek", domain: "deepseek.com" },
  meta: { name: "Meta", domain: "meta.com" },
  microsoft: { name: "Microsoft", domain: "microsoft.com" },
  heygen: { name: "HeyGen", domain: "heygen.com" },
};

function providerFor(model) {
  const key = String(model?.provider || model?.id?.split("/")[0] || "").toLowerCase();
  return PROVIDERS[key] || {
    name: key.replace(/[-_]/g, " ").replace(/\b\w/g, (character) => character.toUpperCase()) || "Other",
    domain: key ? key.replace(/[^a-z0-9-]/g, "") + ".com" : "openrouter.ai",
  };
}

function ModelMark({ model, kind }) {
  const Icon = kind === "video" ? Video : kind === "audio" ? AudioLines : ImageIcon;
  const provider = providerFor(model);
  const src = "https://www.google.com/s2/favicons?domain=" + provider.domain + "&sz=64";

  return (
    <span className="hudby-model-picker__mark" aria-hidden="true">
      <Icon size={15} strokeWidth={1.7} />
      {model && <img src={src} alt="" loading="lazy" onError={(event) => { event.currentTarget.style.display = "none"; }} />}
    </span>
  );
}

export default function ModelPicker({
  kind = "image",
  models = [],
  value,
  onChange,
  disabled = false,
  loading = false,
  error = "",
  onRetry,
}) {
  const rootRef = useRef(null);
  const triggerRef = useRef(null);
  const panelRef = useRef(null);
  const searchRef = useRef(null);
  const searchFocusedRef = useRef(false);
  const listRef = useRef(null);
  const generatedId = useId();
  const listId = generatedId + "-models";
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [position, setPosition] = useState(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [expandedProviders, setExpandedProviders] = useState(() => new Set());
  const selected = models.find((item) => item.id === value) || null;
  const isVideo = kind === "video";
  const isAudio = kind === "audio";
  const noun = isVideo ? "video" : isAudio ? "audio" : "image";

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return models.filter((item) => {
      const provider = providerFor(item).name;
      return !term || [
        item.name,
        item.id,
        item.description,
        item.selectorSubtitle,
        provider,
      ].some((field) => String(field || "").toLowerCase().includes(term));
    });
  }, [models, search]);

  const groupedModels = filtered;
  const providerGroups = useMemo(() => {
    const groups = new Map();
    filtered.forEach((item) => {
      const provider = providerFor(item);
      const key = provider.name;
      if (!groups.has(key)) groups.set(key, { key, info: provider, items: [] });
      groups.get(key).items.push(item);
    });
    return [...groups.values()].sort((a, b) => a.info.name.localeCompare(b.info.name));
  }, [filtered]);

  const closePicker = useCallback((restoreFocus = false) => {
    setOpen(false);
    setPosition(null);
    setSearch("");
    if (restoreFocus) requestAnimationFrame(() => triggerRef.current?.focus({ preventScroll: true }));
  }, []);

  useEffect(() => {
    if (disabled) closePicker(false);
  }, [disabled, closePicker]);

  useEffect(() => {
    if (!open) return undefined;

    const updatePosition = () => {
      const rect = triggerRef.current?.getBoundingClientRect();
      if (!rect) return;

      const viewportWidth = window.visualViewport?.width || window.innerWidth;
      const viewportHeight = window.visualViewport?.height || window.innerHeight;
      const width = Math.min(Math.max(rect.width, 320), Math.max(200, viewportWidth - 24));
      const left = Math.max(12, Math.min(rect.left, viewportWidth - width - 12));
      const below = Math.max(0, viewportHeight - rect.bottom - 12);
      const above = Math.max(0, rect.top - 12);
      const placeAbove = below < 300 && above > below;
      const availableHeight = placeAbove ? above : below;

      setPosition({
        left,
        width,
        maxHeight: Math.max(80, Math.min(460, availableHeight)),
        ...(placeAbove
          ? { bottom: viewportHeight - rect.top + 8 }
          : { top: rect.bottom + 8 }),
      });
    };

    updatePosition();

    const onPointerDown = (event) => {
      if (!rootRef.current?.contains(event.target) && !panelRef.current?.contains(event.target)) {
        closePicker(false);
      }
    };
    const onKeyDown = (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closePicker(true);
      }
    };
    const viewport = window.visualViewport;

    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    viewport?.addEventListener("resize", updatePosition);
    viewport?.addEventListener("scroll", updatePosition);
    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("keydown", onKeyDown);

    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
      viewport?.removeEventListener("resize", updatePosition);
      viewport?.removeEventListener("scroll", updatePosition);
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, closePicker]);

  useEffect(() => {
    if (!open) return;
    const selectedIndex = groupedModels.findIndex((item) => item.id === value);
    setActiveIndex(selectedIndex >= 0 ? selectedIndex : 0);
    const selectedModel = groupedModels[selectedIndex];
    if (selectedModel) {
      const selectedProvider = providerFor(selectedModel).name;
      setExpandedProviders((current) => current.has(selectedProvider)
        ? current
        : new Set([...current, selectedProvider]));
    }
  }, [open, groupedModels, value]);

  useEffect(() => {
    if (!open || activeIndex < 0) return;
    const activeModel = groupedModels[activeIndex];
    if (!activeModel) return;
    const activeProvider = providerFor(activeModel).name;
    setExpandedProviders((current) => current.has(activeProvider)
      ? current
      : new Set([...current, activeProvider]));
  }, [open, activeIndex, groupedModels]);

  useEffect(() => {
    if (!open || activeIndex < 0) return;
    const activeOption = listRef.current?.querySelector('[data-option-index="' + activeIndex + '"]');
    activeOption?.scrollIntoView?.({ block: "nearest" });
  }, [open, activeIndex, expandedProviders]);

  useEffect(() => {
    if (open && position && !searchFocusedRef.current) {
      searchFocusedRef.current = true;
      searchRef.current?.focus();
    }
    if (!open) searchFocusedRef.current = false;
  }, [open, position]);

  const choose = (item) => {
    onChange?.(item.id);
    closePicker(true);
  };

  const renderOption = (item, index) => {
    const active = index === activeIndex;
    const selectedOption = item.id === value;
    return (
      <div
        key={item.id}
        id={listId + "-option-" + index}
        role="option"
        aria-selected={selectedOption}
        data-option-index={index}
        data-active={active ? "true" : "false"}
        className={[
          "hudby-model-picker__option",
          selectedOption ? "is-selected" : "",
          active ? "is-active" : "",
        ].filter(Boolean).join(" ")}
        onMouseEnter={() => setActiveIndex(index)}
        onClick={() => choose(item)}
      >
        <ModelMark model={item} kind={kind} />
        <span className="hudby-model-picker__copy">
          <span className="hudby-model-picker__name">{item.name || item.id}</span>
          <span className="hudby-model-picker__subtitle">
            {isVideo ? (item.selectorSubtitle || item.id) : item.id}
          </span>
        </span>
        {selectedOption && <Check size={16} className="hudby-model-picker__check" aria-hidden="true" />}
      </div>
    );
  };

  const handleSearchKeyDown = (event) => {
    if (event.key === "ArrowDown" && groupedModels.length) {
      event.preventDefault();
      setActiveIndex((current) => Math.min(groupedModels.length - 1, Math.max(0, current + 1)));
    } else if (event.key === "ArrowUp" && groupedModels.length) {
      event.preventDefault();
      setActiveIndex((current) => Math.max(0, current - 1));
    } else if (event.key === "Home" && groupedModels.length) {
      event.preventDefault();
      setActiveIndex(0);
    } else if (event.key === "End" && groupedModels.length) {
      event.preventDefault();
      setActiveIndex(groupedModels.length - 1);
    } else if (event.key === "Enter" && groupedModels.length) {
      event.preventDefault();
      choose(groupedModels[activeIndex] || groupedModels[0]);
    } else if (event.key === "Tab") {
      closePicker(false);
    }
  };

  const triggerTitle = selected?.name || (error
    ? (isVideo ? "Video models unavailable" : isAudio ? "Audio models unavailable" : "Image models unavailable")
    : loading ? "Loading " + noun + " models…" : "Choose a " + noun + " model");
  const triggerSubtitle = selected
    ? (isVideo ? providerFor(selected).name + " · OpenRouter Video" : isAudio ? providerFor(selected).name + " · OpenRouter Audio" : selected.id)
    : (error || (isVideo ? "Production video catalogue" : isAudio ? "Live OpenRouter speech catalogue" : "Live OpenRouter image catalogue"));

  return (
    <div className="hudby-model-picker" ref={rootRef}>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        className="hudby-model-picker__trigger"
        onClick={() => open ? closePicker(false) : setOpen(true)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={noun + " model selector. " + (selected?.name || "No model selected")}
      >
        <span className="hudby-model-picker__identity">
          <ModelMark model={selected} kind={kind} />
          <span className="hudby-model-picker__copy">
            <span className="hudby-model-picker__name">{triggerTitle}</span>
            <span className="hudby-model-picker__subtitle">{triggerSubtitle}</span>
          </span>
        </span>
        <ChevronDown size={16} className={open ? "hudby-model-picker__chevron is-open" : "hudby-model-picker__chevron"} />
      </button>

      {open && position && createPortal(
        <div
          ref={panelRef}
          className="hudby-model-picker__panel"
          style={{
            position: "fixed",
            left: position.left,
            width: position.width,
            maxHeight: position.maxHeight,
            ...(position.top !== undefined ? { top: position.top } : { bottom: position.bottom }),
            zIndex: 100000,
          }}
        >
          <div className="hudby-model-picker__search">
            <Search size={15} aria-hidden="true" />
            <input
              ref={searchRef}
              type="search"
              role="combobox"
              aria-label={"Search " + noun + " models"}
              aria-autocomplete="list"
              aria-expanded="true"
              aria-controls={listId}
              aria-activedescendant={groupedModels.length ? listId + "-option-" + activeIndex : undefined}
              value={search}
              onChange={(event) => { setSearch(event.target.value); setActiveIndex(0); }}
              onKeyDown={handleSearchKeyDown}
              placeholder="Search models or providers…"
              autoComplete="off"
              spellCheck="false"
            />
          </div>

          <div
            ref={listRef}
            id={listId}
            role="listbox"
            aria-label={"Available " + noun + " models"}
            className="hudby-model-picker__list"
          >
            {search.trim() ? (
              groupedModels.map(renderOption)
            ) : (
              providerGroups.map((group) => {
                const expanded = expandedProviders.has(group.key);
                const visibleItems = expanded ? group.items : group.items.slice(0, 3);
                return (
                  <section key={group.key} className="hudby-model-picker__group">
                    <div className="hudby-model-picker__group-heading">
                      <ModelMark model={group.items[0]} kind={kind} />
                      <span className="hudby-model-picker__group-name">{group.info.name}</span>
                      <span className="hudby-model-picker__group-count">{group.items.length}</span>
                      {group.items.length > 3 && (
                        <button
                          type="button"
                          className="hudby-model-picker__group-toggle"
                          onClick={() => setExpandedProviders((current) => {
                            const next = new Set(current);
                            if (next.has(group.key)) next.delete(group.key);
                            else next.add(group.key);
                            return next;
                          })}
                        >
                          {expanded ? "Show less" : "View all"}
                        </button>
                      )}
                    </div>
                    {visibleItems.map((item) => renderOption(item, groupedModels.findIndex((model) => model.id === item.id)))}
                  </section>
                );
              })
            )}
          </div>

          {!filtered.length && (
            <div className="hudby-model-picker__empty" role="status">
              <span className="hudby-model-picker__empty-title">
                {error ? "Model catalogue unavailable" : loading ? "Loading models…" : "No matching models"}
              </span>
              <span>{error || (loading ? "Please wait while the catalogue loads." : "Try another model name or provider.")}</span>
              {error && onRetry && (
                <button type="button" className="hudby-model-picker__retry" onClick={onRetry}>Retry model loading</button>
              )}
            </div>
          )}

        </div>,
        document.body
      )}
    </div>
  );
}
