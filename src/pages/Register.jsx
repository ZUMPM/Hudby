import { Navigate } from "react-router-dom";
import { safeReturnTo } from "@/lib/authReturnTo";

// Passwordless login auto-creates accounts, so the separate register page is
// no longer needed. Redirect to /login (preserving returnTo) where the email
// OTP flow handles both new and existing users.
export default function Register() {
  const returnTo = safeReturnTo();
  const loginPath = "/login" + (returnTo !== "/" ? "?returnTo=" + encodeURIComponent(returnTo) : "");
  return <Navigate to={loginPath} replace />;
}