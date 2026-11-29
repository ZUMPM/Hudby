import { useEffect, useState } from "react";
import { Loader2, ShieldCheck, LogOut, RefreshCw } from "lucide-react";
import { useAuth } from "@/lib/AuthContext";
import { supabase } from "@/lib/supabaseClient";

export default function MfaGate({ error: checkError, onRetry }) {
  const { mfaFactors = [], logout } = useAuth();
  const verifiedFactors = mfaFactors.filter((factor) => factor.status === "verified");
  const [factorId, setFactorId] = useState(verifiedFactors[0]?.id || "");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // A failed initial factor lookup can leave this gate mounted with no selected
  // factor. Keep the selection synchronized when a retry successfully loads factors.
  useEffect(() => {
    setFactorId((current) =>
      verifiedFactors.some((factor) => factor.id === current)
        ? current
        : verifiedFactors[0]?.id || ""
    );
  }, [mfaFactors]);

  const submit = async (event) => {
    event.preventDefault();
    if (!factorId || !/^\d{6}$/.test(code.trim())) {
      setError("Enter the current six-digit code from your authenticator app.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const { data: challengeData, error: challengeError } = await supabase.auth.mfa.challenge({ factorId });
      if (challengeError) throw challengeError;
      const { error: verifyError } = await supabase.auth.mfa.verify({
        factorId,
        challengeId: challengeData.id,
        code: code.trim(),
      });
      if (verifyError) throw verifyError;
      await onRetry();
    } catch (verifyError) {
      setError(verifyError?.message || "The authenticator code could not be verified. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-[rgb(var(--hudby-bg-rgb))] px-4 py-10">
      <section className="w-full max-w-md rounded-2xl border p-6 shadow-2xl hudby-border hudby-surface sm:p-8">
        <div className="mb-5 flex h-11 w-11 items-center justify-center rounded-xl border hudby-border hudby-surface-2">
          <ShieldCheck size={20} className="hudby-text-bright" />
        </div>
        <div className="hudby-muted text-[10px] font-semibold uppercase tracking-[0.16em]">Additional verification</div>
        <h1 className="hudby-text-bright mt-2 text-2xl font-semibold tracking-tight">
          {checkError ? "Security verification unavailable" : "Verify it's you"}
        </h1>
        <p className="hudby-muted mt-2 text-sm leading-relaxed">
          {checkError
            ? "HUDBY couldn't confirm your account's security status. Access is paused until verification can be completed."
            : "Enter the current code from your authenticator app to finish signing in to HUDBY."}
        </p>

        {checkError ? (
          <div className="mt-5 space-y-3">
            <div role="alert" className="rounded-lg border border-red-500/25 bg-red-500/10 p-3 text-xs text-red-300">{checkError}</div>
            <button type="button" onClick={onRetry} className="hudby-glass-btn flex w-full items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm">
              <RefreshCw size={14} /> Retry security check
            </button>
          </div>
        ) : (
          <form onSubmit={submit} className="mt-5 space-y-4">
            {verifiedFactors.length > 1 && (
              <label className="block">
                <span className="hudby-muted mb-1.5 block text-xs">Authenticator device</span>
                <select value={factorId} onChange={(event) => setFactorId(event.target.value)} className="w-full rounded-lg border px-3 py-2.5 text-sm hudby-border hudby-surface-2">
                  {verifiedFactors.map((factor) => <option key={factor.id} value={factor.id}>{factor.friendly_name || "Authenticator app"}</option>)}
                </select>
              </label>
            )}
            <label className="block">
              <span className="hudby-muted mb-1.5 block text-xs">6-digit authenticator code</span>
              <input
                autoFocus
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={code}
                onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
                placeholder="000000"
                className="w-full rounded-lg border px-3 py-3 text-center text-lg tracking-[0.35em] hudby-border hudby-surface-2"
              />
            </label>
            {error && <div role="alert" className="rounded-lg border border-red-500/25 bg-red-500/10 p-3 text-xs text-red-300">{error}</div>}
            <button type="submit" disabled={busy || code.length !== 6 || !factorId} className="hudby-glass-btn flex w-full items-center justify-center gap-2 rounded-lg px-4 py-3 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-50">
              {busy ? <><Loader2 size={14} className="animate-spin" /> Verifying…</> : "Verify and continue"}
            </button>
          </form>
        )}

        <button type="button" onClick={() => logout(true)} className="hudby-glass-btn-ghost mt-4 flex w-full items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-xs">
          <LogOut size={13} /> Sign out
        </button>
      </section>
    </main>
  );
}
