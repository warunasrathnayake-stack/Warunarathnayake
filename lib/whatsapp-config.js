import { normalizeSriLankanPhone } from "./crm-contacts.mjs";

const liveHost = "ftuuejtwsnuqfhanhxpu.supabase.co";
export const ceyteqTestPhone = "+94768607143";

export function ceyteqTestProfile(env = process.env) {
  return env.WHATSAPP_RUNTIME_PROFILE === "ceyteq_test";
}

export function ceyteqTestRecipient(env = process.env) {
  const phone = normalizeSriLankanPhone(env.WHATSAPP_CEYTEQ_TEST_RECIPIENT);
  return phone && phone !== ceyteqTestPhone ? phone : null;
}

export function crmEnabled(env = process.env) {
  if (env.WHATSAPP_CRM_ENABLED !== "true" || !env.SUPABASE_URL) return false;
  try {
    const url = new URL(env.SUPABASE_URL);
    const expected = env.WHATSAPP_PREVIEW_DATABASE_HOST;
    const previewHostMatches = url.hostname !== liveHost && url.hostname === expected && !url.username && !url.password;
    if (ceyteqTestProfile(env)) {
      if (env.VERCEL_ENV === "production" || !previewHostMatches || !ceyteqTestRecipient(env)) return false;
      return url.protocol === "https:" || (!env.VERCEL_ENV && url.protocol === "http:" && ["localhost","127.0.0.1","[::1]"].includes(url.hostname));
    }
    if (env.WHATSAPP_RUNTIME_PROFILE && env.WHATSAPP_RUNTIME_PROFILE !== "waruna") return false;
    return env.VERCEL_ENV !== "preview" || previewHostMatches;
  } catch {
    return false;
  }
}

export function whatsappConfig(env = process.env) {
  if (ceyteqTestProfile(env)) {
    return {
      accountId: env.WHATSAPP_CEYTEQ_WABA_ID,
      phoneNumberId: env.WHATSAPP_CEYTEQ_PHONE_NUMBER_ID,
      appSecret: env.WHATSAPP_CEYTEQ_APP_SECRET,
      verifyToken: env.WHATSAPP_CEYTEQ_WEBHOOK_VERIFY_TOKEN,
      testRecipient: ceyteqTestRecipient(env),
    };
  }
  return {
    accountId: env.WHATSAPP_BUSINESS_ACCOUNT_ID,
    phoneNumberId: env.WHATSAPP_PHONE_NUMBER_ID,
    appSecret: env.META_APP_SECRET,
    verifyToken: env.WHATSAPP_WEBHOOK_VERIFY_TOKEN,
  };
}
