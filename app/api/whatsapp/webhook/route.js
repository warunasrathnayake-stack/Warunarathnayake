import { crmEnabled, whatsappConfig } from "../../../../lib/whatsapp-config";
import { deliveryEvents, inboundMessages, sameSecret, validWebhookSignature } from "../../../../lib/whatsapp-crm.mjs";
import { getSupabase } from "../../../../lib/supabase-server";

export const runtime = "nodejs";
const maxBytes = 512 * 1024;

export async function GET(request) {
  if (!crmEnabled()) return new Response(null, { status: 404 });
  const { searchParams } = new URL(request.url);
  const challenge = searchParams.get("hub.challenge");
  if (searchParams.get("hub.mode") !== "subscribe" || !/^\d{1,64}$/.test(challenge ?? "")
      || !sameSecret(whatsappConfig().verifyToken, searchParams.get("hub.verify_token"))) {
    return new Response(null, { status: 403 });
  }
  return new Response(challenge, { headers: { "Cache-Control": "no-store", "Content-Type": "text/plain" } });
}

export async function POST(request) {
  if (!crmEnabled()) return new Response(null, { status: 404 });
  const config = whatsappConfig();
  if (!config.accountId || !config.phoneNumberId || !config.appSecret) return new Response(null, { status: 503 });
  const signature = request.headers.get("x-hub-signature-256");
  if (!/^sha256=[a-f0-9]{64}$/.test(signature ?? "")) return new Response(null, { status: 403 });
  if (Number(request.headers.get("content-length")) > maxBytes) return new Response(null, { status: 413 });

  const reader = request.body?.getReader();
  if (!reader) return new Response(null, { status: 400 });
  let size = 0;
  let payload;
  try {
    const chunks = [];
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel();
        return new Response(null, { status: 413 });
      }
      chunks.push(value);
    }
    const body = Buffer.concat(chunks, size);
    if (!validWebhookSignature(body, config.appSecret, signature)) return new Response(null, { status: 403 });
    payload = JSON.parse(body.toString("utf8"));
  } catch {
    return new Response(null, { status: 400 });
  } finally {
    reader.releaseLock();
  }

  const messages = inboundMessages(payload, config);
  const { statuses, media } = deliveryEvents(payload, config);
  if (!messages.length && !statuses.length && !media.length) return new Response(null, { status: 200 });
  const supabase = getSupabase();
  if (!supabase) return new Response(null, { status: 503 });
  let error;
  if (messages.length) ({ error } = await supabase.rpc("capture_waruna_whatsapp_messages", { p_messages: messages }));
  if (!error && (statuses.length || media.length)) ({ error } = await supabase.rpc("waruna_crm_delivery", { p_events: statuses, p_media: media }));
  if (error) {
    console.error("WhatsApp webhook database write failed", { code: error.code });
    return new Response(null, { status: 503 });
  }
  return new Response(null, { status: 200 });
}
