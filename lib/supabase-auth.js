import { reviewMode } from "./crm-review-mode.mjs";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

export async function getOfficeClient(writeCookies = false) {
  if (reviewMode()) return null;
  const { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } = process.env;
  if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) return null;
  const store = await cookies();
  return createServerClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    cookieOptions: { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production" },
    cookies: {
      getAll() { return store.getAll(); },
      setAll(values) {
        if (writeCookies) {
          for (const { name, value, options } of values) store.set(name, value, options);
        }
      },
    },
  });
}
