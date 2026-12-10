"use server";

import { redirect } from "next/navigation";
import { reviewMode } from "../../../lib/crm-review-mode.mjs";
import { signInReview,signOutReview } from "../../../lib/crm-review-auth";
import { adminEmail } from "../../../lib/registration";
import { getOfficeClient } from "../../../lib/supabase-auth";

export async function signIn(form) {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const password = String(form.get("password") ?? "");
  if (reviewMode()) {
    const signedIn = password.length <= 128 && await signInReview(email,password);
    redirect(signedIn ? "/admin/whatsapp-crm" : "/admin?status=invalid");
  }
  const officeEmail = process.env.OFFICE_LOGIN_EMAIL ?? adminEmail;
  // Credentials are validated by Supabase Auth. The password-length minimum only
  // applies when this app sets a new password via its own setup flow; passwords
  // provisioned through the Supabase Admin API may be shorter, so no length
  // gate is applied at sign-in. The 72-byte guard is kept because longer
  // passwords cannot authenticate with the auth backend's hashing.
  if (email !== officeEmail || new TextEncoder().encode(password).length > 72) {
    redirect("/admin?status=invalid");
  }

  const supabase = await getOfficeClient(true);
  if (!supabase) redirect("/admin?status=unavailable");
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  redirect(error ? "/admin?status=invalid" : "/admin");
}

export async function signOut() {
  if (reviewMode()) {
    await signOutReview();
    redirect("/admin");
  }
  const supabase = await getOfficeClient(true);
  await supabase?.auth.signOut({ scope: "local" });
  redirect("/admin");
}
