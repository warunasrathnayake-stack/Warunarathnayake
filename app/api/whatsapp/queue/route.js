import { reviewMode } from "../../../../lib/crm-review-mode.mjs";
import { getSupabase } from "../../../../lib/supabase-server";
import { ceyteqTestProfile, crmEnabled, sharedWarunaProfile } from "../../../../lib/whatsapp-config";
import { cloudConfig, dispatchOne } from "../../../../lib/whatsapp-cloud.mjs";
import { sameSecret } from "../../../../lib/whatsapp-crm.mjs";

export const runtime = "nodejs";
export async function POST(request) {
  if (reviewMode() || ceyteqTestProfile() || sharedWarunaProfile() || !crmEnabled() || !process.env.CRON_SECRET) return new Response(null, { status: 404 });
  if (!sameSecret("Bearer " + process.env.CRON_SECRET, request.headers.get("authorization"))) {
    return new Response(null, { status: 403 });
  }
  const db = getSupabase();
  if (!db) return new Response(null, { status: 503 });
  const status = await dispatchOne(db, cloudConfig());
  return Response.json({ status }, { headers: { "Cache-Control": "no-store" } });
}

export const GET = POST;
