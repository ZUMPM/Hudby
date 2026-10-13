import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import HudbyLogo from "@/components/hudby/HudbyLogo";

// Resolves a short affiliate link (/r/<code>) and redirects to the stored Whop link.
export default function AffiliateRedirect() {
  const { code } = useParams();
  const [error, setError] = useState("");

  useEffect(() => {
    (async () => {
      let res;
      try {
        res = await base44.functions.invoke("affiliatePortal", { action: "resolve_link", code });
      } catch (e) {
        setError(e?.response?.data?.error || e?.message || "This link is no longer available.");
        return;
      }
      if (res.data?.error || !res.data?.whop_url) {
        setError(res.data?.error || "This link is no longer available.");
        return;
      }
      document.cookie = `hudby_aff=${code}; max-age=2592000; path=/; samesite=lax`;
      window.location.replace(res.data.whop_url);
    })();
  }, [code]);

  return (
    <div className="hudby-bg flex h-screen flex-col items-center justify-center gap-4">
      <div className="drop-shadow-[0_0_20px_rgba(139,92,246,0.4)]">
        <HudbyLogo size={48} glow />
      </div>
      {!error ? (
        <p className="hudby-muted text-[13px]">Redirecting to your destination…</p>
      ) : (
        <p className="text-[13px]" style={{ color: "rgb(var(--hudby-danger-rgb))" }}>{error}</p>
      )}
    </div>
  );
}