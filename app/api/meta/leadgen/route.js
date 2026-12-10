import { authorizedLeadEvents,metaLeadConfig,processMetaLead } from "../../../../lib/meta-lead-ads.mjs";
import { readSignedEvent,verifyChallenge } from "../../../../lib/signed-meta-webhook.mjs";
import { getSupabase } from "../../../../lib/supabase-server";

export const runtime = "nodejs";
export const maxDuration = 30;

export async function GET(request) {
  const config = metaLeadConfig();
  return config ? verifyChallenge(request,config.verifyToken) : new Response(null,{ status:404 });
}

export async function POST(request) {
  const config = metaLeadConfig();
  if (!config) return new Response(null,{ status:404 });
  const { status,payload } = await readSignedEvent(request,config.appSecret);
  if (status) return new Response(null,{ status });
  const events = authorizedLeadEvents(payload,config);
  if (!events.length) return new Response(null,{ status:200 });
  const db = getSupabase();
  if (!db) return new Response(null,{ status:503 });
  const { error } = await db.rpc("waruna_crm_ingest_meta_events",{ p_events:events });
  if (error) return new Response(null,{ status:503 });
  const ids = events.slice(0,2).map((event) => event.provider_id);
  await Promise.all(ids.map((id) => processMetaLead(db,config,undefined,[id])));
  return new Response(null,{ status:200 });
}
