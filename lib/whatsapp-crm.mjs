import { createHmac, timingSafeEqual } from "node:crypto";

import { normalizeSriLankanPhone } from "./crm-contacts.mjs";

export function sameSecret(expected, actual) {
  if (!expected || typeof actual !== "string") return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(actual);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function validWebhookSignature(body, secret, signature) {
  return !!secret && sameSecret("sha256=" + createHmac("sha256", secret).update(body).digest("hex"), signature);
}

export function inboundMessages(payload, { accountId, phoneNumberId }) {
  if (!accountId || !phoneNumberId || payload?.object !== "whatsapp_business_account") return [];
  const messages = new Map();
  for (const entry of asArray(payload.entry)) {
    if (entry?.id !== accountId) continue;
    for (const change of asArray(entry.changes)) {
      const value = change?.value;
      if (change?.field !== "messages" || value?.metadata?.phone_number_id !== phoneNumberId) continue;
      for (const message of asArray(value.messages)) {
        const phone = normalizeSriLankanPhone(message?.from);
        const timestamp = Number(message?.timestamp);
        if (!phone || !Number.isSafeInteger(timestamp) || timestamp < 1 || timestamp > 4102444800
          || typeof message?.id !== "string" || !/^wamid\.[a-z0-9_+/=.-]{1,512}$/i.test(message.id)) continue;
        const profile = asArray(value.contacts).find((contact) => contact?.wa_id === message.from)?.profile;
        const kind = typeof message.type === "string" && /^[a-z_]{1,30}$/.test(message.type) ? message.type : "unknown";
        messages.set(message.id, {
          provider_id: message.id, phone,
          display_name: safeText(profile?.name, 120),
          sent_at: new Date(timestamp * 1000).toISOString(),
          kind,
          body: kind === "text" ? safeText(message.text?.body, 4096) : null,
          referral_id: safeText(message.referral?.source_id, 150),
          referral_type: safeText(message.referral?.source_type, 30),
        });
      }
    }
  }
  return [...messages.values()];
}

function asArray(value) {
  return Array.isArray(value) ? value : [];
}

function safeText(value, max) {
  return typeof value === "string" ? value.replace(/\0/g, "").trim().slice(0, max) || null : null;
}
