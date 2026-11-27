import { formError, readFormRequest } from "../../../lib/form-request";
import { getSupabase } from "../../../lib/supabase-server";

export async function POST(request) {
  const input = await readFormRequest(request);
  if (input instanceof Response) return input;
  if (input.website) return Response.json({ ok: true }, { status: 202 });

  const email = typeof input.email === "string" ? input.email.trim().toLowerCase() : "";
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || input.consent !== "on") {
    return formError(400);
  }

  try {
    const supabase = getSupabase();
    if (!supabase) return formError(503);
    const { error } = await supabase.from("class_update_subscribers").upsert(
      { email },
      { onConflict: "email", ignoreDuplicates: true },
    );
    if (error) return formError(502);
    return Response.json({ ok: true }, { status: 202 });
  } catch {
    return formError(502);
  }
}
