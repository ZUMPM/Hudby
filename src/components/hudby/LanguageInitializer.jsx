import { useEffect } from "react";
import { initI18n } from "@/lib/i18n";

// AppShell mounts only after sign-in has completed, so translation requests
// never run against an unfinished session. Reconnect on preview refreshes.
export default function LanguageInitializer() {
  useEffect(() => initI18n(), []);
  return null;
}