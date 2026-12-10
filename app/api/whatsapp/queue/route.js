import { getSupabase } from "../../../../lib/supabase-server";
import { ceyteqTestProfile, crmEnabled, sharedWarunaProfile } from "../../../../lib/whatsapp-config";
import { cloudConfig, dispatchOne } from "../../../../lib/whatsapp-cloud.mjs";
import { sameSecret } from "../../../../lib/whatsapp-crm.mjs";

export const runtime = "nodejs";
export const maxDuration = 60;
export async function POST(request) {
  if (ceyteqTestProfile() || sharedWarunaProfile() || !crmEnabled() || process.env.WHATSAPP_QUEUE_WORKER_ENABLED !== "true" || !process.env.CRON_SECRET) return new Response(null, { status: 404 });
  if (!sameSecret("Bearer " + process.env.CRON_SECRET, request.headers.get("authorization"))) {
    return new Response(null, { status: 403 });
  }
  const db = getSupabase();
  if (!db) return new Response(null, { status: 503 });
  const config = cloudConfig();
  const started = Date.now();
  const outcomes = [];
  for (let count=0;count<3 && Date.now()-started<20000;count+=1) {
    const status = await dispatchOne(db,config);
    outcomes.push(status);
    if (!["accepted","cancelled","paused"].includes(status)) break;
  }
  return Response.json({ outcomes }, { headers: { "Cache-Control": "no-store" } });
}

export const GET = POST;
