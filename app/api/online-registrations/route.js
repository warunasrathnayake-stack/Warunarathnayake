import { createHmac } from "node:crypto";
import { isIP } from "node:net";
import { createClient } from "@supabase/supabase-js";
import { readFormRequest } from "../../../lib/form-request";
import { validInvite, validRegistrationCode, validateRegistration } from "../../../lib/online-classes.mjs";
import { configuredInvites, onlineRegistrationEnabled, uuidV4 } from "../../../lib/online-office";

export const runtime = "nodejs";

function reply(body, status, headers) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } });
}

export async function POST(request) {
  const input = await readFormRequest(request, 4096);
  if (input instanceof Response) return input;
  if (typeof input.requestId !== "string" || !uuidV4.test(input.requestId)) return reply({ code: "invalid" }, 400);
  const { errors, slot, values } = validateRegistration(input);
  if (!slot || Object.keys(errors).length) return reply({ code: "invalid", errors }, 422);

  const {
    SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY,
    ONLINE_REGISTRATION_WRITE_TOKEN: token, ONLINE_REGISTRATION_RATE_SECRET: secret,
  } = process.env;
  if (!onlineRegistrationEnabled() || !SUPABASE_PUBLISHABLE_KEY || token?.length !== 96 || !(secret?.length >= 32)) {
    return reply({ code: "unavailable" }, 503);
  }
  const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const defaultInvite = configuredInvites()[slot.grade];

  const hash = (type, value) => createHmac("sha256", secret).update(type + ":" + value).digest("hex");
  const ip = process.env.VERCEL ? request.headers.get("x-vercel-forwarded-for")?.split(",")[0].trim() : null;
  const { data, error } = await supabase.rpc("submit_online_class_registration", {
    p_token: token,
    p_default_invite: validInvite(defaultInvite) ? defaultInvite : null,
    p_id: input.requestId,
    p_grade: slot.grade,
    p_group: slot.group,
    p_student_name: values.student_name,
    p_student_phone: null,
    p_address: values.address,
    p_school: values.school,
    p_guardian_name: values.guardian_name,
    p_guardian_phone: values.guardian_phone,
    p_secondary_phone: values.secondary_phone,
    p_consent: true,
    p_guardian_key: hash("guardian", values.guardian_phone),
    p_ip_key: ip && isIP(ip) ? hash("ip", ip) : null,
  });
  if (error) return reply({ code: "unavailable" }, 503);
  if (data?.state === "limited") return reply({ code: "limited" }, 429, { "Retry-After": "3600" });
  if (data?.state === "duplicate") return reply({ code: "duplicate" }, 409);
  if (data?.state !== "accepted" || !validInvite(data.invite) || !validRegistrationCode(data.registration_code)) {
    return reply({ code: "unavailable" }, 503);
  }
  return reply({ id: input.requestId, registrationCode: data.registration_code, invite: data.invite }, 201);
}
