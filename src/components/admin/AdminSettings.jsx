import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { Save, Loader2, DollarSign, Wrench, AlertTriangle, Brain } from "lucide-react";
import { base44 } from "@/api/base44Client";

export default function AdminSettings() {
  const [multiplier, setMultiplier] = useState(10);
  const [originalMultiplier, setOriginalMultiplier] = useState(10);
  const [maintenanceMode, setMaintenanceMode] = useState(false);
  const [originalMaintenance, setOriginalMaintenance] = useState(false);
  const [maintenanceMessage, setMaintenanceMessage] = useState("");
  const [originalMessage, setOriginalMessage] = useState("");
  const [aiProvider, setAiProvider] = useState("deepseek");
  const [originalAIProvider, setOriginalAIProvider] = useState("deepseek");
  const [savingAIProvider, setSavingAIProvider] = useState(false);
  const [loading, setLoading] = useState(true);
  const [savingMultiplier, setSavingMultiplier] = useState(false);
  const [savingMaintenance, setSavingMaintenance] = useState(false);
  const [flash, setFlash] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => { loadSettings(); }, []);

  const loadSettings = async () => {
    try {
      const res = await base44.functions.invoke("adminAction", { action: "get_settings" });
      const m = res.data?.payment_multiplier || 10;
      setMultiplier(m);
      setOriginalMultiplier(m);
      setMaintenanceMode(!!res.data?.maintenance_mode);
      setOriginalMaintenance(!!res.data?.maintenance_mode);
      setMaintenanceMessage(res.data?.maintenance_message || "");
      setOriginalMessage(res.data?.maintenance_message || "");
      const provider = res.data?.ai_provider === "openrouter" ? "openrouter" : "deepseek";
      setAiProvider(provider);
      setOriginalAIProvider(provider);
    } catch (e) {
      setError(e?.response?.data?.error || e?.message);
    } finally { setLoading(false); }
  };

  const saveMultiplier = async () => {
    if (multiplier === originalMultiplier) return;
    if (multiplier <= 0) { setError("Multiplier must be greater than 0"); return; }
    setSavingMultiplier(true);
    setError(null);
    try {
      await base44.functions.invoke("adminAction", { action: "update_settings", payment_multiplier: multiplier });
      setOriginalMultiplier(multiplier);
      setFlash("Multiplier saved");
      setTimeout(() => setFlash(null), 3000);
    } catch (e) {
      setError(e?.response?.data?.error || e?.message || "Failed to save");
    } finally { setSavingMultiplier(false); }
  };

  const saveAIProvider = async () => {
    if (aiProvider === originalAIProvider) return;
    setSavingAIProvider(true);
    setError(null);
    try {
      await base44.functions.invoke("adminAction", {
        action: "update_settings",
        ai_provider: aiProvider,
        openrouter_default_model: "openrouter/auto",
      });
      setOriginalAIProvider(aiProvider);
      setFlash(aiProvider === "openrouter" ? "OpenRouter enabled" : "DeepSeek enabled");
      setTimeout(() => setFlash(null), 3000);
    } catch (e) {
      setError(e?.response?.data?.error || e?.message || "Failed to save AI provider");
    } finally { setSavingAIProvider(false); }
  };

  const saveMaintenance = async () => {
    if (maintenanceMode === originalMaintenance && maintenanceMessage === originalMessage) return;
    setSavingMaintenance(true);
    setError(null);
    try {
      await base44.functions.invoke("adminAction", {
        action: "update_settings",
        maintenance_mode: maintenanceMode,
        maintenance_message: maintenanceMessage,
      });
      setOriginalMaintenance(maintenanceMode);
      setOriginalMessage(maintenanceMessage);
      setFlash(maintenanceMode ? "Maintenance mode ON" : "Maintenance mode OFF");
      setTimeout(() => setFlash(null), 3000);
    } catch (e) {
      setError(e?.response?.data?.error || e?.message || "Failed to save");
    } finally { setSavingMaintenance(false); }
  };

  const multiplierChanged = multiplier !== originalMultiplier;
  const maintenanceChanged = maintenanceMode !== originalMaintenance || maintenanceMessage !== originalMessage;

  return (
    <div>
      <div className="mb-6">
        <h1 className="hudby-text-bright text-[22px] font-semibold tracking-tight">Platform Settings</h1>
        <p className="hudby-muted mt-1 text-[13px]">Control billing, maintenance, and platform-wide configuration.</p>
      </div>

      {loading ? (
        <div className="h-40 animate-pulse rounded-xl bg-[rgba(var(--hudby-accent-rgb),0.04)]" />
      ) : (
        <div className="space-y-4">
          {/* AI provider */}
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
            className="hudby-surface hudby-border rounded-xl border p-5">
            <div className="mb-4 flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg" style={{ background: "rgba(var(--hudby-accent-rgb),0.1)" }}>
                <Brain size={15} style={{ color: "rgb(var(--hudby-accent-rgb))" }} />
              </div>
              <div>
                <h3 className="hudby-text-bright text-[15px] font-semibold">AI Provider</h3>
                <p className="hudby-muted text-[12.5px]">Choose the provider used across Hudby chat, App Builder and API requests.</p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {[
                { id: "deepseek", label: "DeepSeek", detail: "Flash and Pro" },
                { id: "openrouter", label: "OpenRouter", detail: "Hudby Auto and model catalogue" },
              ].map((provider) => (
                <button key={provider.id} type="button" onClick={() => setAiProvider(provider.id)}
                  className="rounded-lg border px-3 py-3 text-left transition-colors"
                  style={{
                    borderColor: aiProvider === provider.id ? "rgb(var(--hudby-accent-rgb))" : "rgb(var(--hudby-border-rgb))",
                    background: aiProvider === provider.id ? "rgba(var(--hudby-accent-rgb),0.08)" : "transparent",
                  }}>
                  <div className="hudby-text-bright text-[13px] font-semibold">{provider.label}</div>
                  <div className="hudby-muted mt-0.5 text-[11px]">{provider.detail}</div>
                </button>
              ))}
            </div>
            <p className="hudby-muted mt-3 text-[11.5px] leading-relaxed">
              {aiProvider === "openrouter"
                ? "Hudby Auto is the default route. OpenRouter usage is billed from the provider-reported cost using your existing credit multiplier."
                : "DeepSeek remains the original default. Flash and Pro keep their existing pricing and behaviour."}
            </p>
            <div className="mt-4 flex items-center gap-3">
              <button type="button" onClick={saveAIProvider}
                disabled={aiProvider === originalAIProvider || savingAIProvider}
                className="hudby-glass-btn flex items-center gap-2 px-4 py-2 text-[13px] disabled:opacity-40">
                {savingAIProvider ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                Save AI provider
              </button>
              {aiProvider !== originalAIProvider && (
                <button type="button" onClick={() => setAiProvider(originalAIProvider)}
                  className="hudby-muted hover:hudby-text rounded-lg px-3 py-2 text-[13px] font-medium">Reset</button>
              )}
              {flash && <span className="text-[12.5px]" style={{ color: "rgb(var(--hudby-success-rgb))" }}>{flash}</span>}
            </div>
          </motion.div>

          {/* Maintenance mode */}
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
            className="rounded-xl border p-5"
            style={{ borderColor: maintenanceMode ? "rgba(var(--hudby-warning-rgb),0.4)" : "rgba(var(--hudby-border-rgb),0.6)", background: maintenanceMode ? "rgba(var(--hudby-warning-rgb),0.04)" : "rgb(var(--hudby-surface-rgb))" }}>
            <div className="flex items-center gap-2 mb-4">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg" style={{ background: "rgba(var(--hudby-warning-rgb),0.1)" }}>
                <Wrench size={15} style={{ color: "rgb(var(--hudby-warning-rgb))" }} />
              </div>
              <div>
                <h3 className="hudby-text-bright text-[15px] font-semibold">Maintenance Mode</h3>
                <p className="hudby-muted text-[12.5px]">Put the entire platform under maintenance for non-admin users.</p>
              </div>
            </div>

            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                {maintenanceMode && <AlertTriangle size={14} style={{ color: "rgb(var(--hudby-warning-rgb))" }} />}
                <span className="hudby-text text-[13px] font-medium">
                  {maintenanceMode ? "Active — users see maintenance screen after login" : "Inactive — platform operates normally"}
                </span>
              </div>
              <button
                onClick={() => setMaintenanceMode((v) => !v)}
                className="relative h-7 w-12 rounded-full transition-colors"
                style={{ background: maintenanceMode ? "rgb(var(--hudby-warning-rgb))" : "rgb(var(--hudby-surface-3-rgb))" }}
              >
                <span
                  className="absolute top-1 h-5 w-5 rounded-full bg-white transition-transform"
                  style={{ transform: maintenanceMode ? "translateX(24px)" : "translateX(4px)" }}
                />
              </button>
            </div>

            <textarea
              value={maintenanceMessage}
              onChange={(e) => setMaintenanceMessage(e.target.value)}
              placeholder="Optional message shown to users during maintenance..."
              rows={2}
              className="hudby-border hudby-text-bright hudby-surface-2 mt-3 w-full resize-none rounded-lg border bg-transparent px-3 py-2 text-[13px] outline-none placeholder:hudby-muted"
            />

            {error && (
              <div className="mt-3 rounded-lg p-2.5 text-[12.5px]" style={{ background: "rgba(var(--hudby-danger-rgb),0.08)", color: "rgb(var(--hudby-danger-rgb))" }}>
                {error}
              </div>
            )}

            <div className="mt-4 flex items-center gap-3">
              <button
                onClick={saveMaintenance}
                disabled={!maintenanceChanged || savingMaintenance}
                className="hudby-glass-btn flex items-center gap-2 px-4 py-2 text-[13px] disabled:opacity-40"
              >
                {savingMaintenance ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />} Save maintenance
              </button>
              {maintenanceChanged && (
                <button
                  onClick={() => { setMaintenanceMode(originalMaintenance); setMaintenanceMessage(originalMessage); }}
                  className="hudby-muted hover:hudby-text rounded-lg px-3 py-2 text-[13px] font-medium"
                >
                  Reset
                </button>
              )}
            </div>

            <div className="mt-4 rounded-lg border p-3" style={{ borderColor: "rgba(var(--hudby-border-rgb),0.5)" }}>
              <p className="hudby-muted text-[11.5px] leading-relaxed">
                When enabled, non-admin users see a maintenance screen after logging in. Registration stays open so users
                can still create accounts. Admins always have full access. Use this for planned downtime or emergencies.
              </p>
            </div>
          </motion.div>

          {/* Payment multiplier */}
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
            className="hudby-surface hudby-border rounded-xl border p-5">
            <div className="flex items-center gap-2 mb-4">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg" style={{ background: "rgba(var(--hudby-accent-rgb),0.1)" }}>
                <DollarSign size={15} style={{ color: "rgb(var(--hudby-accent-rgb))" }} />
              </div>
              <div>
                <h3 className="hudby-text-bright text-[15px] font-semibold">Payment Multiplier</h3>
                <p className="hudby-muted text-[12.5px]">Customer charge = actual AI cost × this number</p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <div className="flex items-center gap-1.5 rounded-lg border px-3 py-2.5" style={{ borderColor: "rgb(var(--hudby-border-rgb))" }}>
                <span className="hudby-muted text-[14px]">×</span>
                <input
                  type="number"
                  step="0.1"
                  min="0.1"
                  value={multiplier}
                  onChange={(e) => setMultiplier(parseFloat(e.target.value) || 0)}
                  className="hudby-text-bright w-24 bg-transparent text-[18px] font-semibold outline-none"
                />
              </div>
              <div className="hudby-muted text-[13px]">
                {multiplier > 0 ? (
                  <>Customers pay <span className="hudby-text font-medium">{multiplier}×</span> the actual AI cost</>
                ) : (
                  <span style={{ color: "rgb(var(--hudby-danger-rgb))" }}>Must be greater than 0</span>
                )}
              </div>
            </div>

            <div className="mt-4 flex items-center gap-3">
              <button
                onClick={saveMultiplier}
                disabled={!multiplierChanged || savingMultiplier || multiplier <= 0}
                className="hudby-glass-btn flex items-center gap-2 px-4 py-2 text-[13px] disabled:opacity-40"
              >
                {savingMultiplier ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />} Save
              </button>
              {multiplierChanged && (
                <button
                  onClick={() => setMultiplier(originalMultiplier)}
                  className="hudby-muted hover:hudby-text rounded-lg px-3 py-2 text-[13px] font-medium"
                >
                  Reset
                </button>
              )}
              {flash && !maintenanceChanged && (
                <span className="text-[12.5px]" style={{ color: "rgb(var(--hudby-success-rgb))" }}>{flash}</span>
              )}
            </div>

            <div className="mt-5 rounded-lg border p-3" style={{ borderColor: "rgba(var(--hudby-border-rgb),0.5)" }}>
              <p className="hudby-muted text-[11.5px] leading-relaxed">
                The multiplier is cached for 60 seconds. Changes take effect for new requests within that window.
                The default is 10×. A higher multiplier means customers spend more credits per request; a lower
                multiplier means credits last longer.
              </p>
            </div>
          </motion.div>
        </div>
      )}
    </div>
  );
}