import { getOnlineOffice } from "../../../../lib/online-office";
import { crmEnabled } from "../../../../lib/whatsapp-config";
import { cloudConfig, graph } from "../../../../lib/whatsapp-cloud.mjs";

export async function GET(request) {
  const db = crmEnabled() ? await getOnlineOffice() : null;
  if (!db) return new Response(null,{ status:404 });
  const id = new URL(request.url).searchParams.get("id");
  if (!/^wamid\.[a-z0-9_+/=.-]{1,512}$/i.test(id ?? "")) return new Response(null,{ status:400 });
  const { data } = await db.from("waruna_crm_messages").select("media_id").eq("provider_id",id).maybeSingle();
  if (!/^\d{5,30}$/.test(data?.media_id ?? "")) return new Response(null,{ status:404 });
  const config = cloudConfig();
  if (!config) return new Response(null,{ status:503 });
  const media = await graph(config,data.media_id + "?phone_number_id=" + config.phoneId);
  if (!media.ok || typeof media.data.url !== "string") return new Response(null,{ status:404 });
  let url;
  try { url = new URL(media.data.url); } catch { return new Response(null,{ status:502 }); }
  if (url.protocol !== "https:" || url.hostname !== "lookaside.fbsbx.com" || url.port || url.username || url.password) return new Response(null,{ status:502 });
  try {
    const result = await fetch(url,{ headers:{ Authorization:"Bearer "+config.token }, redirect:"error", cache:"no-store", signal:AbortSignal.timeout(8000) });
    if (!result.ok || !result.body) return new Response(null,{ status:502 });
    return new Response(result.body,{ headers:{
      "Content-Type":"application/octet-stream",
      "Content-Disposition":"attachment; filename=whatsapp-attachment",
      "Cache-Control":"private, no-store",
      "X-Content-Type-Options":"nosniff",
    } });
  } catch {
    return new Response(null,{ status:502 });
  }
}
