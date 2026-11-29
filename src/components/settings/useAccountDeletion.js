import { useState } from "react";
import { base44 } from "@/api/base44Client";

export default function useAccountDeletion() {
  const [showConfirm, setShowConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [done, setDone] = useState(false);
  const [checkingSubs, setCheckingSubs] = useState(false);
  const [subscriptions, setSubscriptions] = useState(null);
  const [subscriptionCheckFailed, setSubscriptionCheckFailed] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [error, setError] = useState(null);
  const openConfirm = async () => {
    setShowConfirm(true);
    setConfirmText("");
    setError(null);
    setSubscriptionCheckFailed(false);
    setSubscriptions(null);
    setCheckingSubs(true);
    try {
      const res = await base44.functions.invoke("adminAction", { action: "self_check_subscriptions" });
      setSubscriptions(res.data || { has_active_subscriptions: false, subscriptions: [] });
    } catch {
      setSubscriptions(null);
      setSubscriptionCheckFailed(true);
    } finally { setCheckingSubs(false); }
  };
  const handleDelete = async () => {
    if (confirmText !== "DELETE") return;
    setDeleting(true);
    setError(null);
    try {
      await base44.functions.invoke("adminAction", { action: "self_delete_data" });
      setDone(true);
      setTimeout(() => {
        base44.auth.logout();
        window.location.href = "/";
      }, 2000);
    } catch (e) {
      setError(e?.response?.data?.error || e?.message || "Failed to delete account");
      setDeleting(false);
    }
  };
  const cancel = () => { setShowConfirm(false); setConfirmText(""); setSubscriptions(null); setSubscriptionCheckFailed(false); };
  return { showConfirm, deleting, done, checkingSubs, subscriptions, subscriptionCheckFailed, retrySubscriptionCheck: openConfirm, confirmText, setConfirmText, error, openConfirm, handleDelete, cancel, canDelete: confirmText === "DELETE" && !checkingSubs && !subscriptionCheckFailed && !subscriptions?.has_active_subscriptions };
}