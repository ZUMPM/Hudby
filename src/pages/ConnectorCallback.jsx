import { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import CallbackResultCard from "@/components/connectors/CallbackResultCard";

// Finishes a connector sign-in when the provider sends the user back to /connectors?code=…&state=….
// It renders before the login gate, so it also works in a new tab or a browser without a Hudby session.
let pendingCall = null; // shared across remounts so the one-time code is only spent once

function completeSignIn() {
  if (!pendingCall) {
    const p = new URLSearchParams(window.location.search);
    pendingCall = base44.functions
      .invoke("mcpCallback", { code: p.get("code"), state: p.get("state"), error: p.get("error"), error_description: p.get("error_description") })
      .then((res) => res.data || {})
      .catch((e) => ({ error: e?.response?.data?.error || e?.message }));
  }
  return pendingCall;
}

export default function ConnectorCallback() {
  const [result, setResult] = useState({ status: "processing" });

  useEffect(() => {
    completeSignIn().then((d) => {
      const returnTo = sessionStorage.getItem("oauth_return_to");
      sessionStorage.removeItem("oauth_return_to");
      if (!d.success) {
        setResult({ status: "error", message: d.error || "The sign-in didn't complete." });
        return;
      }
      setResult({ status: "success", message: `${d.provider_name} connected with ${d.tools_discovered} tools.`, inTab: !returnTo });
      try { window.opener?.postMessage({ type: "hudby:connector-connected" }, "*"); } catch { /* opener gone */ }
      setTimeout(() => (returnTo ? window.location.replace(returnTo) : window.close()), 1200);
    });
  }, []);

  return (
    <div className="hudby-bg flex min-h-screen items-center justify-center p-6">
      <CallbackResultCard result={result} />
    </div>
  );
}