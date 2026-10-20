// Direct Supabase client for the passwordless email login flow.
// Shares the same project + localStorage session key (sb-*-auth-token) as the
// base44-supabase shim, so a session installed here is picked up by AuthContext
// (appParams.token) on the next page load. We use this instead of the shim's
// sendLoginOtp() because that method is shouldCreateUser:false (existing users
// only); auto-creating new accounts needs shouldCreateUser:true.
import { createClient } from "@supabase/supabase-js";

export const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_ANON_KEY
);