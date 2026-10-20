import { base44 } from "@/api/base44Client";

// Use the same session for email links, existing data calls, and logout.
export const supabase = base44.supabase;