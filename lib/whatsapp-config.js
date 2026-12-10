import { reviewMode } from "./crm-review-mode.mjs";
import { normalizeSriLankanPhone } from "./crm-contacts.mjs";

const liveHost = "ftuuejtwsnuqfhanhxpu.supabase.co";
export const ceyteqTestPhone = "+94768607143";

export function ceyteqTestProfile(env = process.env) {
  return !reviewMode(env) && env.WHATSAPP_RUNTIME_PROFILE === "ceyteq_test";
}

export function ceyteqTestRecipient(env = process.env) {
  const phone = normalizeSriLankanPhone(env.WHATSAPP_CEYTEQ_TEST_RECIPIENT);
  return phone && phone !== ceyteqTestPhone ? phone : null;
}

export function sharedWarunaProfile(env = process.env) {
  return !reviewMode(env) && env.WHATSAPP_RUNTIME_PROFILE === "waruna_shared";
}

export function sharedWarunaAdIds(env = process.env) {
  const ids = (env.WHATSAPP_WARUNA_SHARED_AD_IDS ?? "").split(",").map((id) => id.trim()).filter(Boolean);
  return ids.length > 0 && ids.length <= 100 && ids.every((id) => /^\d{5,30}$/.test(id)) ? new Set(ids) : null;
}

export function crmEnabled(env = process.env) {
  if (reviewMode(env)) return true;
  if (env.WHATSAPP_CRM_ENABLED !== "true" || !env.SUPABASE_URL) return false;
  try {
    const url = new URL(env.SUPABASE_URL);
    const expected = env.WHATSAPP_PREVIEW_DATABASE_HOST;
    const previewHostMatches = url.hostname !== liveHost && url.hostname === expected && !url.username && !url.password;
    if (ceyteqTestProfile(env)) {
      if (env.VERCEL_ENV === "production" || !previewHostMatches || !ceyteqTestRecipient(env)) return false;
      return url.protocol === "https:" || (!env.VERCEL_ENV && url.protocol === "http:" && ["localhost","127.0.0.1","[::1]"].includes(url.hostname));
    }
    if (sharedWarunaProfile(env)) {
      if (env.WHATSAPP_WARUNA_SHARED_APPROVED !== "true" || !sharedWarunaAdIds(env)) return false;
      if (env.VERCEL_ENV === "production") return url.protocol === "https:" && url.hostname === liveHost;
      return previewHostMatches && !!normalizeSriLankanPhone(env.WHATSAPP_WARUNA_SHARED_TEST_RECIPIENT)
        && (url.protocol === "https:" || (!env.VERCEL_ENV && url.protocol === "http:" && ["localhost","127.0.0.1","[::1]"].includes(url.hostname)));
    }
    if (env.WHATSAPP_RUNTIME_PROFILE && env.WHATSAPP_RUNTIME_PROFILE !== "waruna") return false;
    return env.VERCEL_ENV !== "preview" || previewHostMatches;
  } catch {
    return false;
  }
}

export function whatsappConfig(env = process.env) {
  if (reviewMode(env)) return {};
  if (ceyteqTestProfile(env)) {
    return {
      accountId: env.WHATSAPP_CEYTEQ_WABA_ID,
      phoneNumberId: env.WHATSAPP_CEYTEQ_PHONE_NUMBER_ID,
      appSecret: env.WHATSAPP_CEYTEQ_APP_SECRET,
      verifyToken: env.WHATSAPP_CEYTEQ_WEBHOOK_VERIFY_TOKEN,
      testRecipient: ceyteqTestRecipient(env),
    };
  }
  if (sharedWarunaProfile(env)) {
    return {
      accountId: env.WHATSAPP_WARUNA_SHARED_WABA_ID,
      phoneNumberId: env.WHATSAPP_WARUNA_SHARED_PHONE_NUMBER_ID,
      appSecret: env.WHATSAPP_WARUNA_SHARED_APP_SECRET,
      verifyToken: env.WHATSAPP_WARUNA_SHARED_WEBHOOK_VERIFY_TOKEN,
      testRecipient: env.VERCEL_ENV === "production" ? null : normalizeSriLankanPhone(env.WHATSAPP_WARUNA_SHARED_TEST_RECIPIENT),
      warunaAdIds: sharedWarunaAdIds(env),
    };
  }
  return {
    accountId: env.WHATSAPP_BUSINESS_ACCOUNT_ID,
    phoneNumberId: env.WHATSAPP_PHONE_NUMBER_ID,
    appSecret: env.META_APP_SECRET,
    verifyToken: env.WHATSAPP_WEBHOOK_VERIFY_TOKEN,
  };
}
