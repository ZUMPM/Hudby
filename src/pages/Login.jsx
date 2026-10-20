import { Mail } from "lucide-react";
import AuthLayout from "@/components/AuthLayout";
import EmailLoginForm from "@/components/auth/EmailLoginForm";
import EmailLinkSent from "@/components/auth/EmailLinkSent";
import useEmailLinkLogin from "@/components/auth/useEmailLinkLogin";

export default function Login() {
  const { email, setEmail, sent, error, loading, sendLink, changeEmail } = useEmailLinkLogin();
  return (
    <AuthLayout icon={Mail}
      title={sent ? "Confirm your email address" : "Welcome"}
      subtitle={sent ? `We sent a confirmation link to ${email.trim()}` : "Sign in or create your account with email"}
      footer={!sent && <span className="text-muted-foreground">New here? Your account is created automatically on first sign-in.</span>}>
      {error && <div role="alert" className="mb-4 p-3 rounded-lg bg-destructive/10 text-destructive text-sm">{error}</div>}
      {sent
        ? <EmailLinkSent loading={loading} onChangeEmail={changeEmail} onResend={() => sendLink(true)} />
        : <EmailLoginForm email={email} onEmailChange={setEmail} loading={loading} onSubmit={() => sendLink()} />}
    </AuthLayout>
  );
}