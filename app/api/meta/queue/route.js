import { getSupabase } from "../../../../lib/supabase-server";
import { metaLeadConfig,processMetaLead } from "../../../../lib/meta-lead-ads.mjs";
import { sameSecret } from "../../../../lib/whatsapp-crm.mjs";

export const runtime = "nodejs";
export const maxDuration = 30;

export async function POST(request) {
  const config = metaLeadConfig();
  if (!config || !process.env.CRON_SECRET) return new Response(null,{ status:404 });
  if (!sameSecret("Bearer "+process.env.CRON_SECRET,request.headers.get("authorization"))) return new Response(null,{ status:403 });
  const db = getSupabase();
  if (!db) return new Response(null,{ status:503 });
  const outcomes = await Promise.all(Array.from({length:3},() => processMetaLead(db,config)));
  return Response.json({ outcomes },{ headers:{ "Cache-Control":"no-store" } });
}

export const GET = POST;
