import { getOnlineOffice } from "../../../../lib/online-office";
import { crmEnabled } from "../../../../lib/whatsapp-config";

export async function GET(request) {
  const db = crmEnabled() ? await getOnlineOffice() : null;
  if (!db) return new Response(null,{ status:404 });
  const contact = new URL(request.url).searchParams.get("contact");
  if (contact && !/^[0-9a-f-]{36}$/i.test(contact)) return new Response(null,{ status:400 });
  let inbound = db.from("waruna_crm_messages").select("received_at");
  let outbound = db.from("waruna_crm_outbox").select("updated_at");
  let meta = db.from("waruna_crm_meta_lead_events").select("updated_at").eq("status","captured");
  if (contact) {
    inbound = inbound.eq("contact_id",contact);
    outbound = outbound.eq("contact_id",contact);
    meta = meta.eq("contact_id",contact);
  }
  const [a,b,c] = await Promise.all([
    inbound.order("received_at",{ ascending:false }).limit(1).maybeSingle(),
    outbound.order("updated_at",{ ascending:false }).limit(1).maybeSingle(),
    meta.order("updated_at",{ ascending:false }).limit(1).maybeSingle(),
  ]);
  if (a.error || b.error) return new Response(null,{ status:503 });
  return Response.json([a.data?.received_at,b.data?.updated_at,c.data?.updated_at],{ headers:{"Cache-Control":"private, no-store"} });
}
