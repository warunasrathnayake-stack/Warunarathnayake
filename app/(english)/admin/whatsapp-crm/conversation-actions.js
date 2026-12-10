"use server";

import { redirect } from "next/navigation";
import { getOnlineOffice } from "../../../../lib/online-office";
import { crmEnabled, sharedWarunaProfile, whatsappConfig } from "../../../../lib/whatsapp-config";

const base = "/admin/whatsapp-crm";
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

async function office(form) {
  const db = crmEnabled() && sharedWarunaProfile() ? await getOnlineOffice() : null;
  if (!db) redirect("/admin");
  const lead = form.get("lead");
  if (typeof lead !== "string" || !uuid.test(lead)) redirect(base);
  return { db,lead,path:base+"/"+lead };
}

export async function assignConversation(form) {
  const { db,lead,path } = await office(form);
  const anchor = form.get("anchor");
  if (form.get("confirmed") !== "on" || typeof anchor !== "string" || !/^wamid\.[a-z0-9_+/=.-]{1,512}$/i.test(anchor)) {
    redirect(path+"?message=assignment-invalid");
  }
  const config = whatsappConfig();
  const { data,error } = await db.rpc("waruna_crm_assign_conversation",{
    p_lead:lead,p_anchor:anchor,p_phone_id:config.phoneNumberId,p_ads:[...config.warunaAdIds],
  });
  redirect(path+"?message="+(data && !error ? "assigned" : "assignment-invalid"));
}

export async function revokeConversation(form) {
  const { db,path } = await office(form);
  const id = form.get("assignment");
  if (typeof id !== "string" || !uuid.test(id)) redirect(path+"?message=assignment-invalid");
  const { data,error } = await db.rpc("waruna_crm_revoke_conversation",{ p_id:id });
  redirect(path+"?message="+(data && !error ? "assignment-revoked" : "assignment-invalid"));
}
