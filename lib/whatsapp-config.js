const liveHost = "ftuuejtwsnuqfhanhxpu.supabase.co";

export function crmEnabled() {
  if (process.env.WHATSAPP_CRM_ENABLED !== "true" || !process.env.SUPABASE_URL) return false;
  try {
    const host = new URL(process.env.SUPABASE_URL).hostname;
    if (process.env.VERCEL_ENV !== "preview") return true;
    return host !== liveHost && host === process.env.WHATSAPP_PREVIEW_DATABASE_HOST;
  } catch {
    return false;
  }
}

export function whatsappConfig() {
  return {
    accountId: process.env.WHATSAPP_BUSINESS_ACCOUNT_ID,
    phoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID,
    appSecret: process.env.META_APP_SECRET,
    verifyToken: process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN,
  };
}
