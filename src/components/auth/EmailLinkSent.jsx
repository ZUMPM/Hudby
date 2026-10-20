import { ArrowLeft, Loader2 } from "lucide-react";

export default function EmailLinkSent({ loading, onChangeEmail, onResend }) {
  return (
    <div>
      <p className="text-sm text-muted-foreground mb-6">
        Click the link in your email to confirm your address and sign in to Hudby. No code or password is needed.
      </p>
      <button className="hudby-glass-btn w-full h-12 font-medium" onClick={onResend} disabled={loading}>
        {loading ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Sending link...</> : "Resend confirmation link"}
      </button>
      <div className="mt-4 text-sm">
        <button onClick={onChangeEmail} disabled={loading} className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1">
          <ArrowLeft size={14} /> Change email
        </button>
      </div>
    </div>
  );
}