"use server";

import { redirect } from "next/navigation";
import { adminEmail } from "../../../lib/registration";
import { getOfficeClient } from "../../../lib/supabase-auth";

export async function requestSignIn(form) {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  if (email !== adminEmail) redirect("/admin?status=restricted");

  const supabase = await getOfficeClient(true);
  const site = process.env.OFFICE_SITE_URL;
  if (!supabase || !site) redirect("/admin?status=unavailable");
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: new URL("/admin/callback", site).href, shouldCreateUser: true },
  });
  redirect(error ? "/admin?status=email-error" : "/admin?status=sent");
}

export async function signOut() {
  const supabase = await getOfficeClient(true);
  await supabase?.auth.signOut({ scope: "local" });
  redirect("/admin");
}
