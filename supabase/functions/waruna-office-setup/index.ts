import { createClient } from "npm:@supabase/supabase-js@2.100.0";

const reply = (status: number) => Response.json({ ok: status === 201 }, {
  status, headers: { "Cache-Control": "no-store" },
});

Deno.serve(async request => {
  if (request.method !== "POST") return reply(405);
  let input;
  try {
    const body = await request.text();
    if (body.length > 1024) return reply(413);
    input = JSON.parse(body);
  } catch {
    return reply(400);
  }
  const token = input?.token;
  const password = input?.password;
  if (typeof token !== "string" || !/^[a-f0-9]{64}$/.test(token) ||
      typeof password !== "string" || password.length < 14 ||
      new TextEncoder().encode(password).length > 72) return reply(400);

  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) return reply(503);

  try {
    const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
    const claimId = crypto.randomUUID();
    const { data: email, error: claimError } = await supabase.rpc("claim_waruna_office_setup", {
      p_token: token, p_claim: claimId,
    });
    if (claimError) return reply(502);
    if (!email) return reply(403);

    const { data, error } = await supabase.auth.admin.createUser({
      email, password, email_confirm: true,
    });
    const { data: finished, error: finishError } = await supabase.rpc("finish_waruna_office_setup", {
      p_claim: claimId, p_success: Boolean(data?.user && !error),
    });
    if (finishError || !finished || error || !data?.user) return reply(502);
    return reply(201);
  } catch {
    return reply(502);
  }
});
