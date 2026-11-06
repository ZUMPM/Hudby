import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Loader2, Mail, MailCheck, RefreshCw } from "lucide-react";
import AuthLayout from "@/components/AuthLayout";
import { Input } from "@/components/ui/input";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { Label } from "@/components/ui/label";
import { supabase } from "@/lib/supabaseClient";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { safeReturnTo } from "@/lib/authReturnTo";
import { toast } from "@/components/ui/use-toast";

export default function Login() {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const { isAuthenticated, user, checkUserAuth } = useAuth();
  const redirectStarted = useRef(false);
  const returnTo = safeReturnTo();

  useEffect(() => {
    if (!isAuthenticated || redirectStarted.current) return;
    redirectStarted.current = true;
    const finishSignIn = async () => {
      const created = user?.created_at;
      const isNew = created && Date.now() - new Date(created).getTime() < 120000;
      const referral = document.cookie.match(/(?:^|; )hudby_aff=([^;]+)/);
      if (isNew && referral) {
        try {
          await base44.functions.invoke("affiliatePortal", { action: "record_signup", code: referral[1] });
        } catch {
          // Affiliate attribution must never block authentication.
        }
      }
      window.location.replace(returnTo);
    };
    void finishSignIn();
  }, [isAuthenticated, user, returnTo]);

  const sendCode = async (isResend = false) => {
    setError("");
    setLoading(true);
    try {
      const { error: sendError } = await supabase.auth.signInWithOtp({
        email: email.trim(),
        options: { shouldCreateUser: true },
      });
      if (sendError) throw sendError;
      setCode("");
      setSent(true);
      if (isResend) toast({ title: "New code sent", description: "Check your inbox for your new one-time code." });
    } catch (sendError) {
      console.error("Email one-time code request failed:", sendError);
      setError(sendError.message || "Unable to send your code. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const verifyCode = async () => {
    setError("");
    setVerifying(true);
    try {
      const { error: verifyError } = await supabase.auth.verifyOtp({
        email: email.trim(),
        token: code.trim(),
        type: "email",
      });
      if (verifyError) throw verifyError;
      await checkUserAuth();
    } catch (verifyError) {
      console.error("Email one-time code verification failed:", verifyError);
      setError(verifyError.message || "That code could not be verified. Check it and try again.");
    } finally {
      setVerifying(false);
    }
  };

  const changeEmail = () => {
    setSent(false);
    setCode("");
    setError("");
  };

  return (
    <AuthLayout
      icon={Mail}
      title={sent ? "Enter your code" : "Welcome"}
      subtitle={sent ? `Your one-time code is on its way to ${email.trim()}` : "Sign in or create your account with email"}
      footer={!sent && <span className="text-muted-foreground">New here? Your account is created automatically on first sign-in.</span>}
    >
      {error && <div role="alert" className="mb-4 rounded-lg bg-destructive/10 p-3 text-sm text-destructive">{error}</div>}

      {!sent ? (
        <form onSubmit={(event) => { event.preventDefault(); sendCode(); }} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="email">Email</Label>
            <div className="relative">
              <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <Input
                id="email"
                type="email"
                autoComplete="email"
                autoFocus
                placeholder="you@example.com"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className="h-12 pl-10"
                required
                disabled={loading}
              />
            </div>
          </div>
          <label className="flex cursor-pointer items-start gap-2 text-[12px] text-muted-foreground">
            <input
              type="checkbox"
              checked={termsAccepted}
              onChange={(event) => setTermsAccepted(event.target.checked)}
              className="mt-0.5"
              disabled={loading}
              required
            />
            <span>
              I agree to the{" "}
              <a href="/legal#terms" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">Terms</a>,{" "}
              <a href="/legal#privacy" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">Privacy Policy</a>, and{" "}
              <a href="/legal#cookies" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">Cookie Policy</a>.
            </span>
          </label>
          <button type="submit" className="hudby-glass-btn h-12 w-full font-medium" disabled={loading || !termsAccepted || !email.trim()}>
            {loading ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Sending code...</> : "Send one-time code"}
          </button>
        </form>
      ) : (
        <div>
          <div
            className="mb-5 rounded-xl border p-4"
            style={{
              background: "linear-gradient(145deg, rgba(30,35,49,0.98), rgba(22,27,39,0.98))",
              borderColor: "rgba(148,163,184,0.22)",
              boxShadow: "inset 0 1px 0 rgba(255,255,255,0.045), 0 8px 24px -18px rgba(0,0,0,0.7)",
            }}
          >
            <div className="flex items-center gap-2.5">
              <span
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border"
                style={{ color: "#c4b5fd", borderColor: "rgba(167,139,250,0.25)", background: "rgba(139,92,246,0.13)" }}
              >
                <MailCheck className="h-4 w-4" />
              </span>
              <span className="text-sm font-semibold tracking-tight" style={{ color: "#f1f5f9" }}>
                Check your inbox
              </span>
            </div>
            <p className="mt-3 text-[13px] leading-[1.65]" style={{ color: "#cbd5e1" }}>
              We sent a one-time sign-in code to{" "}
              <span className="font-semibold break-all" style={{ color: "#ffffff" }}>{email.trim()}</span>.
              Enter the 6-digit code below to continue.
            </p>
            <div className="mt-3 flex items-start gap-2 border-t pt-3" style={{ borderColor: "rgba(148,163,184,0.15)" }}>
              <span className="mt-px text-xs" style={{ color: "#a78bfa" }}>•</span>
              <p className="text-xs leading-relaxed" style={{ color: "#aeb8c8" }}>
                No email yet? Check your spam or trash folder.
              </p>
            </div>
          </div>
          <form onSubmit={(event) => { event.preventDefault(); verifyCode(); }} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="email-otp">One-time code</Label>
              <InputOTP
                maxLength={6}
                pattern="^[0-9]*$"
                value={code}
                onChange={setCode}
                disabled={loading || verifying}
                autoFocus
                containerClassName="w-full justify-center"
                aria-label="Email one-time code"
              >
                <InputOTPGroup className="w-auto justify-center gap-1.5 sm:gap-2">
                  {Array.from({ length: 6 }, (_, index) => (
                    <InputOTPSlot
                      key={index}
                      index={index}
                      className="h-12 w-9 shrink-0 rounded-xl border text-base font-semibold shadow-none ring-violet-400/70 ring-offset-2 ring-offset-[#171b27] sm:h-[52px] sm:w-10 sm:text-lg"
                      style={{ background: "rgba(12,17,27,0.92)", borderColor: "rgba(148,163,184,0.32)", color: "#f8fafc" }}
                    />
                  ))}
                </InputOTPGroup>
              </InputOTP>
            </div>
            <button type="submit" className="hudby-glass-btn h-12 w-full font-medium" disabled={loading || verifying || !code.trim()}>
              {verifying ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Verifying code...</> : "Verify and continue"}
            </button>
          </form>
          <div className="mt-4 flex items-center justify-between gap-3 text-sm">
            <button type="button" onClick={changeEmail} disabled={loading || verifying} className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground">
              <ArrowLeft size={14} /> Change email
            </button>
            <button type="button" onClick={() => sendCode(true)} disabled={loading || verifying} className="inline-flex items-center gap-1 text-violet-300 hover:text-violet-200 disabled:opacity-50">
              {loading ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={13} />} Resend code
            </button>
          </div>
        </div>
      )}
    </AuthLayout>
  );
}
