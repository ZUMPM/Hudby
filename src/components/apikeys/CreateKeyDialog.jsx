import { useState, useEffect } from "react";
import { Plus, Loader2, Sparkles } from "lucide-react";
import { base44 } from "@/api/base44Client";
import ApiKeyDialog from "@/components/apikeys/ApiKeyDialog";
import ApiKeyFormFields from "@/components/apikeys/ApiKeyFormFields";
import GlassButton from "@/components/connectors/GlassButton";
import { useT } from "@/lib/i18n";

const KEY_PREFIX = "hudby_live_";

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
  const [model, setModel] = useState("");
  const [modelOptions, setModelOptions] = useState([]);
  const [modelsLoading, setModelsLoading] = useState(true);
  const [modelLoadError, setModelLoadError] = useState("");
  const [bot, setBot] = useState(null);
  const [language, setLanguage] = useState("");
  const [dailyLimit, setDailyLimit] = useState(0);
  const [totalCap, setTotalCap] = useState(0);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    let active = true;
    base44.functions.invoke("adminAction", { action: "get_ai_provider_config" })
      .then((res) => {
        if (!active) return;
        const models = Array.isArray(res.data?.models) ? res.data.models.filter((item) => item?.id) : [];
        setModelOptions(models);
        setModelLoadError(models.length ? "" : (res.data?.error || "The model catalogue is currently unavailable."));
      })
      .catch(() => { if (active) setModelLoadError("Could not load available models. Please try again."); })
      .finally(() => { if (active) setModelsLoading(false); });
    return () => { active = false; };
  }, []);

  const botLanguage = bot?.language && bot.language !== "Auto" ? bot.language : "";
  const effectiveModel = bot?.model_id || model;
  const effectiveLanguage = botLanguage || language;
  const pickerOptions = bot?.model_id && !modelOptions.some((item) => item.id === bot.model_id)
    ? [...modelOptions, { id: bot.model_id, name: bot.model_name || bot.model_id, provider: bot.model_id.split("/")[0] || "Hudby" }]
    : modelOptions;

  const create = async () => {
    if (!name.trim() || !effectiveModel) return;
    setCreating(true);
    try {
      const fullKey = generateApiKey();
      const hash = await sha256Hash(fullKey);
      await base44.entities.ApiKey.create({
        name: name.trim(),
        key_prefix: fullKey.slice(0, 18) + "...",
        key_hash: hash,
        model: effectiveModel,
        bot_id: bot?.id || "",
        bot_name: bot?.name || "",
        language: effectiveLanguage || "",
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

  const reset = () => { setName(""); setBot(null); setModel(""); setLanguage(""); setDailyLimit(0); setTotalCap(0); };

  return (
    <ApiKeyDialog wide icon={Sparkles} title="Create new API key" subtitle="Configure your key, set optional limits, and start building" onClose={onClose}
      footer={
        <>
          <GlassButton variant="ghost" onClick={() => { reset(); onClose(); }} className="px-3.5 py-2 text-[13px]">{t("apiKeys.cancel")}</GlassButton>
          <GlassButton onClick={create} disabled={!name.trim() || !effectiveModel || creating} className="px-5 py-2 text-[13px]">
            {creating ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}Create key
          </GlassButton>
        </>
      }>
      <ApiKeyFormFields name={name} setName={setName} model={effectiveModel} setModel={setModel} modelOptions={pickerOptions}
        modelsLoading={modelsLoading} modelLoadError={modelLoadError} modelLocked={!!bot?.model_id}
        bot={bot} setBot={setBot} language={effectiveLanguage} setLanguage={setLanguage}
        languageLocked={!!botLanguage} dailyLimit={dailyLimit} setDailyLimit={setDailyLimit}
        totalCap={totalCap} setTotalCap={setTotalCap} onCreate={create} />
    </ApiKeyDialog>
  );
}