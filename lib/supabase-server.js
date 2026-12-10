import { reviewMode } from "./crm-review-mode.mjs";
import { createClient } from "@supabase/supabase-js";

export function getSupabase() {
  if (reviewMode()) return null;
  const { SUPABASE_URL, SUPABASE_SECRET_KEY } = process.env;
  if (!SUPABASE_URL || !SUPABASE_SECRET_KEY) return null;

  return createClient(SUPABASE_URL, SUPABASE_SECRET_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
