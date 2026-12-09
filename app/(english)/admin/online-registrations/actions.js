"use server";

import { redirect } from "next/navigation";
import { grades, registrationStatuses, validInvite } from "../../../../lib/online-classes.mjs";
import { getOnlineOffice, onlineRegistrationEnabled, uuidV4 } from "../../../../lib/online-office";

const pagePath = "/admin/online-registrations";

export async function updateOnlineStatus(form) {
  if (!onlineRegistrationEnabled()) redirect(pagePath);
  const supabase = await getOnlineOffice();
  if (!supabase) redirect("/admin");
  const id = form.get("id");
  const status = form.get("status");
  if (typeof id !== "string" || !uuidV4.test(id) || !registrationStatuses.includes(status)) redirect(pagePath + "?notice=error");
  const { data, error } = await supabase.from("online_class_registrations").update({ status }).eq("id", id).select("id").maybeSingle();
  redirect(pagePath + (error || !data ? "?notice=error" : "?notice=saved"));
}

export async function updateOnlineInvite(form) {
  if (!onlineRegistrationEnabled()) redirect(pagePath);
  const supabase = await getOnlineOffice();
  if (!supabase) redirect("/admin");
  const grade = grades.find((value) => String(value) === form.get("grade"));
  const invite = String(form.get("invite") ?? "").trim();
  if (!grade || !validInvite(invite)) redirect(pagePath + "?notice=invalid-invite");
  const { error } = await supabase.from("online_class_invites").upsert({ grade, invite_url: invite });
  redirect(pagePath + (error ? "?notice=error" : "?notice=saved"));
}
