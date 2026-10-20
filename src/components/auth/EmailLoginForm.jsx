import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Mail, Loader2 } from "lucide-react";

export default function EmailLoginForm({ email, onEmailChange, loading, onSubmit }) {
  const [termsAccepted, setTermsAccepted] = useState(false);
  return (
    <form onSubmit={(event) => { event.preventDefault(); onSubmit(); }} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="email">Email</Label>
        <div className="relative">
          <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" aria-hidden="true" />
          <Input id="email" type="email" autoComplete="email" autoFocus placeholder="you@example.com"
            value={email} onChange={(event) => onEmailChange(event.target.value)}
            className="pl-10 h-12" required disabled={loading} />
        </div>
      </div>
      <label className="flex items-start gap-2 text-[12px] text-muted-foreground cursor-pointer">
        <input type="checkbox" checked={termsAccepted} onChange={(event) => setTermsAccepted(event.target.checked)} className="mt-0.5" disabled={loading} required />
        <span>
          I agree to the{" "}
          <a href="/legal#terms" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">Terms</a>,{" "}
          <a href="/legal#privacy" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">Privacy Policy</a>, and{" "}
          <a href="/legal#cookies" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">Cookie Policy</a>.
        </span>
      </label>
      <button type="submit" className="hudby-glass-btn w-full h-12 font-medium" disabled={loading || !termsAccepted || !email}>
        {loading ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Sending link...</> : "Send confirmation link"}
      </button>
    </form>
  );
}