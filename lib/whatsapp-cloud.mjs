import { normalizeSriLankanPhone } from "./crm-contacts.mjs";

export const businessPhone = "+94750920250";
const idPattern = /^\d{5,30}$/;
const namePattern = /^[a-z0-9_]{1,128}$/;
const languagePattern = /^[a-zA-Z_]{2,16}$/;

function normalizeSender(value) {
  if (typeof value !== "string" || !/^[+0-9()\s-]+$/.test(value)) return null;
  const local = normalizeSriLankanPhone(value);
  if (local) return local;
  const digits = value.replace(/[()\s-]/g, "").replace(/^\+/, "");
  return /^[1-9]\d{6,14}$/.test(digits) ? "+" + digits : null;
}

export function cloudConfig(env = process.env) {
  const version = env.META_GRAPH_API_VERSION || "v27.0";
  const phoneId = env.WHATSAPP_PHONE_NUMBER_ID;
  const accountId = env.WHATSAPP_BUSINESS_ACCOUNT_ID;
  if (!/^v\d{2}\.0$/.test(version) || !idPattern.test(phoneId) || !idPattern.test(accountId) || !env.WHATSAPP_ACCESS_TOKEN) return null;
  const production = env.VERCEL_ENV === "production";
  return {
    version, phoneId, accountId, appId: env.META_APP_ID, token: env.WHATSAPP_ACCESS_TOKEN,
    sending: env.WHATSAPP_SEND_ENABLED === "true", production,
    sender: production ? businessPhone : normalizeSender(env.WHATSAPP_TEST_SENDER),
    testRecipient: normalizeSriLankanPhone(env.WHATSAPP_TEST_RECIPIENT),
  };
}

export async function graph(config, path, options = {}, fetcher = fetch) {
  try {
    const response = await fetcher("https://graph.facebook.com/" + config.version + "/" + path, {
      ...options, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(8000),
      headers: { Authorization: "Bearer " + config.token, ...options.headers },
    });
    const data = await response.json().catch(() => null);
    return { ok: response.ok && !!data && !data.error, status: response.status,
      code: Number.isInteger(data?.error?.code) ? data.error.code : null, data };
  } catch {
    return { ok: false, status: 0, code: null, data: null };
  }
}

export async function senderStatus(config, fetcher) {
  const response = await graph(config, config.phoneId + "?fields=id,display_phone_number,verified_name,code_verification_status", {}, fetcher);
  const phone = normalizeSender(response.data?.display_phone_number);
  return {
    reachable: response.ok, phone,
    verified: response.data?.code_verification_status === "VERIFIED",
    verifiedName: response.data?.verified_name ?? null,
    matches: response.data?.id === config.phoneId && !!phone && phone === config.sender,
    code: response.code,
  };
}

export async function diagnostics(config, fetcher) {
  const [phone, account, subscription, attached] = await Promise.all([
    senderStatus(config, fetcher),
    graph(config, config.accountId + "?fields=id,name,status,business_verification_status", {}, fetcher),
    graph(config, config.accountId + "/subscribed_apps", {}, fetcher),
    graph(config, config.accountId + "/phone_numbers?fields=id&limit=100", {}, fetcher),
  ]);
  return {
    phone,
    accountStatus: account.ok ? account.data.status ?? "Unknown" : null,
    portfolioVerification: account.ok ? account.data.business_verification_status ?? "Unknown" : null,
    accountCode: account.code,
    linked: attached.ok ? attached.data.data?.some((item) => item.id === config.phoneId) ?? false : null,
    subscribed: subscription.ok && idPattern.test(config.appId)
      ? subscription.data.data?.some((item) => item.whatsapp_business_api_data?.id === config.appId) ?? false : null,
  };
}

export async function approvedTemplates(config, fetcher) {
  if (!config) return null;
  const response = await graph(config, config.accountId + "/message_templates?fields=id,name,language,status,components&limit=100", {}, fetcher);
  if (!response.ok || !Array.isArray(response.data.data)) return null;
  return response.data.data.filter((template) => template.status === "APPROVED"
    && namePattern.test(template.name) && languagePattern.test(template.language)
    && Array.isArray(template.components)
    && template.components.every((component) => {
      if (component.type === "HEADER" && component.format !== "TEXT") return false;
      if (component.type === "BUTTONS") return Array.isArray(component.buttons) && component.buttons.every((button) => button.type === "QUICK_REPLY" || (button.type === "URL" && !/\{\{/.test(button.url ?? "")) || button.type === "PHONE_NUMBER");
      return ["BODY","HEADER","FOOTER"].includes(component.type) && !/\{\{/.test(component.text ?? "");
    }));
}

export function outboundPayload(item) {
  const phone = normalizeSriLankanPhone(item.phone);
  if (!phone || !/^[0-9a-f-]{36}$/i.test(item.id)) return null;
  const base = { messaging_product: "whatsapp", recipient_type: "individual", to: phone.slice(1),
    type: item.kind, biz_opaque_callback_data: item.id };
  const data = item.payload ?? {};
  if (item.kind === "text" && typeof data.body === "string" && data.body.trim() && data.body.length <= 4096) {
    return { ...base, text: { body: data.body, preview_url: false } };
  }
  if (item.kind === "template" && namePattern.test(data.name ?? "") && languagePattern.test(data.language ?? "")) {
    return { ...base, template: { name: data.name, language: { code: data.language } } };
  }
  if (["image","document"].includes(item.kind) && idPattern.test(data.id)) {
    const media = { id: data.id };
    if (typeof data.caption === "string" && data.caption.length <= 1024) media.caption = data.caption;
    if (item.kind === "document" && typeof data.filename === "string") media.filename = data.filename.slice(0,120);
    return { ...base, [item.kind]: media };
  }
  return null;
}

export async function dispatchOne(db, config, fetcher, explicitId = null) {
  if (!config?.sending || !config.sender || (!config.production && !config.testRecipient)) return "disabled";
  const sender = await senderStatus(config, fetcher);
  if (!sender.matches || !sender.verified) return "sender-unverified";
  const { data: item, error } = await db.rpc("waruna_crm_claim", { p_id: explicitId });
  if (error) return "database-error";
  if (!item || item.cancelled) return item?.cancelled ? "cancelled" : "empty";
  const payload = outboundPayload(item);
  let result = "failed";
  let provider = null;
  let code = null;
  if (payload && (config.production || (item.phone === config.testRecipient && !item.campaign))) {
    const response = await graph(config, config.phoneId + "/messages", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
    }, fetcher);
    provider = response.ok ? response.data.messages?.[0]?.id ?? null : null;
    code = response.code;
    // An interrupted request can have been accepted by Meta. Leave it for reconciliation.
    result = provider ? "accepted" : !response.status || response.status >= 500 || response.ok ? "uncertain" : "failed";
  }
  const finished = await db.rpc("waruna_crm_finish", { p_id: item.id, p_status: result, p_provider: provider, p_code: code });
  return finished.error ? "database-error" : result;
}
