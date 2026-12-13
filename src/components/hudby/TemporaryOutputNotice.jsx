import { useEffect, useRef, useState } from "react";
import { AlertTriangle, Clock3 } from "lucide-react";
import "./TemporaryOutputNotice.css";

function formatCountdown(milliseconds) {
  const totalSeconds = Math.max(0, Math.floor(milliseconds / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (hours > 0) return `${hours}h ${minutes}m ${seconds}s`;
  if (minutes > 0) return `${minutes}m ${seconds}s`;
  return `${seconds}s`;
}

export default function TemporaryOutputNotice({ expiresAt, isBillingPending = false, isProviderHosted = false, onExpired, compact = false }) {
  const expiryMs = Date.parse(String(expiresAt || ""));
  const [now, setNow] = useState(Date.now());
  const notifiedRef = useRef(false);

  useEffect(() => {
    notifiedRef.current = false;
    if (!Number.isFinite(expiryMs)) return undefined;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [expiryMs]);

  useEffect(() => {
    if (
      Number.isFinite(expiryMs) &&
      now >= expiryMs &&
      !notifiedRef.current
    ) {
      notifiedRef.current = true;
      onExpired?.();
    }
  }, [expiryMs, now, isBillingPending, onExpired]);

  if (!Number.isFinite(expiryMs)) return null;

  const remaining = expiryMs - now;
  const expired = remaining <= 0;
  const state = expired ? "expired" : remaining <= 60 * 60 * 1000 ? "critical" : remaining <= 6 * 60 * 60 * 1000 ? "warning" : "normal";
  const Icon = state === "expired" ? AlertTriangle : Clock3;

  let title = isProviderHosted ? "Temporary provider-hosted image" : "Temporary output — automatically deleted after 24 hours.";
  let detail = isProviderHosted
    ? "This link expires at the provider's deadline. Download your result before it expires."
    : "Download your result before it expires.";
  let countdown = `${formatCountdown(remaining)} remaining`;

  if (state === "warning") {
    title = isProviderHosted ? "Your provider-hosted image is approaching expiry." : "Your output is approaching expiry.";
    detail = isProviderHosted ? "Download it soon; HUDBY cannot extend the provider link." : "Download your result soon to keep a copy.";
  } else if (state === "critical") {
    title = isProviderHosted ? "Your provider-hosted image expires in less than an hour." : "Your output expires in less than an hour.";
    detail = "Download your result now to avoid losing access.";
  } else if (state === "expired") {
    title = isProviderHosted ? "This provider-hosted image has expired." : "This output has expired.";
    detail = isBillingPending
      ? "The media has expired and cannot be recovered. Billing reconciliation remains available."
      : isProviderHosted
        ? "The provider link is no longer available and HUDBY cannot recover it."
        : "It is no longer available and HUDBY cannot recover it.";
    countdown = "Expired";
  }

  if (compact) return (
    <div className={`hudby-retention-notice hudby-retention-notice--compact is-${state}`} role="status" aria-live={state === "expired" ? "assertive" : "off"} title={title}>
      <Clock3 size={13} />
      <span>{countdown}</span>
    </div>
  );

  return (
    <div className={`hudby-retention-notice is-${state}`} role="status" aria-live={state === "expired" ? "assertive" : "off"}>
      <span className="hudby-retention-notice__icon"><Icon size={16} /></span>
      <div className="hudby-retention-notice__copy">
        <strong>{title}</strong>
        <span>{detail}</span>
      </div>
      <div className="hudby-retention-notice__countdown" aria-label={countdown}>
        <span>{countdown}</span>
      </div>
    </div>
  );
}
