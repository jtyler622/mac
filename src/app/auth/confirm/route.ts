import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { safeNextPath } from "@/lib/age";
import { createClient } from "@/lib/supabase/server";

// The link in the confirm-email message lands here. It signs the user in and
// sends them on to onboarding. Two link styles work:
//   - Supabase's default email: Supabase checks the link, then sends the user here with `?code=`.
//   - A custom email template (needs custom SMTP): `?token_hash=...&type=email`.
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const code = params.get("code");
  const tokenHash = params.get("token_hash");
  const type = params.get("type") as EmailOtpType | null;
  const next = safeNextPath(params.get("next") ?? "/onboarding");

  const supabase = await createClient();
  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(next, request.url));
  } else if (tokenHash && type) {
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    if (!error) return NextResponse.redirect(new URL(next, request.url));
  }
  return NextResponse.redirect(new URL("/sign-in?link=expired", request.url));
}
