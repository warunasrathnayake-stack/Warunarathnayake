import { NextResponse } from "next/server";
import { getOfficeClient } from "../../../../lib/supabase-auth";
import { adminEmail } from "../../../../lib/registration";

export async function GET(request) {
  const site = process.env.OFFICE_SITE_URL || new URL(request.url).origin;
  const code = new URL(request.url).searchParams.get("code");
  const supabase = await getOfficeClient(true);
  if (code && supabase) {
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error && data.user?.email?.toLowerCase() === adminEmail && data.user.email_confirmed_at) {
      return NextResponse.redirect(new URL("/admin", site));
    }
    if (!error) await supabase.auth.signOut({ scope: "local" });
  }
  return NextResponse.redirect(new URL("/admin?status=link-error", site));
}
