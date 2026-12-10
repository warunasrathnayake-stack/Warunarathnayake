import { getOfficeClient } from "./supabase-auth";
import { adminEmail } from "./registration";
import { grades, registrationStatuses, campaignYear } from "./online-classes.mjs";

export const registrationColumns = "id,campaign_year,grade,class_group,student_name,student_phone,address,school,guardian_name,guardian_phone,secondary_phone,guardian_consent,consented_at,status,created_at,updated_at,registration_code";
export const uuidV4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function onlineRegistrationEnabled() {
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
  const supabase = await getOfficeClient();
  if (!supabase) return null;
  const { data, error } = await supabase.auth.getUser();
  const user = data?.user;
  const expectedEmail = (process.env.OFFICE_LOGIN_EMAIL ?? adminEmail).trim().toLowerCase();
  if (error || !user?.email_confirmed_at || user.is_anonymous || user.email?.toLowerCase() !== expectedEmail) return null;
  return supabase;
}

export function onlineFilters({ q, grade, group, status, page }) {
  const search = typeof q === "string" ? q.slice(0, 80).normalize("NFC")
    .replace(/[^\p{L}\p{M}\p{N} ]/gu, "").trim() : "";
  const selectedGrade = grades.find((value) => String(value) === grade);
  const selectedGroup = [1, 2].find((value) => String(value) === group);
  const selectedStatus = registrationStatuses.find((value) => value === status);
  const pageNumber = typeof page === "string" && /^\d{1,5}$/.test(page) ? Math.max(1, Number(page)) : 1;
  return { q: search, grade: selectedGrade, group: selectedGroup, status: selectedStatus, page: pageNumber };
}

export function queryOnlineRegistrations(supabase, filters, count = false) {
  let query = supabase.from("online_class_registrations")
    .select(registrationColumns, count ? { count: "exact" } : undefined).eq("campaign_year", campaignYear);
  if (filters.grade) query = query.eq("grade", filters.grade);
  if (filters.group) query = query.eq("class_group", filters.group);
  if (filters.status) query = query.eq("status", filters.status);
  if (filters.q) {
    let term = filters.q;
    if (/^(?:0|94)\d+$/.test(term)) term = term.replace(/^(?:0|94)/, "");
    query = query.or(["registration_code", "student_name", "guardian_name", "school", "guardian_phone", "student_phone", "secondary_phone"]
      .map((column) => column + ".ilike.%" + term + "%").join(","));
  }
  return query;
}

export function onlineQueryParams(filters) {
  const params = new URLSearchParams();
  for (const key of ["q", "grade", "group", "status", "page"]) {
    if (filters[key] && (key !== "page" || filters.page > 1)) params.set(key, String(filters[key]));
  }
  return params.toString();
}

export function csvCell(value) {
  let text = String(value ?? "");
  if (/^[\s\u200b\ufeff]*[=+\-@\t\r\n＝＋－＠]/u.test(text)) text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}
