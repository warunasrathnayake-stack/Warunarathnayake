import { reviewMode } from "../../../lib/crm-review-mode.mjs";
import { createClient } from "@supabase/supabase-js";
import { formError, readFormRequest } from "../../../lib/form-request";
import { registrationSource } from "../../../lib/registration";

function clean(value) {
  return typeof value === "string" ? value.trim() : "";
}

function sriLankanMobile(value) {
  return clean(value).replace(/[\s()-]/g, "").replace(/^0/, "+94").replace(/^94/, "+94");
}

export async function POST(request) {
  if (reviewMode()) return new Response(null,{ status:404 });
  const input = await readFormRequest(request, 8192);
  if (input instanceof Response) return input;
  if (input.website) return formError(400);

  const id = clean(input.id);
  const grade = clean(input.grade);
  const studentName = clean(input.studentName);
  const address = clean(input.studentAddress);
  const city = clean(input.studentCity);
  const studentPhone = sriLankanMobile(input.studentPhone);
  const parentPhone = sriLankanMobile(input.parentPhone);
  const mobile = /^\+947\d{8}$/;

  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id) ||
      !/^(?:[6-9]|1[01])$/.test(grade) || studentName.length < 2 || studentName.length > 120 ||
      address.length < 3 || address.length > 240 || city.length < 2 || city.length > 80 ||
      !mobile.test(studentPhone) || !mobile.test(parentPhone) || input.consent !== "on") return formError(400);

  const { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, REGISTRATION_WRITE_TOKEN } = process.env;
  if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY || !REGISTRATION_WRITE_TOKEN) return formError(503);
  try {
    const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await supabase.rpc("submit_waruna_registration", {
      p_token: REGISTRATION_WRITE_TOKEN, p_id: id, p_grade: Number(grade), p_student_name: studentName,
      p_address: address, p_city: city, p_student_phone: studentPhone, p_parent_phone: parentPhone,
      p_source: registrationSource(input.source), p_consent: true,
    });
    if (error || !data) return formError(502);
    return Response.json({ reference: data }, { status: 201 });
  } catch {
    return formError(502);
  }
}
