import React, { useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { base44 } from "@/api/base44Client";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Mail, Loader2, ArrowLeft } from "lucide-react";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import AuthLayout from "@/components/AuthLayout";
import { toast } from "@/components/ui/use-toast";
import { safeReturnTo } from "@/lib/authReturnTo";

// Email-only passwordless login (Supabase magic-link OTP).
// Step 1: enter email -> send a 6-digit code (auto-creates new accounts).
// Step 2: enter the code -> verify -> session installs in localStorage -> redirect.
export default function Login() {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState("email");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const returnTo = safeReturnTo();

  const sendCode = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const { error: otpError } = await supabase.auth.signInWithOtp({
        email,
        options: { shouldCreateUser: true },
      });
      if (otpError) throw otpError;
      setStep("code");
    } catch (err) {
      setError(err.message || "Failed to send code. Try again.");
    } finally {
      setLoading(false);
    }
  };

  const verifyCode = async () => {
    setError("");
    setLoading(true);
    try {
      const { data, error: verifyError } = await supabase.auth.verifyOtp({
        email,
        token: code,
        type: "email",
      });
      if (verifyError) throw verifyError;
      // Preserve affiliate attribution for brand-new signups only.
      const created = data?.user?.created_at;
      const isNew = created && Date.now() - new Date(created).getTime() < 120000;
      if (isNew) {
        const m = document.cookie.match(/(?:^|; )hudby_aff=([^;]+)/);
        if (m) {
          try { await base44.functions.invoke("affiliatePortal", { action: "record_signup", code: m[1] }); } catch {}
        }
      }
      window.location.href = returnTo;
    } catch (err) {
      setError(err.message || "Invalid code. Try again.");
    } finally {
      setLoading(false);
    }
  };

  const resend = async () => {
    setError("");
    try {
      const { error: otpError } = await supabase.auth.signInWithOtp({
        email,
        options: { shouldCreateUser: true },
      });
      if (otpError) throw otpError;
      toast({ title: "Code sent", description: "Check your email for the new code." });
    } catch (err) {
      setError(err.message || "Failed to resend code.");
    }
  };

  if (step === "code") {
    return (
      <AuthLayout
        icon={Mail}
        title="Check your email"
        subtitle={`We sent a 6-digit code to ${email}`}
      >
        {error && (
          <div className="mb-4 p-3 rounded-lg bg-destructive/10 text-destructive text-sm">{error}</div>
        )}
        <div className="flex justify-center mb-6">
          <InputOTP maxLength={6} value={code} onChange={setCode} autoFocus autoComplete="one-time-code">
            <InputOTPGroup>
              <InputOTPSlot index={0} />
              <InputOTPSlot index={1} />
              <InputOTPSlot index={2} />
              <InputOTPSlot index={3} />
              <InputOTPSlot index={4} />
              <InputOTPSlot index={5} />
            </InputOTPGroup>
          </InputOTP>
        </div>
        <button
          className="hudby-glass-btn w-full h-12 font-medium"
          onClick={verifyCode}
          disabled={loading || code.length < 6}
        >
          {loading ? (
            <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Verifying...</>
          ) : (
            "Verify & continue"
          )}
        </button>
        <div className="mt-4 flex items-center justify-between text-sm">
          <button
            onClick={() => { setStep("email"); setCode(""); setError(""); }}
            className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1"
          >
            <ArrowLeft size={14} /> Change email
          </button>
          <button onClick={resend} className="text-primary font-medium hover:underline">
            Resend code
          </button>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      icon={Mail}
      title="Welcome"
      subtitle="Sign in or create your account with email"
      footer={
        <span className="text-muted-foreground">
          New here? Your account is created automatically on first sign-in.
        </span>
      }
    >
      {error && (
        <div className="mb-4 p-3 rounded-lg bg-destructive/10 text-destructive text-sm">{error}</div>
      )}
      <form onSubmit={sendCode} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="email">Email</Label>
          <div className="relative">
            <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" aria-hidden="true" />
            <Input
              id="email"
              type="email"
              autoComplete="email"
              autoFocus
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="pl-10 h-12"
              required
            />
          </div>
        </div>
        <label className="flex items-start gap-2 text-[12px] text-muted-foreground cursor-pointer">
          <input type="checkbox" checked={termsAccepted} onChange={(e) => setTermsAccepted(e.target.checked)} className="mt-0.5" />
          <span>
            I agree to the{" "}
            <a href="/legal#terms" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">Terms</a>,{" "}
            <a href="/legal#privacy" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">Privacy Policy</a>, and{" "}
            <a href="/legal#cookies" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">Cookie Policy</a>.
          </span>
        </label>
        <button type="submit" className="hudby-glass-btn w-full h-12 font-medium" disabled={loading || !termsAccepted || !email}>
          {loading ? (
            <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Sending code...</>
          ) : (
            "Send code"
          )}
        </button>
      </form>
    </AuthLayout>
  );
}