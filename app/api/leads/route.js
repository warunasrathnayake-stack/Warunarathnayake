import { createClient } from "@supabase/supabase-js";
import { grades, venues } from "../../../lib/content";

function error(status) {
  return Response.json({ ok: false }, { status });
}

export async function POST(request) {
  if (!request.headers.get("content-type")?.startsWith("application/json")) return error(400);
  const origin = request.headers.get("origin");
  if (origin) {
    const host = request.headers.get("host") ?? new URL(request.url).host;
    try {
      if (new URL(origin).host !== host) return error(403);
    } catch {
      return error(403);
    }
  }

  let input;
  try {
    const body = await request.text();
    if (body.length > 2048) return error(413);
    input = JSON.parse(body);
  } catch {
    return error(400);
  }
  if (!input || typeof input !== "object" || Array.isArray(input)) return error(400);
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
    return error(400);
  }

  const { SUPABASE_URL, SUPABASE_SECRET_KEY } = process.env;
  if (!SUPABASE_URL || !SUPABASE_SECRET_KEY) return error(503);

  try {
    const supabase = createClient(SUPABASE_URL, SUPABASE_SECRET_KEY, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    const { error: databaseError } = await supabase.from("class_enquiry_leads").upsert(
      { guardian_name: guardian, phone, grade, venue, source },
      { onConflict: "phone,grade,venue", ignoreDuplicates: true },
    );
    if (databaseError) return error(502);
    return Response.json({ ok: true }, { status: 202 });
  } catch {
    return error(502);
  }
}
