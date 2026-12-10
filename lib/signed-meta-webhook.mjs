import { sameSecret, validWebhookSignature } from "./whatsapp-crm.mjs";

const maxBytes = 512 * 1024;

export function verifyChallenge(request, verifyToken) {
  const { searchParams } = new URL(request.url);
  const challenge = searchParams.get("hub.challenge");
  if (searchParams.get("hub.mode") !== "subscribe" || !/^\d{1,64}$/.test(challenge ?? "")
      || !sameSecret(verifyToken, searchParams.get("hub.verify_token"))) return new Response(null, { status:403 });
  return new Response(challenge, { headers:{ "Cache-Control":"no-store","Content-Type":"text/plain" } });
}

export async function readSignedEvent(request, appSecret) {
  const signature = request.headers.get("x-hub-signature-256");
  if (!/^sha256=[a-f0-9]{64}$/.test(signature ?? "")) return { status:403 };
  if (Number(request.headers.get("content-length")) > maxBytes) return { status:413 };
  const reader = request.body?.getReader();
  if (!reader) return { status:400 };
  let size = 0;
  try {
    const chunks = [];
    for (;;) {
      const { done,value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel();
        return { status:413 };
      }
      chunks.push(value);
    }
    const body = Buffer.concat(chunks,size);
    if (!validWebhookSignature(body,appSecret,signature)) return { status:403 };
    return { payload:JSON.parse(body.toString("utf8")) };
  } catch {
    return { status:400 };
  } finally {
    reader.releaseLock();
  }
}
