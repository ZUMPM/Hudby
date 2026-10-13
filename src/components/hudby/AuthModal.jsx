import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Mail, Lock, Loader2, ArrowRight, ChevronLeft } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import GoogleIcon from "@/components/GoogleIcon";
import HudbyLogo from "@/components/hudby/HudbyLogo";
import { safeReturnTo } from "@/lib/authReturnTo";
import { toast } from "@/components/ui/use-toast";

// Mode values: "login" | "signup" | "otp" | "forgot"
const SUBTITLES = {
  login: "Welcome back",
  signup: "Create your account",
  otp: "Verify your email",
  forgot: "Reset your password",
};

export default function AuthModal() {
  const [mode, setMode] = useState("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [info, setInfo] = useState("");
  const [termsAccepted, setTermsAccepted] = useState(false);

  const returnTo = safeReturnTo();
  const switchMode = (m) => { setMode(m); setError(""); setInfo(""); };

  const handleLogin = async (e) => {
    e.preventDefault();
    setError(""); setLoading(true);
    try {
      await base44.auth.loginViaEmailPassword(email, password);
      window.location.href = returnTo;
    } catch (err) {
      setError(err.message || "Invalid email or password");
    } finally { setLoading(false); }
  };

  const handleSignup = async (e) => {
    e.preventDefault();
    setError("");
    if (password !== confirmPassword) { setError("Passwords do not match"); return; }
    if (password.length < 6) { setError("Password must be at least 6 characters"); return; }
    setLoading(true);
    try {
      await base44.auth.register({ email, password });
      setMode("otp");
    } catch (err) {
      setError(err.message || "Registration failed");
    } finally { setLoading(false); }
  };

  const handleVerifyOtp = async () => {
    setError(""); setLoading(true);
    try {
      const result = await base44.auth.verifyOtp({ email, otpCode });
      if (result?.access_token) base44.auth.setToken(result.access_token);
      window.location.href = returnTo;
    } catch (err) {
      setError(err.message || "Invalid verification code");
    } finally { setLoading(false); }
  };

  const handleResendOtp = async () => {
    setError("");
    try {
      await base44.auth.resendOtp(email);
      toast({ title: "Code sent", description: "Check your email for the new code." });
    } catch (err) {
      setError(err.message || "Failed to resend code");
    }
  };

  const handleGoogle = () => {
    base44.auth.loginWithProvider("google", returnTo);
  };

  const handleForgot = async (e) => {
    e.preventDefault();
    setError(""); setLoading(true);
    try {
      await base44.auth.resetPasswordRequest(email);
      setInfo("If an account exists with this email, a reset link has been sent.");
    } catch (err) {
      setError(err.message || "Failed to send reset link");
    } finally { setLoading(false); }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Dark overlay */}
      <motion.div
        initial={{ opacity: 0 }} animate={{ opacity: 1 }}
        className="absolute inset-0"
        style={{ background: "rgba(0,0,0,0.85)", backdropFilter: "blur(8px)" }}
      />

      {/* Ambient glow */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div
          className="absolute left-1/2 top-1/4 h-[500px] w-[500px] -translate-x-1/2 rounded-full"
          style={{ background: "radial-gradient(circle, rgba(74,56,117,0.25) 0%, transparent 60%)", filter: "blur(60px)" }}
        />
      </div>

      {/* Card */}
      <motion.div
        initial={{ scale: 0.95, opacity: 0, y: 20 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
        className="hudby-scroll relative z-10 max-h-[90vh] w-full max-w-[420px] overflow-y-auto rounded-2xl border shadow-2xl"
        style={{
          background: "rgb(var(--hudby-surface-rgb))",
          borderColor: "rgb(var(--hudby-border-rgb))",
          boxShadow: "0 24px 64px -16px rgba(0,0,0,0.6)",
        }}
      >
        {/* Header */}
        <div className="flex flex-col items-center pt-8 pb-5">
          <div className="drop-shadow-[0_0_20px_rgba(139,92,246,0.4)]">
            <HudbyLogo size={44} animated glow />
          </div>
          <h1 className="hudby-text-bright mt-4 text-[20px] font-semibold tracking-tight">Hudby</h1>
          <p className="hudby-muted mt-1 text-[13px]">{SUBTITLES[mode]}</p>
        </div>

        {/* Content */}
        <div className="px-7 pb-7">
          <AnimatePresence mode="wait">
            <motion.div
              key={mode}
              initial={{ opacity: 0, x: 8 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -8 }}
              transition={{ duration: 0.2 }}
            >
              {/* LOGIN */}
              {mode === "login" && (
                <>
                  <TabSwitcher mode={mode} onSwitch={switchMode} />
                  <GoogleButton onClick={handleGoogle} disabled={!termsAccepted} />
                  <Divider />
                  <TermsCheckbox checked={termsAccepted} onChange={setTermsAccepted} />
                  {error && <ErrorBanner text={error} />}
                  <form onSubmit={handleLogin} className="space-y-3.5">
                    <FormField icon={Mail} type="email" placeholder="you@example.com" value={email} onChange={setEmail} autoFocus required />
                    <FormField icon={Lock} type="password" placeholder="••••••••" value={password} onChange={setPassword} required />
                    <div className="flex justify-end">
                      <button type="button" onClick={() => switchMode("forgot")} className="hudby-muted hover:hudby-text text-[12px] transition-colors">
                        Forgot password?
                      </button>
                    </div>
                    <SubmitButton loading={loading} disabled={!termsAccepted} label="Log in" />
                  </form>
                </>
              )}

              {/* SIGNUP */}
              {mode === "signup" && (
                <>
                  <TabSwitcher mode={mode} onSwitch={switchMode} />
                  <GoogleButton onClick={handleGoogle} disabled={!termsAccepted} />
                  <Divider />
                  <TermsCheckbox checked={termsAccepted} onChange={setTermsAccepted} />
                  {error && <ErrorBanner text={error} />}
                  <form onSubmit={handleSignup} className="space-y-3.5">
                    <FormField icon={Mail} type="email" placeholder="you@example.com" value={email} onChange={setEmail} autoFocus required />
                    <FormField icon={Lock} type="password" placeholder="••••••••" value={password} onChange={setPassword} required />
                    <FormField icon={Lock} type="password" placeholder="Confirm password" value={confirmPassword} onChange={setConfirmPassword} required />
                    <SubmitButton loading={loading} disabled={!termsAccepted} label="Create account" />
                  </form>
                </>
              )}

              {/* OTP */}
              {mode === "otp" && (
                <>
                  {error && <ErrorBanner text={error} />}
                  <p className="hudby-muted mb-5 text-center text-[13px]">
                    We sent a code to <span className="hudby-text font-medium">{email}</span>
                  </p>
                  <div className="mb-5 flex justify-center">
                    <InputOTP maxLength={6} value={otpCode} onChange={setOtpCode} autoFocus>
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
                  <SubmitButton onClick={handleVerifyOtp} loading={loading} disabled={otpCode.length < 6} label="Verify" />
                  <p className="hudby-muted mt-4 text-center text-[12.5px]">
                    Didn't receive the code?{" "}
                    <button onClick={handleResendOtp} className="font-medium" style={{ color: "rgb(var(--hudby-accent-rgb))" }}>
                      Resend
                    </button>
                  </p>
                </>
              )}

              {/* FORGOT */}
              {mode === "forgot" && (
                <>
                  {error && <ErrorBanner text={error} />}
                  {info && (
                    <div className="mb-4 rounded-lg border p-3 text-[12.5px]" style={{
                      borderColor: "rgba(var(--hudby-success-rgb),0.3)",
                      background: "rgba(var(--hudby-success-rgb),0.06)",
                      color: "rgb(var(--hudby-success-rgb))",
                    }}>
                      {info}
                    </div>
                  )}
                  <form onSubmit={handleForgot} className="space-y-3.5">
                    <FormField icon={Mail} type="email" placeholder="you@example.com" value={email} onChange={setEmail} autoFocus required />
                    <SubmitButton loading={loading} label="Send reset link" />
                  </form>
                  <button onClick={() => switchMode("login")} className="hudby-muted hover:hudby-text mt-4 flex w-full items-center justify-center gap-1 text-[12.5px] transition-colors">
                    <ChevronLeft size={14} /> Back to login
                  </button>
                </>
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </motion.div>
    </div>
  );
}

function TabSwitcher({ mode, onSwitch }) {
  return (
    <div className="hudby-switcher mb-5 w-full">
      {["login", "signup"].map((m) => {
        const active = mode === m;
        return (
          <button
            key={m}
            onClick={() => onSwitch(m)}
            className={`hudby-switcher-item relative flex-1 py-2 ${active ? "is-active" : ""}`}
          >
            {active && (
              <motion.span layoutId="auth-tab-pill" className="hudby-switcher-pill" transition={{ type: "spring", stiffness: 400, damping: 32 }} />
            )}
            <span className="relative">{m === "login" ? "Log in" : "Sign up"}</span>
          </button>
        );
      })}
    </div>
  );
}

function GoogleButton({ onClick, disabled }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className="hudby-border hudby-text flex w-full items-center justify-center gap-2.5 rounded-lg border py-2.5 text-[13.5px] font-medium transition-colors hover:bg-[rgba(var(--hudby-accent-rgb),0.05)] disabled:opacity-40 disabled:cursor-not-allowed"
    >
      <GoogleIcon className="h-4 w-4" />
      Continue with Google
    </button>
  );
}

function TermsCheckbox({ checked, onChange }) {
  return (
    <label className="mb-1 flex items-start gap-2 text-[11.5px] hudby-muted cursor-pointer">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 accent-[rgb(var(--hudby-accent-rgb))]" />
      <span>
        I agree to the{" "}
        <a href="/legal#terms" target="_blank" rel="noopener noreferrer" className="hover:underline" style={{ color: "rgb(var(--hudby-accent-rgb))" }}>Terms</a>,{" "}
        <a href="/legal#privacy" target="_blank" rel="noopener noreferrer" className="hover:underline" style={{ color: "rgb(var(--hudby-accent-rgb))" }}>Privacy Policy</a>, and{" "}
        <a href="/legal#cookies" target="_blank" rel="noopener noreferrer" className="hover:underline" style={{ color: "rgb(var(--hudby-accent-rgb))" }}>Cookie Policy</a>.
      </span>
    </label>
  );
}

function Divider() {
  return (
    <div className="relative my-5">
      <div className="absolute inset-0 flex items-center">
        <div className="w-full border-t" style={{ borderColor: "rgb(var(--hudby-border-rgb))" }} />
      </div>
      <div className="relative flex justify-center">
        <span className="hudby-muted px-3 text-[11px] uppercase tracking-wider" style={{ background: "rgb(var(--hudby-surface-rgb))" }}>or</span>
      </div>
    </div>
  );
}

function FormField({ icon: Icon, type, placeholder, value, onChange, autoFocus, required }) {
  return (
    <div className="relative">
      <Icon className="absolute left-3 top-1/2 -translate-y-1/2" size={16} style={{ color: "rgb(var(--hudby-muted-rgb))" }} />
      <input
        type={type}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoFocus={autoFocus}
        required={required}
        className="w-full rounded-lg border py-2.5 pl-10 pr-3 text-[14px] transition-colors focus:outline-none"
        style={{
          background: "rgb(var(--hudby-surface-2-rgb))",
          borderColor: "rgb(var(--hudby-border-rgb))",
          color: "rgb(var(--hudby-text-rgb))",
        }}
      />
    </div>
  );
}

function SubmitButton({ loading, label, onClick, disabled }) {
  return (
    <button
      type={onClick ? "button" : "submit"}
      onClick={onClick}
      disabled={loading || disabled}
      className="hudby-glass-btn mt-1 w-full py-2.5 text-[14px]"
    >
      {loading ? <><Loader2 size={16} className="animate-spin" /> Please wait...</> : <>{label} <ArrowRight size={15} className="group-hover:translate-x-0.5 transition-transform" /></>}
    </button>
  );
}

function ErrorBanner({ text }) {
  return (
    <div className="mb-4 rounded-lg border p-2.5 text-[12.5px]" style={{
      borderColor: "rgba(var(--hudby-danger-rgb),0.3)",
      background: "rgba(var(--hudby-danger-rgb),0.06)",
      color: "rgb(var(--hudby-danger-rgb))",
    }}>
      {text}
    </div>
  );
}