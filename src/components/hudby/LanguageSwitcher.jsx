import { useState, useRef, useEffect } from "react";
import { Check, ChevronDown, Loader2 } from "lucide-react";
import { getLanguage, setLanguage, subscribeLanguage, loadLanguage, LANGUAGES } from "@/lib/languageStore";
import { useTranslating } from "@/lib/i18n";
import LanguageLoadError from "@/components/hudby/LanguageLoadError";

// Compact language picker for the sidebar. Opens upward (it sits at the bottom).
export default function LanguageSwitcher({ collapsed = false }) {
  const [lang, setLang] = useState(getLanguage());
  const [open, setOpen] = useState(false);
  const translating = useTranslating();
  const ref = useRef(null);

  useEffect(() => {
    loadLanguage();
    return subscribeLanguage(setLang);
  }, []);

  useEffect(() => {
    if (!open) return;
    const close = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  const isAuto = !lang;
  const current = LANGUAGES.find((l) => l.label === lang) || LANGUAGES[0];
  const isActive = (l) => (l.code === "auto" && isAuto) || l.label === lang;

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        className={`hudby-muted hover:hudby-text hudby-surface-3 hudby-border flex items-center gap-2 rounded-lg border transition-colors ${
          collapsed ? "h-8 w-full justify-center" : "h-8 w-full justify-between px-2.5"
        }`}
        title={`Language: ${current.label}`}
      >
        <span className="flex items-center gap-2">
          {translating ? <Loader2 size={14} className="animate-spin" style={{ color: "rgb(var(--hudby-accent-rgb))" }} /> : <span className="text-[13px] leading-none">{current.flag}</span>}
          {!collapsed && <span className="hudby-text truncate text-[12px] font-medium">{current.label}</span>}
        </span>
        {!collapsed && (translating ? <Loader2 size={12} className="animate-spin hudby-muted shrink-0" /> : <ChevronDown size={12} className="hudby-muted shrink-0" />)}
      </button>
      <LanguageLoadError collapsed={collapsed} />

      {open && (
        <div className="hudby-overlay-surface hudby-border hudby-surface hudby-scroll absolute bottom-full left-0 z-50 mb-1.5 max-h-64 w-48 overflow-y-auto rounded-lg border p-1 shadow-xl">
          {LANGUAGES.map((l) => (
            <button
              key={l.code}
              onClick={() => { setLanguage(l.code === "auto" ? "" : l.label); setOpen(false); }}
              className={`flex w-full items-center justify-between rounded-md px-2 py-1.5 text-[12px] transition-colors hover:bg-[rgb(var(--hudby-accent-rgb)/0.08)] ${
                isActive(l) ? "hudby-text-bright" : "hudby-text"
              }`}
            >
              <span className="flex items-center gap-2">
                <span className="text-[14px] leading-none">{l.flag}</span>
                {l.label}
              </span>
              {isActive(l) && <Check size={12} style={{ color: "rgb(var(--hudby-accent-rgb))" }} />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}