import { useCallback, useEffect, useState } from "react";
import { Check, Copy, Loader2, Plus, ShieldCheck, Smartphone, Trash2 } from "lucide-react";
import { supabase } from "@/lib/supabaseClient";

const inputClass = "hudby-input w-full rounded-lg border px-3 py-2.5 text-sm outline-none";
const buttonClass = "hudby-glass-btn inline-flex items-center justify-center gap-2 rounded-lg px-3.5 py-2 text-xs font-medium";
const secondaryButtonClass = "hudby-glass-btn-ghost inline-flex items-center justify-center gap-2 rounded-lg px-3.5 py-2 text-xs font-medium";

export default function MfaSettingsPanel() {
  const [factors, setFactors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [pendingFactor, setPendingFactor] = useState(null);
  const [verifyCode, setVerifyCode] = useState("");
  const [removingFactorId, setRemovingFactorId] = useState(null);
  const [removeCode, setRemoveCode] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadFactors = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const { data, error: listError } = await supabase.auth.mfa.listFactors();
      if (listError) throw listError;
      setFactors(data?.totp || []);
    } catch (loadError) {
      setError(loadError?.message || "Unable to load your authenticator devices.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadFactors(); }, [loadFactors]);

  const beginEnrollment = async () => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const { data, error: enrollError } = await supabase.auth.mfa.enroll({
        factorType: "totp",
        friendlyName: `HUDBY authenticator ${new Date().toLocaleDateString()}`,
      });
      if (enrollError) throw enrollError;
      setPendingFactor(data);
      setVerifyCode("");
    } catch (enrollError) {
      setError(enrollError?.message || "Unable to start authenticator setup.");
    } finally {
      setBusy(false);
    }
  };

  const verifyEnrollment = async (event) => {
    event.preventDefault();
    if (!pendingFactor?.id || !/^\d{6}$/.test(verifyCode.trim())) {
      setError("Enter the current six-digit code from your authenticator app.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const { data: challengeData, error: challengeError } = await supabase.auth.mfa.challenge({
        factorId: pendingFactor.id,
      });
      if (challengeError) throw challengeError;

      const { error: verifyError } = await supabase.auth.mfa.verify({
        factorId: pendingFactor.id,
        challengeId: challengeData.id,
        code: verifyCode.trim(),
      });
      if (verifyError) throw verifyError;

      setPendingFactor(null);
      setVerifyCode("");
      setNotice("Authenticator verification is enabled for this account.");
      await loadFactors();
    } catch (verifyError) {
      setError(verifyError?.message || "That code could not be verified. Check the code and try again.");
    } finally {
      setBusy(false);
    }
  };

  const cancelPendingFactor = async (factorId) => {
    setBusy(true);
    setError("");
    try {
      const { error: unenrollError } = await supabase.auth.mfa.unenroll({ factorId });
      if (unenrollError) throw unenrollError;
      await loadFactors();
      setNotice("Unfinished authenticator setup cancelled.");
    } catch (cancelError) {
      setError(cancelError?.message || "Unable to cancel the unfinished authenticator setup.");
    } finally {
      setBusy(false);
    }
  };

  const cancelEnrollment = async () => {
    if (!pendingFactor?.id) return;
    setBusy(true);
    setError("");
    try {
      const { error: unenrollError } = await supabase.auth.mfa.unenroll({ factorId: pendingFactor.id });
      if (unenrollError) throw unenrollError;
      setPendingFactor(null);
      setVerifyCode("");
      await loadFactors();
    } catch (cancelError) {
      setError(cancelError?.message || "Unable to cancel authenticator setup.");
    } finally {
      setBusy(false);
    }
  };

  const removeFactor = async (event) => {
    event.preventDefault();
    if (!removingFactorId || !/^\d{6}$/.test(removeCode.trim())) {
      setError("Enter the current six-digit authenticator code to remove this device.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const { data: challengeData, error: challengeError } = await supabase.auth.mfa.challenge({
        factorId: removingFactorId,
      });
      if (challengeError) throw challengeError;

      const { error: verifyError } = await supabase.auth.mfa.verify({
        factorId: removingFactorId,
        challengeId: challengeData.id,
        code: removeCode.trim(),
      });
      if (verifyError) throw verifyError;

      const { error: unenrollError } = await supabase.auth.mfa.unenroll({ factorId: removingFactorId });
      if (unenrollError) throw unenrollError;

      setRemovingFactorId(null);
      setRemoveCode("");
      setNotice("Authenticator device removed.");
      await supabase.auth.refreshSession();
      await loadFactors();
      window.location.reload();
    } catch (removeError) {
      setError(removeError?.message || "Unable to remove this authenticator device.");
    } finally {
      setBusy(false);
    }
  };

  const verifiedFactors = factors.filter((factor) => factor.status === "verified");
  const pendingFactors = factors.filter((factor) => factor.status !== "verified");

  return (
    <div className="space-y-4">
      <div className="flex items-start gap-3 rounded-xl border p-4 hudby-border hudby-surface-2">
        <span className="settings-icon-tile mt-0.5"><ShieldCheck size={16} /></span>
        <div className="min-w-0 flex-1">
          <div className="hudby-text-bright text-[13px] font-medium">Authenticator app</div>
          <p className="hudby-muted mt-1 text-[11px] leading-relaxed">
            Add a second sign-in step using a time-based code from an authenticator app such as 1Password, Google Authenticator, Microsoft Authenticator or Authy.
          </p>
          <div className="mt-2 flex items-center gap-2 text-[10px]">
            <span className={verifiedFactors.length ? "text-emerald-400" : "hudby-muted"}>
              {verifiedFactors.length ? `${verifiedFactors.length} verified device${verifiedFactors.length === 1 ? "" : "s"}` : "Not enabled"}
            </span>
            <span className="hudby-muted">·</span>
            <span className="hudby-muted">Optional account protection</span>
          </div>
        </div>
      </div>

      {error && <div role="alert" className="rounded-lg border border-red-500/25 bg-red-500/10 px-3 py-2.5 text-xs text-red-300">{error}</div>}
      {notice && <div role="status" className="rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-3 py-2.5 text-xs text-emerald-300">{notice}</div>}

      {loading ? (
        <div className="flex items-center gap-2 py-4 text-xs hudby-muted"><Loader2 size={14} className="animate-spin" /> Loading authenticator settings…</div>
      ) : (
        <div className="space-y-2">
          {verifiedFactors.map((factor) => (
            <div key={factor.id} className="flex flex-wrap items-center gap-3 rounded-xl border p-3 hudby-border">
              <span className="settings-icon-tile"><Smartphone size={15} /></span>
              <div className="min-w-0 flex-1">
                <div className="hudby-text-bright text-xs font-medium">{factor.friendly_name || "Authenticator app"}</div>
                <div className="hudby-muted mt-0.5 text-[10px]">Verified and ready for sign-in</div>
              </div>
              {removingFactorId === factor.id ? (
                <form onSubmit={removeFactor} className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
                  <input
                    aria-label="Authenticator code to confirm device removal"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    value={removeCode}
                    onChange={(event) => setRemoveCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
                    placeholder="6-digit code"
                    className={`${inputClass} min-w-0 sm:w-32`}
                  />
                  <button type="submit" disabled={busy || removeCode.length !== 6} className={buttonClass}>
                    {busy ? <Loader2 size={13} className="animate-spin" /> : "Confirm"}
                  </button>
                  <button type="button" disabled={busy} onClick={() => { setRemovingFactorId(null); setRemoveCode(""); }} className={secondaryButtonClass}>Cancel</button>
                </form>
              ) : (
                <button type="button" onClick={() => { setRemovingFactorId(factor.id); setRemoveCode(""); setError(""); }} className={secondaryButtonClass}>
                  <Trash2 size={13} /> Remove
                </button>
              )}
            </div>
          ))}
          {pendingFactors.map((factor) => (
            <div key={factor.id} className="flex flex-wrap items-center gap-3 rounded-lg border border-amber-500/20 bg-amber-500/5 px-3 py-2">
              <p className="min-w-0 flex-1 text-[11px] text-amber-200">An unfinished authenticator setup is present. Complete it or cancel it before adding another device.</p>
              <button type="button" disabled={busy} onClick={() => cancelPendingFactor(factor.id)} className={secondaryButtonClass}>
                {busy ? <Loader2 size={12} className="animate-spin" /> : "Cancel setup"}
              </button>
            </div>
          ))}
        </div>
      )}

      {pendingFactor ? (
        <div className="rounded-xl border p-4 hudby-border hudby-surface-2">
          <div className="hudby-text-bright text-[13px] font-semibold">Connect your authenticator</div>
          <p className="hudby-muted mt-1 text-[11px] leading-relaxed">Scan this QR code with your authenticator app. Then enter the six-digit code it generates to confirm the setup.</p>
          {pendingFactor.totp?.qr_code && (
            <div className="my-4 inline-flex rounded-xl bg-white p-3">
              <img src={pendingFactor.totp.qr_code} alt="Authenticator setup QR code" className="h-44 w-44" />
            </div>
          )}
          {pendingFactor.totp?.secret && (
            <div className="mb-4 rounded-lg border p-3 hudby-border">
              <div className="hudby-muted mb-1 text-[10px] font-medium uppercase tracking-wide">Manual setup key</div>
              <div className="flex flex-wrap items-center gap-2">
                <code className="min-w-0 flex-1 break-all text-xs hudby-text-bright">{pendingFactor.totp.secret}</code>
                <button type="button" onClick={() => navigator.clipboard?.writeText(pendingFactor.totp.secret)} className={secondaryButtonClass}>
                  <Copy size={12} /> Copy
                </button>
              </div>
            </div>
          )}
          <form onSubmit={verifyEnrollment} className="flex flex-wrap items-end gap-2">
            <label className="min-w-0 flex-1">
              <span className="hudby-muted mb-1.5 block text-[10px]">6-digit authenticator code</span>
              <input
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={verifyCode}
                onChange={(event) => setVerifyCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
                placeholder="000000"
                className={inputClass}
              />
            </label>
            <button type="submit" disabled={busy || verifyCode.length !== 6} className={buttonClass}>
              {busy ? <Loader2 size={13} className="animate-spin" /> : <><Check size={13} /> Verify and enable</>}
            </button>
            <button type="button" disabled={busy} onClick={cancelEnrollment} className={secondaryButtonClass}>Cancel setup</button>
          </form>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="hudby-muted max-w-lg text-[10px] leading-relaxed">
            We recommend registering a second authenticator device as a backup. Supabase does not provide built-in recovery codes for TOTP factors.
          </p>
          <button type="button" disabled={busy || loading || pendingFactors.length > 0} onClick={beginEnrollment} className={buttonClass}>
            {busy ? <Loader2 size={13} className="animate-spin" /> : <><Plus size={13} /> Add authenticator</>}
          </button>
        </div>
      )}
    </div>
  );
}
