import { useState } from "react";
import { motion } from "framer-motion";
import { Plus, Loader2, X, Gauge, CalendarClock, Infinity as InfinityIcon, Sparkles } from "lucide-react";
import { base44 } from "@/api/base44Client";
import BotPicker from "@/components/apikeys/BotPicker";
import LanguagePicker from "@/components/apikeys/LanguagePicker";
import { useT } from "@/lib/i18n";

const KEY_PREFIX = "hudby_live_";
const MODELS = [
  { id: "deepseek-flash", name: "Flash", desc: "Fast & affordable" },
  { id: "deepseek-v4-pro", name: "Pro", desc: "Smarter reasoning" },
];
const QUICK_DAILY = [0, 1, 5, 10, 25, 50];
const QUICK_TOTAL = [0, 5, 10, 25, 50, 100];

function generateApiKey() {
  const chars = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  const bytes = new Uint8Array(48);
  crypto.getRandomValues(bytes);
  let key = KEY_PREFIX;
  for (let i = 0; i < 48; i++) key += chars[bytes[i] % chars.length];
  return key;
}

async function sha256Hash(key) {
  const data = new TextEncoder().encode(key);
  const hashBuf = await crypto.subtle.digest("SHA-256", data);
  const hex = Array.from(new Uint8Array(hashBuf)).map((b) => b.toString(16).padStart(2, "0")).join("");
  return `sha256_${hex}`;
}

// High-quality create key dialog with daily limit + total cap configuration.
export default function CreateKeyDialog({ onClose, onCreated }) {
  const t = useT();
  const [name, setName] = useState("");
  const [model, setModel] = useState("deepseek-flash");
  const [bot, setBot] = useState(null);
  const [language, setLanguage] = useState("");
  const [dailyLimit, setDailyLimit] = useState(0);
  const [totalCap, setTotalCap] = useState(0);
  const [creating, setCreating] = useState(false);

  const create = async () => {
    if (!name.trim()) return;
    setCreating(true);
    try {
      const fullKey = generateApiKey();
      const hash = await sha256Hash(fullKey);
      await base44.entities.ApiKey.create({
        name: name.trim(),
        key_prefix: fullKey.slice(0, 18) + "...",
        key_hash: hash,
        model,
        bot_id: bot?.id || "",
        bot_name: bot?.name || "",
        language: language || "",
        scopes: ["api"],
        status: "active",
        daily_credit_limit: dailyLimit || 0,
        daily_usage_cents: 0,
        total_credit_limit: totalCap || 0,
        total_usage_cents: 0,
      });
      onCreated(fullKey);
    } catch { /* could not persist */ }
    finally { setCreating(false); }
  };

  const reset = () => { setName(""); setBot(null); setModel("deepseek-flash"); setLanguage(""); setDailyLimit(0); setTotalCap(0); };

  return (
    <motion.div
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <motion.div
        initial={{ scale: 0.96, opacity: 0, y: 10 }} animate={{ scale: 1, opacity: 1, y: 0 }} exit={{ scale: 0.96, opacity: 0, y: 10 }}
        transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
        className="hudby-surface hudby-border w-full max-w-lg overflow-hidden rounded-2xl border shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="hudby-border relative flex items-center gap-3 border-b px-5 py-4" style={{ borderColor: "rgba(var(--hudby-border-rgb),0.6)" }}>
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl" style={{ background: "linear-gradient(135deg, rgba(var(--hudby-accent-rgb),0.2), rgba(var(--hudby-accent-deep-rgb),0.1))" }}>
            <Sparkles size={18} style={{ color: "rgb(var(--hudby-accent-rgb))" }} />
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="hudby-text-bright text-[16px] font-semibold leading-tight">Create new API key</h3>
            <p className="hudby-muted mt-0.5 text-[12px]">Configure your key, set optional limits, and start building</p>
          </div>
          <button onClick={onClose} className="hudby-muted hover:hudby-text flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors hover:bg-[rgba(var(--hudby-accent-rgb),0.08)]">
            <X size={16} />
          </button>
        </div>

        {/* Body */}
        <div className="hudby-scroll max-h-[70vh] overflow-y-auto px-5 py-5">
          {/* Section: Name */}
          <Section num={1} label="Key name">
            <input
              autoFocus value={name} onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && create()}
              placeholder="e.g. Production, Testing, n8n"
              className="hudby-text hudby-border hudby-surface-2 w-full rounded-lg border px-3 py-2.5 text-[14px] placeholder:text-[rgba(var(--hudby-muted-rgb),0.5)] focus:outline-none focus:border-[rgba(var(--hudby-accent-rgb),0.4)]"
            />
          </Section>

          {/* Section: Model */}
          <Section num={2} label="Model">
            <div className="grid grid-cols-2 gap-2">
              {MODELS.map((m) => (
                <button
                  key={m.id}
                  onClick={() => setModel(m.id)}
                  className={`rounded-lg border px-3 py-2.5 text-left transition-all ${model === m.id ? "text-white" : "hudby-muted hudby-border hover:hudby-text"}`}
                  style={model === m.id ? { background: "linear-gradient(135deg, rgb(var(--hudby-accent-rgb)), rgb(var(--hudby-accent-deep-rgb)))", borderColor: "transparent" } : undefined}
                >
                  <div className="text-[13.5px] font-semibold">{m.name}</div>
                  <div className={`text-[11px] ${model === m.id ? "text-white/80" : "hudby-muted"}`}>{m.desc}</div>
                </button>
              ))}
            </div>
          </Section>

          {/* Section: Usage limits */}
          <Section num={3} label="Usage limits" optional>
            <div className="grid grid-cols-2 gap-3">
              {/* Daily limit */}
              <LimitInput
                icon={CalendarClock}
                label="Daily limit"
                unit="credits/day"
                value={dailyLimit}
                onChange={setDailyLimit}
                presets={QUICK_DAILY}
                hint="Pauses at limit, resets daily"
              />
              {/* Total cap */}
              <LimitInput
                icon={Gauge}
                label="Total cap"
                unit="credits total"
                value={totalCap}
                onChange={setTotalCap}
                presets={QUICK_TOTAL}
                hint="Revokes at cap, permanent"
              />
            </div>
            <p className="hudby-muted mt-2.5 text-[11px] leading-relaxed">
              Both are optional — leave at <span className="inline-flex items-center gap-0.5"><InfinityIcon size={10} /> Unlimited</span> for no limits. 1 credit = $1.
            </p>
          </Section>

          {/* Section: Bot */}
          <Section num={4} label="Bot" optional>
            <BotPicker value={bot?.id || null} onChange={setBot} />
            <p className="hudby-muted mt-1.5 text-[11px]">{t("apiKeys.botHint")}</p>
          </Section>

          {/* Section: Language */}
          <Section num={5} label="Language" optional>
            <LanguagePicker value={language} onChange={setLanguage} />
            <p className="hudby-muted mt-1.5 text-[11px]">{t("apiKeys.languageHint")}</p>
          </Section>
        </div>

        {/* Footer */}
        <div className="hudby-border flex items-center justify-between gap-2 border-t px-5 py-4" style={{ borderColor: "rgba(var(--hudby-border-rgb),0.6)" }}>
          <button onClick={() => { reset(); onClose(); }} className="hudby-muted hover:hudby-text rounded-lg px-3.5 py-2 text-[13px] font-medium transition-colors">{t("apiKeys.cancel")}</button>
          <button onClick={create} disabled={!name.trim() || creating} className="hudby-glass-btn group px-5 py-2 text-[13px]">
            {creating ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />} Create key
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}

function Section({ num, label, optional, children }) {
  return (
    <div className="mb-5 last:mb-0">
      <div className="mb-2 flex items-center gap-2">
        <span className="flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-semibold" style={{ background: "rgba(var(--hudby-accent-rgb),0.1)", color: "rgb(var(--hudby-accent-rgb))" }}>{num}</span>
        <span className="hudby-text-bright text-[13px] font-semibold">{label}</span>
        {optional && <span className="hudby-muted text-[11px]">— optional</span>}
      </div>
      {children}
    </div>
  );
}

function LimitInput({ icon: Icon, label, unit, value, onChange, presets, hint }) {
  const isUnlimited = value === 0;
  return (
    <div>
      <div className="hudby-muted mb-1.5 flex items-center gap-1.5 text-[11px] font-medium">
        <Icon size={11} /> {label}
      </div>
      <div className="hudby-surface-2 hudby-border flex items-center rounded-lg border px-2.5" style={{ opacity: isUnlimited ? 0.6 : 1 }}>
        <span className="hudby-muted text-[14px] font-medium">$</span>
        <input
          type="number" min="0" step="1"
          value={value}
          onChange={(e) => onChange(Math.max(0, parseFloat(e.target.value) || 0))}
          className="hudby-text hudby-surface-2 w-full bg-transparent px-1.5 py-2 text-[14px] font-medium focus:outline-none"
          placeholder="0"
        />
        <span className="hudby-muted shrink-0 text-[10.5px]">{unit}</span>
      </div>
      <div className="mt-1.5 flex flex-wrap gap-1">
        {presets.map((p) => (
          <button
            key={p}
            onClick={() => onChange(p)}
            className={`rounded-md px-2 py-0.5 text-[10.5px] ${value === p ? "hudby-glass-btn" : "hudby-glass-btn-ghost"}`}
          >
            {p === 0 ? <span className="flex items-center gap-0.5"><InfinityIcon size={9} /> Unlimited</span> : `$${p}`}
          </button>
        ))}
      </div>
      <p className="hudby-muted mt-1 text-[10px]">{hint}</p>
    </div>
  );
}