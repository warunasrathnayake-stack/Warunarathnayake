"use server";

import { redirect } from "next/navigation";
import { adminEmail } from "../../../lib/registration";
import { getOfficeClient } from "../../../lib/supabase-auth";

export async function signIn(form) {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const password = String(form.get("password") ?? "");
  const officeEmail = process.env.OFFICE_LOGIN_EMAIL ?? adminEmail;
  if (email !== officeEmail || password.length < 14 || new TextEncoder().encode(password).length > 72) {
    redirect("/admin?status=invalid");
  }

  const supabase = await getOfficeClient(true);
  if (!supabase) redirect("/admin?status=unavailable");
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  redirect(error ? "/admin?status=invalid" : "/admin");
}

export async function signOut() {
  const supabase = await getOfficeClient(true);
  await supabase?.auth.signOut({ scope: "local" });
  redirect("/admin");
}
