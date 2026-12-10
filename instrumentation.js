// Temporary isolated cloud verification. This file belongs only to the verification branch.
export function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.VERCEL_ENV !== "preview"
    || process.env.VERCEL_GIT_COMMIT_REF !== "feature/whatsapp-crm-cloud-check") return;
  Object.assign(process.env, {
  "SUPABASE_URL": "https://smvrugcypzrioahqwadb.supabase.co",
  "WHATSAPP_PREVIEW_DATABASE_HOST": "smvrugcypzrioahqwadb.supabase.co",
  "SUPABASE_PUBLISHABLE_KEY": "sb_publishable_7Y6ZKg-RfJgAUF09QumE_A_iXuFSwYe",
  "OFFICE_LOGIN_EMAIL": "crm-verification@waruna.example",
  "WHATSAPP_CRM_ENABLED": "true",
  "WHATSAPP_SEND_ENABLED": "false",
  "META_LEAD_ADS_ENABLED": "false",
  "WHATSAPP_QUEUE_WORKER_ENABLED": "false",
  "WHATSAPP_REGISTRATION_CAMPAIGNS_ENABLED": "false",
  "ONLINE_REGISTRATION_ENABLED": "false"
});
}
