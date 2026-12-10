"use server";

import { redirect } from "next/navigation";
import { getOnlineOffice } from "../../../../../lib/online-office";
import { getSupabase } from "../../../../../lib/supabase-server";
import { metaLeadConfig, processMetaLead } from "../../../../../lib/meta-lead-ads.mjs";
import { ceyteqTestProfile,crmEnabled } from "../../../../../lib/whatsapp-config";

const path = "/admin/whatsapp-crm/meta-leads";

async function office() {
  const client = crmEnabled() && !ceyteqTestProfile() ? await getOnlineOffice() : null;
  if (!client) redirect("/admin");
  return client;
}

export async function processQueue() {
  await office();
  const config = metaLeadConfig();
  const db = getSupabase();
  if (!db || !config) redirect(path+"?result=disabled");
  const result = await processMetaLead(db,config);
  redirect(path+"?result="+result);
}

export async function acknowledge(form) {
  const client = await office();
  const digest = form.get("review");
  if (typeof digest !== "string" || !/^[a-f0-9]{64}$/.test(digest)) redirect(path+"?result=review-error");
  const { error,data } = await client.rpc("waruna_crm_ack_review",{ p_digest:digest });
  redirect(path+"?result="+(error || !data ? "review-error" : "acknowledged"));
}

export async function requeue(form) {
  const client = await office();
  const id = form.get("leadId");
  if (typeof id !== "string" || !/^\d{5,30}$/.test(id) || !metaLeadConfig()) redirect(path+"?result=disabled");
  const { data,error } = await client.rpc("waruna_crm_requeue_meta_lead",{ p_id:id });
  redirect(path+"?result="+(error || !data ? "database-error" : "requeued"));
}
