import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/utils/supabase/server";

/**
 * Lands here from the confirmation and password reset emails. Handles both link formats
 * Supabase sends. A reset goes on to choose the new password, anything else to the app.
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;

  const supabase = await createClient();
  const onwards = (recovery: boolean) => NextResponse.redirect(`${origin}${recovery ? "/new-password" : "/"}`);

  if (code) {
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    // The type is lost when the link comes by way of the Site URL; the exchange still knows it.
    const redirectType = (data as { redirectType?: string | null }).redirectType;
    if (!error) return onwards(type === "recovery" || redirectType === "recovery");
  } else if (tokenHash && type) {
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    if (!error) return onwards(type === "recovery");
  }

  return NextResponse.redirect(`${origin}/login?notice=link-expired`);
}
