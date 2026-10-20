import { useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { safeReturnTo } from "@/lib/authReturnTo";
import { toast } from "@/components/ui/use-toast";

// This is the existing Site URL and allowed redirect origin in Supabase Auth.
const AUTH_SITE_URL = "https://project-z6dxc-1453443bcltd-5981s-projects.vercel.app/";

export default function useEmailLinkLogin() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const { isAuthenticated, user } = useAuth();
  const redirectStarted = useRef(false);
  const returnTo = safeReturnTo();

  useEffect(() => {
    if (!isAuthenticated || redirectStarted.current) return;
    redirectStarted.current = true;
    const finishSignIn = async () => {
      // Preserve the previous new-account affiliate attribution behavior.
      const created = user?.created_at;
      const isNew = created && Date.now() - new Date(created).getTime() < 120000;
      const referral = document.cookie.match(/(?:^|; )hudby_aff=([^;]+)/);
      if (isNew && referral) {
        try {
          await base44.functions.invoke("affiliatePortal", { action: "record_signup", code: referral[1] });
        } catch { /* Attribution must not block sign-in. */ }
      }
      window.location.replace(returnTo);
    };
    void finishSignIn();
  }, [isAuthenticated, user, returnTo]);

  const sendLink = async (isResend = false) => {
    setError("");
    setLoading(true);
    try {
      const redirect = new URL("login", AUTH_SITE_URL);
      redirect.searchParams.set("returnTo", returnTo);
      const { error: sendError } = await supabase.auth.signInWithOtp({
        email: email.trim(),
        options: { shouldCreateUser: true, emailRedirectTo: redirect.href },
      });
      if (sendError) throw sendError;
      setSent(true);
      if (isResend) toast({ title: "Link sent", description: "Check your email for a new confirmation link." });
    } catch (sendError) {
      setError(sendError.message || "Unable to send the confirmation link. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const changeEmail = () => { setSent(false); setError(""); };
  return { email, setEmail, sent, error, loading, sendLink, changeEmail };
}