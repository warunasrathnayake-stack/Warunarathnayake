"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getOnlineOffice } from "../../../../lib/online-office";
import { reviewMode } from "../../../../lib/crm-review-mode.mjs";
import { ceyteqTestProfile, crmEnabled, sharedWarunaProfile } from "../../../../lib/whatsapp-config";
import { classTypes, contactImportRow, importLimit, leadStatuses } from "../../../../lib/crm-contacts.mjs";

const base = "/admin/whatsapp-crm";

export async function saveLead(formData) {
  const client = crmEnabled() ? await getOnlineOffice() : null;
  if (!client) redirect("/admin");

  const id = formData.get("id");
  if (typeof id !== "string" || !/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(id)) redirect(base);
  const path = base + "/" + id;
  const grade = formData.get("grade");
  const type = formData.get("classType");
  const status = formData.get("status");
  const followUp = formData.get("followUp");
  const remarks = formData.get("remarks");
  if (typeof grade !== "string" || !(grade === "" || /^(?:[6-9]|1[01])$/.test(grade)) || !Object.hasOwn(classTypes, type)
    || !Object.hasOwn(leadStatuses, status) || typeof followUp !== "string"
    || (followUp && !/^\d{4}-\d{2}-\d{2}$/.test(followUp)) || typeof remarks !== "string" || remarks.length > 1500) {
    redirect(path + "?result=invalid");
  }
  const { error, data } = await client.rpc("waruna_crm_edit_lead", {
    p_id: id, p_grade: grade ? Number(grade) : null, p_class_type: type,
    p_status: status, p_follow_up: followUp || null, p_remarks: remarks.trim() || null,
  });
  redirect(path + "?result=" + (error || !data ? "error" : "saved"));
}

export async function markRead(formData) {
  const client = crmEnabled() ? await getOnlineOffice() : null;
  if (!client) redirect("/admin");

  const id = formData.get("id");
  if (typeof id !== "string" || !/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(id)) redirect(base);
  const { data: lead } = await client.from("waruna_crm_leads")
    .select("contact_id").eq("id", id).maybeSingle();
  const seenAt = formData.get("seenAt");
  if (!lead || typeof seenAt !== "string" || seenAt.length > 40 || !Number.isFinite(Date.parse(seenAt))) redirect(base);
  const { error } = await client.rpc("waruna_crm_mark_read", {
    p_contact: lead.contact_id, p_seen_at: new Date(seenAt).toISOString(),
  });
  redirect(base + "/" + id + (error ? "?result=error" : ""));
}

export async function addClassLead(formData) {
  const client = crmEnabled() ? await getOnlineOffice() : null;
  if (!client) redirect("/admin");
  const id = formData.get("id");
  if (typeof id !== "string" || !/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(id)) redirect(base);
  const grade = formData.get("grade");
  const type = formData.get("classType");
  if (typeof grade !== "string" || !/^(?:[6-9]|1[01])$/.test(grade) || !type || type === "unknown" || !Object.hasOwn(classTypes, type)) {
    redirect(base + "/" + id + "?result=invalid");
  }
  const { error, data } = await client.rpc("waruna_crm_add_class_lead", {
    p_source_lead: id, p_grade: Number(grade), p_class_type: type,
  });
  redirect(base + "/" + (error || !data ? id + "?result=error" : data));
}

export async function recordConsent(formData) {
  const client = crmEnabled() ? await getOnlineOffice() : null;
  if (!client) redirect("/admin");
  const id = formData.get("id");
  if (typeof id !== "string" || !/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(id)) redirect(base);
  const path = base + "/" + id;
  const decision = formData.get("decision");
  const evidence = formData.get("evidence");
  if (!["opted_in", "opted_out"].includes(decision) || typeof evidence !== "string" || evidence.trim().length < 3 || evidence.length > 400) {
    redirect(path + "?result=invalid");
  }
  const { error, data } = await client.rpc("waruna_crm_record_consent", {
    p_lead: id, p_decision: decision, p_evidence: evidence.trim(),
  });
  redirect(path + "?result=" + (error || !data ? "error" : "saved"));
}

export async function importContacts(rows) {
  if (ceyteqTestProfile()) return { error: "Imports are disabled in the CEYTEQ test environment." };
  const client = crmEnabled() ? await getOnlineOffice() : null;
  if (!client) return { error: "Sign in to the office to import contacts." };
  if (!Array.isArray(rows) || rows.length < 1 || rows.length > importLimit) return { error: "Invalid number of rows." };
  const records = rows.map((row) => {
    if (!row || typeof row.phone !== "string") return { error: "Invalid contact." };
    return contactImportRow(row.phone, row.display_name, row.grade, row.class_type);
  });
  if (records.some((row) => row.error)) return { error: "One or more contacts could not be validated." };
  if (reviewMode() && records.some(({ record }) => !/^\+947700009[0-9]{2}$/.test(record.phone)
      || (record.display_name && !/^Preview [A-Za-z ]{1,45}$/.test(record.display_name)))) {
    return { error: "Use the synthetic preview sample. Preview imports accept only numbers +94 77 000 0900–0999 and names beginning with Preview." };
  }
  const { error, data } = await client.rpc("waruna_crm_import_contacts", { p_rows: records.map((row) => row.record) });
  if (error) return { error: "The import could not be saved. No rows were added." };
  revalidatePath(base + "/import");
  return { added: data };
}

export async function testConnection() {
  if (reviewMode() || ceyteqTestProfile() || sharedWarunaProfile()) redirect(base + "/settings");
  const client = crmEnabled() ? await getOnlineOffice() : null;
  if (!client) redirect("/admin");
  const { WHATSAPP_PHONE_NUMBER_ID: numberId, WHATSAPP_ACCESS_TOKEN: token, META_GRAPH_API_VERSION: apiVersion = "v27.0" } = process.env;
  if (!/^\d{5,25}$/.test(numberId ?? "") || !token || !/^v\d{2}\.0$/.test(apiVersion)) {
    redirect(base + "?meta=pending");
  }
  let result;
  try {
    const response = await fetch("https://graph.facebook.com/" + apiVersion + "/" + numberId + "/whatsapp_business_profile", {
      headers: { Authorization: "Bearer " + token }, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(8000),
    });
    result = response.ok ? "accepted" : response.status === 401 || response.status === 403 ? "denied" : "error";
  } catch {
    result = "error";
  }
  redirect(base + "?meta=" + result);
}
