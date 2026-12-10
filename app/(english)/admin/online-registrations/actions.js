"use server";

import { redirect } from "next/navigation";
import { grades, registrationStatuses, validInvite } from "../../../../lib/online-classes.mjs";
import { getOnlineOffice, onlineRegistrationEnabled, onlineFilters, onlineQueryParams, paymentLabels, uuidV4 } from "../../../../lib/online-office";

const pagePath = "/admin/online-registrations";

export async function updateOnlineStatus(form) {
  const changes = form.has("payment_status")
    ? { payment_status: form.get("payment_status") }
    : { status: form.get("status") };
  const filterKeys = ["q", "grade", "group", "status", "payment", "from", "to", "page"];
  const filters = onlineFilters(Object.fromEntries(filterKeys.map((key) => [key, form.get("filter_" + key)])));
  const next = new URLSearchParams(onlineQueryParams(filters));

  if (!onlineRegistrationEnabled()) redirect(pagePath);
  const supabase = await getOnlineOffice();
  if (!supabase) redirect("/admin");
  const id = form.get("id");
  const valid = "payment_status" in changes
    ? typeof changes.payment_status === "string" && Object.hasOwn(paymentLabels, changes.payment_status)
    : registrationStatuses.includes(changes.status);

  if (typeof id !== "string" || !uuidV4.test(id) || !valid) {
    next.set("notice", "error");
    redirect(pagePath + "?" + next);
  }
  const { data, error } = await supabase.from("online_class_registrations").update(changes).eq("id", id).select("id").maybeSingle();
  next.set("notice", error || !data ? "error" : "saved");
  redirect(pagePath + "?" + next);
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
