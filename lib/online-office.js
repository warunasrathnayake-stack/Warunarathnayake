import { reviewMode } from "./crm-review-mode.mjs";
import { reviewSignedIn } from "./crm-review-auth";
import { getOfficeClient } from "./supabase-auth";
import { adminEmail } from "./registration";
import { registrationStatuses, campaignYear } from "./online-classes.mjs";
import { applyRegistrationDates, registrationFilters, registrationQueryParams, registrationSearchTerm } from "./office-filters.mjs";

export const registrationColumns = "id,campaign_year,grade,class_group,student_name,student_phone,address,school,guardian_name,guardian_phone,secondary_phone,guardian_consent,consented_at,status,created_at,updated_at,registration_code,payment_status";
export const paymentLabels = Object.freeze({ not_recorded: "Not recorded", unpaid: "Unpaid", paid: "Paid", waived: "Waived" });
export const uuidV4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function onlineRegistrationEnabled() {
  if (reviewMode()) return false;
  if (process.env.ONLINE_REGISTRATION_ENABLED !== "true" || !process.env.SUPABASE_URL) return false;
  try {
    const host = new URL(process.env.SUPABASE_URL).hostname;
    return process.env.VERCEL_ENV !== "preview" || host !== "ftuuejtwsnuqfhanhxpu.supabase.co";
  } catch {
    return false;
  }
}

export function configuredInvites() {
  try {
    return JSON.parse(process.env.ONLINE_WHATSAPP_INVITES || "{}") ?? {};
  } catch {
    return {};
  }
}

export async function getOnlineOffice() {
  if (reviewMode()) {
    if (!await reviewSignedIn()) return null;
    const { reviewOfficeClient } = await import("./crm-review-db");
    return reviewOfficeClient;
  }
  const supabase = await getOfficeClient();
  if (!supabase) return null;
  const { data, error } = await supabase.auth.getUser();
  const user = data?.user;
  const expectedEmail = (process.env.OFFICE_LOGIN_EMAIL ?? adminEmail).trim().toLowerCase();
  if (error || !user?.email_confirmed_at || user.is_anonymous || user.email?.toLowerCase() !== expectedEmail) return null;
  return supabase;
}

export function onlineFilters(params) {
  return {
    ...registrationFilters(params),
    group: [1, 2].find((value) => String(value) === params.group),
    status: registrationStatuses.find((value) => value === params.status),
    payment: typeof params.payment === "string" && Object.hasOwn(paymentLabels, params.payment) ? params.payment : undefined,
  };
}

export function queryOnlineRegistrations(supabase, filters, count = false) {
  let query = supabase.from("online_class_registrations")
    .select(registrationColumns, count ? { count: "exact" } : undefined).eq("campaign_year", campaignYear);
  if (filters.grade) query = query.eq("grade", filters.grade);
  if (filters.group) query = query.eq("class_group", filters.group);
  if (filters.status) query = query.eq("status", filters.status);
  if (filters.payment) query = query.eq("payment_status", filters.payment);
  query = applyRegistrationDates(query, "created_at", filters);
  if (filters.q) {
    const term = registrationSearchTerm(filters.q);
    query = query.or(["registration_code", "student_name", "guardian_name", "school", "guardian_phone", "student_phone", "secondary_phone"]
      .map((column) => column + ".ilike.%" + term + "%").join(","));
  }
  return query;
}

export const onlineQueryParams = registrationQueryParams;

export function csvCell(value) {
  let text = String(value ?? "");
  if (/^[\s\u200b\ufeff]*[=+\-@\t\r\n＝＋－＠]/u.test(text)) text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}
