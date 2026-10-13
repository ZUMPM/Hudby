import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { Save, Loader2, DollarSign } from "lucide-react";
import { base44 } from "@/api/base44Client";

export default function AdminSettings() {
  const [multiplier, setMultiplier] = useState(10);
  const [original, setOriginal] = useState(10);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [flash, setFlash] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => { loadSettings(); }, []);

  const loadSettings = async () => {
    try {
      const res = await base44.functions.invoke("adminAction", { action: "get_settings" });
      const m = res.data?.payment_multiplier || 10;
      setMultiplier(m);
      setOriginal(m);
    } catch (e) {
      setError(e?.response?.data?.error || e?.message);
    } finally { setLoading(false); }
  };

  const save = async () => {
    if (multiplier === original) return;
    if (multiplier <= 0) { setError("Multiplier must be greater than 0"); return; }
    setSaving(true);
    setError(null);
    try {
      await base44.functions.invoke("adminAction", { action: "update_settings", payment_multiplier: multiplier });
      setOriginal(multiplier);
      setFlash("Saved");
      setTimeout(() => setFlash(null), 3000);
    } catch (e) {
      setError(e?.response?.data?.error || e?.message || "Failed to save");
    } finally { setSaving(false); }
  };

  const hasChange = multiplier !== original;

  return (
    <div>
      <div className="mb-6">
        <h1 className="hudby-text-bright text-[22px] font-semibold tracking-tight">Platform Settings</h1>
        <p className="hudby-muted mt-1 text-[13px]">Control the payment multiplier applied to all AI usage.</p>
      </div>

      {loading ? (
        <div className="h-40 animate-pulse rounded-xl bg-[rgba(var(--hudby-accent-rgb),0.04)]" />
      ) : (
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

          {error && (
            <div className="mt-3 rounded-lg p-2.5 text-[12.5px]" style={{ background: "rgba(var(--hudby-danger-rgb),0.08)", color: "rgb(var(--hudby-danger-rgb))" }}>
              {error}
            </div>
          )}

          <div className="mt-4 flex items-center gap-3">
            <button
              onClick={save}
              disabled={!hasChange || saving || multiplier <= 0}
              className="hudby-glass-btn flex items-center gap-2 px-4 py-2 text-[13px] disabled:opacity-40"
            >
              {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />} Save
            </button>
            {hasChange && (
              <button
                onClick={() => setMultiplier(original)}
                className="hudby-muted hover:hudby-text rounded-lg px-3 py-2 text-[13px] font-medium"
              >
                Reset
              </button>
            )}
            {flash && (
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
      )}
    </div>
  );
}