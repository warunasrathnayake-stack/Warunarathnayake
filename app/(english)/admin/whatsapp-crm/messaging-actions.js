"use server";

import { redirect } from "next/navigation";
import { getOnlineOffice, configuredInvites } from "../../../../lib/online-office";
import { getSupabase } from "../../../../lib/supabase-server";
import { ceyteqTestProfile, crmEnabled, sharedWarunaProfile } from "../../../../lib/whatsapp-config";
import { approvedTemplates, cloudConfig, diagnostics, dispatchOne, graph, registrationTemplates, senderStatus } from "../../../../lib/whatsapp-cloud.mjs";
import { validInvite, validRegistrationCode } from "../../../../lib/online-classes.mjs";

const base = "/admin/whatsapp-crm";
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

async function office() {
  const client = crmEnabled() ? await getOnlineOffice() : null;
  if (!client) redirect("/admin");
  return client;
}

async function checkedLead(client, form) {
  const id = form.get("lead");
  if (typeof id !== "string" || !uuid.test(id)) redirect(base);
  const { data } = await client.from("waruna_crm_leads")
    .select("id,grade,status,online_registration_id,contact:waruna_crm_contacts(phone,last_inbound_at)").eq("id", id).maybeSingle();
  if (!data?.contact) redirect(base);
  return data;
}

function resultPath(lead, result) {
  redirect(base + "/" + lead.id + "?message=" + result);
}

async function sendQueued(id, config) {
  const db = getSupabase();
  return db ? dispatchOne(db, config, undefined, id) : "database-error";
}

function fileKind(type, bytes) {
  const text = new TextDecoder().decode(bytes.subarray(0, 5));
  if (type === "application/pdf" && text === "%PDF-") return "document";
  if (type === "image/jpeg" && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return "image";
  if (type === "image/png" && bytes[0] === 137 && text.slice(1,4) === "PNG" && bytes[4] === 13) return "image";
  return null;
}

export async function compose(form) {
  const client = await office();
  const lead = await checkedLead(client, form);
  const id = form.get("request");
  if (typeof id !== "string" || !uuid.test(id)) resultPath(lead, "invalid");
  const config = cloudConfig();
  if (!config?.sending || !config.sender || (!config.production && lead.contact.phone !== config.testRecipient)) resultPath(lead, "disabled");
  const selection = form.get("template");
  const file = form.get("media");
  const body = String(form.get("body") ?? "").trim();
  let kind = "text";
  let payload = { body };
  if (typeof selection === "string" && selection) {
    const templates = await approvedTemplates(config);
    const picked = templates?.find((template) => template.id === selection);
    if (!picked || (file instanceof File && file.size) || body) resultPath(lead, "invalid");
    kind = "template";
    payload = { name: picked.name, language: picked.language };
  } else if (file instanceof File && file.size) {
    if (!lead.contact.last_inbound_at || Date.now() - Date.parse(lead.contact.last_inbound_at) >= 86400000 ||
        file.size > 768 * 1024 || body.length > 1024) resultPath(lead, "invalid");
    kind = fileKind(file.type, new Uint8Array(await file.slice(0, 8).arrayBuffer()));
    if (!kind) resultPath(lead, "invalid");
    const sender = await senderStatus(config);
    if (!sender.matches || !sender.verified) resultPath(lead, "sender-unverified");
    const upload = new FormData();
    upload.append("messaging_product", "whatsapp");
    upload.append("file", file, file.name.replace(/[^a-z0-9._-]/gi, "_").slice(0,120) || "attachment");
    const response = await graph(config, config.phoneId + "/media", { method: "POST", body: upload });
    if (!response.ok || !/^\d{5,30}$/.test(response.data?.id ?? "")) resultPath(lead, "upload-failed");
    payload = { id: response.data.id, filename: "attachment.pdf", caption: body };
  } else if (!body || body.length > 4096) {
    resultPath(lead, "invalid");
  }
  await enqueueAndSend(client, lead, config, id, kind, payload);
}

async function enqueueAndSend(client, lead, config, id, kind, payload) {
  const { data, error } = await client.rpc("waruna_crm_enqueue", {
    p_id: id, p_lead: lead.id, p_kind: kind, p_payload: payload,
  });
  if (error) resultPath(lead, "database-error");
  if (!data) resultPath(lead, "consent-or-window");
  resultPath(lead, await sendQueued(id, config));
}

export async function sendGroupInvite(form) {
  const client = await office();
  const lead = await checkedLead(client, form);
  const id = form.get("request");
  if (!lead.online_registration_id || typeof id !== "string" || !uuid.test(id)) resultPath(lead, "invalid");
  const { data: linked } = await client.from("online_class_registrations").select("grade,status")
    .eq("id", lead.online_registration_id).maybeSingle();
  if (!linked || linked.status === "cancelled" || linked.grade !== lead.grade) resultPath(lead, "invalid");
  const { data: saved, error } = await client.from("online_class_invites").select("invite_url").eq("grade", lead.grade).maybeSingle();
  const invite = saved?.invite_url ?? configuredInvites()[lead.grade];
  if (error || !validInvite(invite)) resultPath(lead, "invalid");
  const config = cloudConfig();
  if (!config?.production || config.shared || !config.sending) resultPath(lead, "disabled");
  await enqueueAndSend(client, lead, config, id, "text", { body: "වරුණ රත්නායක • Grade " + lead.grade + " WhatsApp group invitation\n" + invite });
}

export async function linkOnline(form) {
  const client = await office();
  const lead = await checkedLead(client, form);
  const code = String(form.get("code") ?? "").trim().toUpperCase();
  if (form.get("verified") !== "on" || !validRegistrationCode(code)) resultPath(lead, "invalid");
  const { data, error } = await client.rpc("waruna_crm_link_online", { p_lead: lead.id, p_code: code });
  resultPath(lead, data && !error ? "linked" : "link-rejected");
}

export async function flagTest(form) {
  const client = await office();
  const lead = await checkedLead(client, form);
  const { error } = await client.rpc("waruna_crm_flag_test", { p_lead: lead.id, p_test: form.get("test") === "on" });
  resultPath(lead, error ? "database-error" : "updated");
}

export async function enqueueCampaign(form) {
  const client = await office();
  if (ceyteqTestProfile() || sharedWarunaProfile()) redirect(base);
  const config = cloudConfig();
  const grade = Number(form.get("grade"));
  const count = Number(form.get("count"));
  const id = form.get("request");
  if (form.get("approve") !== "on" || !Number.isInteger(grade) || grade < 6 || grade > 11 ||
      !Number.isInteger(count) || count < 1 || count > 300 || typeof id !== "string" || !uuid.test(id)) {
    redirect(base + "/campaigns?state=invalid");
  }
  if (!config?.registrationCampaigns) redirect(base + "/campaigns?state=disabled");
  const chosen = (await registrationTemplates(config))?.find((template) => template.id === form.get("template"));
  if (!chosen) redirect(base + "/campaigns?state=template");
  const { data, error } = await client.rpc("waruna_crm_enqueue_campaign", {
    p_id: id, p_grade: grade, p_name: chosen.name, p_language: chosen.language, p_expected: count,
  });
  redirect(base + "/campaigns?state=" + (error ? "error" : data < 0 ? "changed" : "queued"));
}

export async function processQueue(form) {
  await office();
  const config = cloudConfig();
  if (form.get("approve") !== "on" || !config?.registrationCampaigns) redirect(base + "/campaigns?state=disabled");
  const outcome = await sendQueued(null, config);
  redirect(base + "/campaigns?state=" + outcome);
}

export async function checkConnection() {
  const client = await office();
  const config = cloudConfig();
  if (config) {
    const status = await diagnostics(config);
    const { error } = await client.rpc("waruna_crm_connection_check", {
      p_verified: Boolean(status.phone.verified && status.phone.matches && status.linked),
      p_subscribed: status.subscribed,
      p_code: status.phone.code ?? status.accountCode,
    });
    if (error) redirect(base + "/settings?check=unavailable");
  }
  redirect(base + "/settings");
}

export async function cancelCampaign(form) {
  const client = await office();
  const id = form.get("campaign");
  if (typeof id !== "string" || !uuid.test(id)) redirect(base + "/campaigns?state=invalid");
  const { error } = await client.rpc("waruna_crm_cancel_campaign", { p_id:id });
  redirect(base + "/campaigns?state=" + (error ? "error" : "campaign-cancelled"));
}
