import { createHmac } from "node:crypto";
import { crmEnabled, whatsappConfig } from "../../../../lib/whatsapp-config";
import { deliveryEvents, inboundMessages } from "../../../../lib/whatsapp-crm.mjs";
import { readSignedEvent, verifyChallenge } from "../../../../lib/signed-meta-webhook.mjs";
import { getSupabase } from "../../../../lib/supabase-server";

export const runtime = "nodejs";

export async function GET(request) {
  return crmEnabled() ? verifyChallenge(request,whatsappConfig().verifyToken) : new Response(null,{ status:404 });
}

export async function POST(request) {
  if (!crmEnabled()) return new Response(null,{ status:404 });
  const config = whatsappConfig();
  if (!config.accountId || !config.phoneNumberId || !config.appSecret) return new Response(null,{ status:503 });
  const { status,payload } = await readSignedEvent(request,config.appSecret);
  if (status) return new Response(null,{ status });
  const messages = inboundMessages(payload,config);
  const { statuses,media } = deliveryEvents(payload,config);
  const ids = new Set(messages.map((message) => message.provider_id));
  const attached = media.filter((item) => ids.has(item.provider_id));
  const unresolved = config.warunaAdIds
    ? inboundMessages(payload,{ ...config,warunaAdIds:null,identifiersOnly:true }).filter((message) => !ids.has(message.provider_id))
    : [];
  if (!messages.length && !statuses.length && !unresolved.length) return new Response(null,{ status:200 });
  const db = getSupabase();
  if (!db) return new Response(null,{ status:503 });
  let error;
  if (messages.length) ({ error } = await db.rpc("capture_waruna_whatsapp_messages",{ p_messages:messages }));
  const attribution = messages.filter((m) => m.referral_type==="ad" && (config.warunaAdIds || m.ctwa_clid)).map((m) => ({
    provider_id:m.provider_id,ctwa_clid:m.ctwa_clid,phone_number_id:config.phoneNumberId,
  }));
  if (!error && attribution.length) ({ error } = await db.rpc("waruna_crm_capture_ctwa",{ p_events:attribution }));
  if (!error && (statuses.length || attached.length)) ({ error } = await db.rpc("waruna_crm_delivery",{ p_events:statuses,p_media:attached }));
  if (!error && unresolved.length) {
    const digest = createHmac("sha256",config.appSecret).update("waruna-shared-review:")
      .update(JSON.stringify(unresolved.map((message) => message.provider_id).sort())).digest("hex");
    ({ error } = await db.rpc("waruna_crm_record_review_signal",{ p_digest:digest,p_count:unresolved.length }));
  }
  if (error) {
    console.error("WhatsApp webhook database write failed",{ code:error.code });
    return new Response(null,{ status:503 });
  }
  return new Response(null,{ status:200 });
}
