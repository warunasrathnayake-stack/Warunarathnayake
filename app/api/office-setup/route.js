import { reviewMode } from "../../../lib/crm-review-mode.mjs";
import { formError, readFormRequest } from "../../../lib/form-request";

export async function POST(request) {
  if (reviewMode()) return new Response(null,{ status:404 });
  const input = await readFormRequest(request, 1024);
  if (input instanceof Response) return input;
  if (typeof input.token !== "string" || !/^[a-f0-9]{64}$/.test(input.token) ||
      typeof input.password !== "string" || input.password.length < 14 ||
      new TextEncoder().encode(input.password).length > 72) return formError(400);

  const { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } = process.env;
  if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) return formError(503);
  try {
    const result = await fetch(new URL("/functions/v1/waruna-office-setup", SUPABASE_URL), {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: SUPABASE_PUBLISHABLE_KEY },
      body: JSON.stringify({ token: input.token, password: input.password }),
      signal: AbortSignal.timeout(12000),
    });
    if (result.status === 403) return formError(403);
    if (result.status !== 201) return formError(502);
    return Response.json({ ok: true }, { status: 201 });
  } catch {
    return formError(502);
  }
}
