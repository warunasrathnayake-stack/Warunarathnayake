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

export function inboundMessages(payload, { accountId, phoneNumberId, testRecipient, warunaAdIds, identifiersOnly, includeQuote, quotedRoutes }) {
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
        if (!phone || (testRecipient && phone !== testRecipient) || !Number.isSafeInteger(timestamp) || timestamp < 1 || timestamp > 4102444800
          || typeof message?.id !== "string" || !/^wamid\.[a-z0-9_+/=.-]{1,512}$/i.test(message.id)) continue;
        const contextId = typeof message.context?.id === "string" && /^wamid\.[a-z0-9_+/=.-]{1,512}$/i.test(message.context.id)
          ? message.context.id : null;
        const route = message.referral == null && contextId ? quotedRoutes?.get(contextId) : null;
        if (quotedRoutes && (!route || route.phone !== phone || timestamp*1000 < Date.parse(route.approved_at))) continue;
        if (warunaAdIds && (message.referral?.source_type !== "ad" || !warunaAdIds.has(message.referral?.source_id))) continue;
        if (identifiersOnly) {
          messages.set(message.id,{
            provider_id:message.id,
            ...(includeQuote && contextId && message.referral == null ? { context_id:contextId } : {}),
          });
          continue;
        }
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
          ctwa_clid: message.referral?.source_type === "ad" ? safeText(message.referral.ctwa_clid,512) : null,
          ...(route ? { context_id:contextId,assignment_id:route.assignment_id } : {}),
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

export function deliveryEvents(payload, { accountId, phoneNumberId, testRecipient }) {
  const statuses = [];
  const media = [];
  if (!accountId || !phoneNumberId || payload?.object !== "whatsapp_business_account") return { statuses, media };
  for (const entry of asArray(payload.entry)) {
    if (entry?.id !== accountId) continue;
    for (const change of asArray(entry.changes)) {
      const value = change?.value;
      if (change?.field !== "messages" || value?.metadata?.phone_number_id !== phoneNumberId) continue;
      for (const event of asArray(value.statuses)) {
        if (testRecipient && normalizeSriLankanPhone(event?.recipient_id) !== testRecipient) continue;
        if (!/^wamid\.[a-z0-9_+/=.-]{1,512}$/i.test(event?.id ?? "") || !["sent","delivered","read","failed"].includes(event.status)) continue;
        const opaque = event.biz_opaque_callback_data;
        statuses.push({ provider_id: event.id, status: event.status,
          id: /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(opaque ?? "") ? opaque : null,
          code: Number.isInteger(event.errors?.[0]?.code) ? event.errors[0].code : null });
      }
      for (const message of asArray(value.messages)) {
        if (testRecipient && normalizeSriLankanPhone(message?.from) !== testRecipient) continue;
        if (!["image","document"].includes(message?.type) || !/^wamid\.[a-z0-9_+/=.-]{1,512}$/i.test(message?.id ?? "")) continue;
        const id = message[message.type]?.id;
        if (typeof id === "string" && /^\d{5,30}$/.test(id)) media.push({ provider_id: message.id, media_id: id });
      }
    }
  }
  return { statuses, media };
}
