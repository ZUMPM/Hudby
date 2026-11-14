import { Gauge, CalendarClock, Infinity as InfinityIcon } from "lucide-react";
import ApiKeyFormSection from "@/components/apikeys/ApiKeyFormSection";
import { ChatModelPicker } from "@/components/hudby/ChatComposer";
import ApiKeyLimitInput from "@/components/apikeys/ApiKeyLimitInput";
import BotPicker from "@/components/apikeys/BotPicker";
import LanguagePicker from "@/components/apikeys/LanguagePicker";
import { useT } from "@/lib/i18n";

export default function ApiKeyFormFields({ name, setName, model, setModel, modelOptions = [], modelsLoading = false, modelLoadError = "", modelLocked = false, bot, setBot, language, setLanguage, languageLocked = false, dailyLimit, setDailyLimit, totalCap, setTotalCap, onCreate }) {
  const t = useT();
  return (
    <div className="space-y-4">
      <ApiKeyFormSection label="Key name">
        <input autoFocus value={name} onChange={event => setName(event.target.value)} onKeyDown={event => event.key === "Enter" && onCreate()}
          aria-label="Key name" placeholder="e.g. Production, Testing, n8n"
          className="hudby-text api-soft-inset w-full rounded-xl border px-3.5 py-2.5 text-[13px] placeholder:text-[rgb(var(--hudby-muted-rgb)/0.5)] focus:outline-none" />
      </ApiKeyFormSection>
      <ApiKeyFormSection label="Model *">
        <ChatModelPicker value={model} options={modelOptions} onChange={(id) => setModel(id)} showLabel={false}
          required locked={modelLocked} disabled={!modelOptions.length && !modelLocked} portalDropdown placeholder={modelsLoading ? "Loading available models…" : "Select a model"} />
        {modelLocked ? <p className="hudby-muted mt-1.5 text-[11px]">This model is fixed by the selected bot.</p>
          : modelLoadError ? <p className="mt-1.5 text-[11px]" style={{ color: "rgb(var(--hudby-danger-rgb))" }}>{modelLoadError}</p>
          : <p className="hudby-muted mt-1.5 text-[11px]">Choose the model this API key will use.</p>}
      </ApiKeyFormSection>
      <div className="api-divider border-t pt-4">
        <ApiKeyFormSection label="Usage limits" optional>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <ApiKeyLimitInput icon={CalendarClock} label="Daily limit" unit="credits/day" value={dailyLimit} onChange={setDailyLimit} presets={[0, 1, 5, 10, 25, 50]} hint="Pauses at limit, resets daily" />
            <ApiKeyLimitInput icon={Gauge} label="Total cap" unit="credits total" value={totalCap} onChange={setTotalCap} presets={[0, 5, 10, 25, 50, 100]} hint="Revokes at cap, permanent" />
          </div>
          <p className="hudby-muted mt-2.5 text-[11px] leading-relaxed">Both are optional — leave at <span className="inline-flex items-center gap-0.5"><InfinityIcon size={10} />Unlimited</span> for no limits. 1 credit = $1.</p>
        </ApiKeyFormSection>
      </div>
      <ApiKeyFormSection label="Bot" optional>
        <BotPicker value={bot?.id || null} onChange={setBot} />
        <p className="hudby-muted mt-1.5 text-[11px] leading-relaxed">A bot can set a fixed model and/or language. Any settings configured on the bot are automatically enforced for this API key.</p>
      </ApiKeyFormSection>
      <ApiKeyFormSection label="Language" optional={!languageLocked}>
        <LanguagePicker value={language} onChange={setLanguage} locked={languageLocked} />
        <p className="hudby-muted mt-1.5 text-[11px] leading-relaxed">{languageLocked ? "The selected bot fixes the response language." : t("apiKeys.languageHint")}</p>
      </ApiKeyFormSection>
    </div>
  );
}