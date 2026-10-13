import { useEffect, useState } from "react";
import { Loader2, Check, Link2, BarChart3, Wallet } from "lucide-react";
import { base44 } from "@/api/base44Client";

export default function AffiliateAdmin() {
  const [cfg, setCfg] = useState({ base_referral_url: "", dashboard_url: "", payouts_url: "" });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    (async () => {
      try {
        const page = await base44.entities.AffiliateConfig.filter({}, { limit: 1 });
        const r = page.items?.[0];
        if (r) setCfg({
          base_referral_url: r.base_referral_url || "",
          dashboard_url: r.dashboard_url || "",
          payouts_url: r.payouts_url || "",
        });
      } catch (e) {
        setErr(e?.message || "Failed to load config");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const save = async () => {
    setSaving(true);
    setErr("");
    setSaved(false);
    try {
      const page = await base44.entities.AffiliateConfig.filter({}, { limit: 1 });
      const existing = page.items?.[0];
      const data = {
        base_referral_url: cfg.base_referral_url.trim(),
        dashboard_url: cfg.dashboard_url.trim(),
        payouts_url: cfg.payouts_url.trim(),
      };
      if (existing) await base44.entities.AffiliateConfig.update(existing.id, data);
      else await base44.entities.AffiliateConfig.create(data);
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch (e) {
      setErr(e?.response?.data?.error || e?.message || "Failed to save");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16">
        <div className="w-7 h-7 border-2 border-[rgba(var(--hudby-accent-rgb),0.2)] border-t-[rgb(var(--hudby-accent-rgb))] rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div>
        <h2 className="hudby-text-bright text-[20px] font-semibold tracking-tight">Affiliate program</h2>
        <p className="hudby-muted mt-1 text-[13px]">Set the links shown in the affiliate portal. The referral link gets each affiliate's Whop username appended to the end, and updates automatically if they change their username.</p>
      </div>

      <Field icon={<Link2 size={14} />} label="Base referral link" hint="The affiliate's Whop username is appended to the end, e.g. …/trk_MZgJ1NZv2lOOwf/hudby">
        <input
          value={cfg.base_referral_url}
          onChange={(e) => setCfg({ ...cfg, base_referral_url: e.target.value })}
          placeholder="https://whop.com/e/trk_MZgJ1NZv2lOOwf/"
          className="hudby-text-bright hudby-surface-2 hudby-border w-full rounded-lg border px-3 py-2 text-[13px] outline-none placeholder:hudby-muted"
        />
      </Field>

      <Field icon={<BarChart3 size={14} />} label="Affiliate dashboard URL" hint="Opens in a new tab — analytics, referred users, earnings">
        <input
          value={cfg.dashboard_url}
          onChange={(e) => setCfg({ ...cfg, dashboard_url: e.target.value })}
          placeholder="https://whop.com/affiliates/dashboard/?company_id=…"
          className="hudby-text-bright hudby-surface-2 hudby-border w-full rounded-lg border px-3 py-2 text-[13px] outline-none placeholder:hudby-muted"
        />
      </Field>

      <Field icon={<Wallet size={14} />} label="Payouts URL" hint="Opens in a new tab — where affiliates withdraw their earnings">
        <input
          value={cfg.payouts_url}
          onChange={(e) => setCfg({ ...cfg, payouts_url: e.target.value })}
          placeholder="https://whop.com/settings/balance"
          className="hudby-text-bright hudby-surface-2 hudby-border w-full rounded-lg border px-3 py-2 text-[13px] outline-none placeholder:hudby-muted"
        />
      </Field>

      {err && (
        <div className="rounded-lg p-3 text-[12.5px]" style={{ background: "rgba(var(--hudby-danger-rgb),0.08)", color: "rgb(var(--hudby-danger-rgb))" }}>
          {err}
        </div>
      )}

      <button onClick={save} disabled={saving} className="hudby-glass-btn px-4 py-2.5 text-[13px]">
        {saving ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
        {saving ? "Saving…" : saved ? "Saved" : "Save settings"}
      </button>
    </div>
  );
}

function Field({ icon, label, hint, children }) {
  return (
    <div>
      <div className="hudby-muted mb-1.5 flex items-center gap-1.5 text-[12px] font-medium">{icon} {label}</div>
      {children}
      {hint && <p className="hudby-muted mt-1 text-[11px]">{hint}</p>}
    </div>
  );
}