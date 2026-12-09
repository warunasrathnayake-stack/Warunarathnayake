import { createHmac } from "node:crypto";
import { isIP } from "node:net";
import { readFormRequest } from "../../../lib/form-request";
import { validInvite, validateRegistration } from "../../../lib/online-classes.mjs";
import { configuredInvites, onlineRegistrationEnabled, uuidV4 } from "../../../lib/online-office";
import { getSupabase } from "../../../lib/supabase-server";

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

  const secret = process.env.ONLINE_REGISTRATION_RATE_SECRET;
  const supabase = onlineRegistrationEnabled() && secret?.length >= 32 ? getSupabase() : null;
  if (!supabase) return reply({ code: "unavailable" }, 503);

  const config = await supabase.from("online_class_invites").select("invite_url").eq("grade", slot.grade).maybeSingle();
  if (config.error) return reply({ code: "unavailable" }, 503);
  const invite = config.data?.invite_url ?? configuredInvites()[slot.grade];
  if (!validInvite(invite)) return reply({ code: "unavailable" }, 503);

  const hash = (type, value) => createHmac("sha256", secret).update(type + ":" + value).digest("hex");
  const ip = process.env.VERCEL ? request.headers.get("x-vercel-forwarded-for")?.split(",")[0].trim() : null;
  const { data, error } = await supabase.rpc("submit_online_class_registration", {
    p_id: input.requestId,
    p_grade: slot.grade,
    p_group: slot.group,
    p_student_name: values.student_name,
    p_student_phone: values.student_phone,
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
  if (data === "limited") return reply({ code: "limited" }, 429, { "Retry-After": "3600" });
  if (data === "duplicate") return reply({ code: "duplicate" }, 409);
  if (data !== "accepted") return reply({ code: "unavailable" }, 503);
  return reply({ id: input.requestId, invite }, 201);
}
