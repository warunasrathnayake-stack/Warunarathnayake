import { reviewMode } from "./crm-review-mode.mjs";
import { normalizeSriLankanPhone } from "./crm-contacts.mjs";
import { crmEnabled, ceyteqTestProfile } from "./whatsapp-config.js";
import { graph } from "./whatsapp-cloud.mjs";

const id = /^[0-9]{5,30}$/;
const field = /^[a-zA-Z][a-zA-Z0-9_]{0,79}$/;
const classTypes = ["online","physical","general","unknown"];

export function metaLeadConfig(env = process.env) {
  if (reviewMode(env) || !crmEnabled(env) || ceyteqTestProfile(env) || env.META_LEAD_ADS_ENABLED !== "true") return null;
  const page = env.META_LEAD_ADS_PAGE_ID;
  const appId = env.META_LEAD_ADS_APP_ID;
  const version = env.META_GRAPH_API_VERSION || "v27.0";
  const appSecret = env.META_LEAD_ADS_APP_SECRET;
  const verifyToken = env.META_LEAD_ADS_VERIFY_TOKEN;
  const token = env.META_LEAD_ADS_PAGE_ACCESS_TOKEN;
  if (!id.test(page) || !id.test(appId) || !/^v\d{2}\.0$/.test(version) || !appSecret || !verifyToken || !token) return null;
  let rawRules;
  try { rawRules = JSON.parse(env.META_LEAD_ADS_FORMS || "{}"); } catch { return null; }
  if (!rawRules || Array.isArray(rawRules) || typeof rawRules !== "object") return null;
  const entries = Object.entries(rawRules);
  if (!entries.length || entries.length > 30) return null;
  const forms = new Map();
  for (const [formId,rule] of entries) {
    if (!id.test(formId) || !rule || !field.test(rule.phone ?? "")
      || (rule.name != null && !field.test(rule.name))
      || (rule.gradeField != null && !field.test(rule.gradeField))
      || (rule.grade != null && ![6,7,8,9,10,11].includes(rule.grade))
      || !classTypes.includes(rule.classType)) return null;
    forms.set(formId,rule);
  }
  return { page,appId,forms,token,version,appSecret,verifyToken };
}

export function authorizedLeadEvents(payload,config) {
  const accepted = new Map();
  if (payload?.object !== "page" || !Array.isArray(payload.entry)) return [];
  for (const entry of payload.entry) {
    if (entry?.id !== config.page || !Array.isArray(entry.changes)) continue;
    for (const change of entry.changes) {
      const item = change?.value;
      if (change?.field !== "leadgen" || item?.page_id !== config.page || !config.forms.has(item.form_id)
        || typeof item.leadgen_id !== "string" || !id.test(item.leadgen_id)) continue;
      accepted.set(item.leadgen_id, { provider_id:item.leadgen_id,page_id:config.page,form_id:item.form_id });
    }
  }
  return [...accepted.values()];
}

export function extractLead(details,event,rule) {
  if (details?.id !== event.provider_id || details.form_id !== event.form_id || !Array.isArray(details.field_data)) return null;
  function answer(name) {
    if (!name) return "";
    const fields = details.field_data.filter((entry) => entry?.name === name);
    const values = fields[0]?.values;
    return fields.length === 1 && Array.isArray(values) && values.length === 1 && typeof values[0] === "string"
      ? values[0].trim() : "";
  }
  const phone = normalizeSriLankanPhone(answer(rule.phone));
  if (!phone) return null;
  const grade = /^(?:[6-9]|1[01])$/.test(answer(rule.gradeField)) ? Number(answer(rule.gradeField)) : rule.grade ?? null;
  const timestamp = typeof details.created_time === "string" ? Date.parse(details.created_time) : NaN;
  return {
    phone, display_name:answer(rule.name).replace(/\0/g,"").slice(0,120) || null, grade,
    class_type:rule.classType, platform:["fb","ig"].includes(details.platform) ? details.platform : null,
    ad_id:typeof details.ad_id === "string" && id.test(details.ad_id) ? details.ad_id : null,
    submitted_at:Number.isFinite(timestamp) ? new Date(timestamp).toISOString() : null,
  };
}

export async function processMetaLead(db,config,fetcher,providerIds = null) {
  const { data:event,error } = await db.rpc("waruna_crm_claim_meta_lead", { p_provider_ids:providerIds });
  if (error) return "database-error";
  if (!event) return "empty";
  const rule = config.forms.get(event.form_id);
  let outcome = "review";
  let lead = null;
  let code = null;
  if (rule && event.page_id === config.page) {
    const fields = "id,form_id,created_time,field_data,platform,ad_id";
    let response = await graph(config,event.provider_id+"?fields="+fields,{},fetcher);
    if (!response.ok && [10,100,200].includes(response.code)) {
      response = await graph(config,event.provider_id+"?fields=id,form_id,created_time,field_data",{},fetcher);
    }
    code = response.code;
    if (response.ok) {
      lead = extractLead(response.data,event,rule);
      if (lead) outcome = "captured";
    } else {
      outcome = !response.status || response.status === 429 || response.status >= 500 || [4,17,32,613].includes(code)
        ? "retry"
        : "failed";
    }
  }
  const finished = await db.rpc("waruna_crm_finish_meta_lead", {
    p_id:event.provider_id, p_attempt:event.attempts, p_outcome:outcome, p_data:lead, p_code:code,
  });
  return finished.error ? "database-error" : outcome;
}

export async function metaLeadDiagnostics(config,fetcher) {
  const [page,apps] = await Promise.all([
    graph(config,"me?fields=id,name",{},fetcher),
    graph(config,config.page+"/subscribed_apps?fields=id,subscribed_fields",{},fetcher),
  ]);
  return {
    pageMatches: page.ok && page.data.id === config.page,
    subscription: apps.ok && Array.isArray(apps.data.data)
      ? apps.data.data.some((app) => app.id === config.appId && Array.isArray(app.subscribed_fields)
        && app.subscribed_fields.includes("leadgen"))
      : null,
    code: page.code ?? apps.code,
  };
}
