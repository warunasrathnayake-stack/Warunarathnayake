import { grades, venues } from "../../../lib/content";
import { formError, readFormRequest } from "../../../lib/form-request";
import { getSupabase } from "../../../lib/supabase-server";

export async function POST(request) {
  const input = await readFormRequest(request);
  if (input instanceof Response) return input;
  if (input.website) return Response.json({ ok: true }, { status: 202 });

  const guardian = typeof input.guardian === "string" ? input.guardian.trim() : "";
  const phone = typeof input.phone === "string" ? input.phone.replace(/[()\s-]/g, "").replace(/^0/, "+94") : "";
  const grade = typeof input.grade === "string" && /^(?:[6-9]|1[01])$/.test(input.grade)
    ? Number(input.grade)
    : null;
  const venue = input.venue;
  const source = input.source === "facebook" ? "facebook" : "website";

  if (guardian.length < 2 || guardian.length > 100 || !/^\+94[1-9]\d{8}$/.test(phone) ||
      !grades.includes(grade) || !venues.some(item => item.id === venue) || input.consent !== "on") {
    return formError(400);
  }

  try {
    const supabase = getSupabase();
    if (!supabase) return formError(503);
    const { error: databaseError } = await supabase.from("class_enquiry_leads").upsert(
      { guardian_name: guardian, phone, grade, venue, source },
      { onConflict: "phone,grade,venue", ignoreDuplicates: true },
    );
    if (databaseError) return formError(502);
    return Response.json({ ok: true }, { status: 202 });
  } catch {
    return formError(502);
  }
}
