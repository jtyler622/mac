import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { AGE_COOKIE } from "@/lib/age";
import { updateSession } from "@/lib/supabase/session";

// Pages that work without passing the age gate first.
// Privacy, Terms and the Disclaimer stay readable for everyone, including Google's app review.
const NO_AGE_GATE = ["/age-check", "/api/", "/auth/", "/privacy", "/termsofservice", "/terms", "/disclaimer"];
// Pages a Google sign-up can see before finishing on /welcome.
const BEFORE_PROFILE = ["/welcome", "/age-check", "/api/", "/auth/", "/reset-password", "/privacy", "/termsofservice", "/terms", "/disclaimer"];
// Pages that need a signed-in user.
// The Feed, Posts and the Terpene Library are open to visitors (JT, 2026-12-17).
const SIGNED_IN_ONLY = ["/reset-password", "/onboarding", "/profile", "/journal", "/log/", "/try", "/friends", "/u/", "/points", "/rooms", "/contact", "/posts/reports", "/posts/420bot"];

const startsWithAny = (path: string, prefixes: string[]) => prefixes.some((p) => path.startsWith(p));

function redirectTo(request: NextRequest, pathname: string, next?: string) {
  const url = request.nextUrl.clone();
  url.pathname = pathname;
  url.search = next && next !== "/" ? `?next=${encodeURIComponent(next)}` : "";
  return NextResponse.redirect(url);
}

export async function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  const here = path + request.nextUrl.search;

  // 1. Every page sits behind the 21+ age gate until the visitor confirms their age.
  if (!startsWithAny(path, NO_AGE_GATE) && request.cookies.get(AGE_COOKIE)?.value !== "1") {
    return redirectTo(request, "/age-check", here);
  }

  // 2. Keep the sign-in session fresh, and send signed-out visitors to sign in.
  const { response, userId, needsProfile } = await updateSession(request);
  // Logging a strain or writing a post is what asks a visitor to make an account.
  if (!userId && (path.startsWith("/journal/new") || path.startsWith("/posts/new"))) {
    return redirectTo(request, "/sign-up", here);
  }
  if (!userId && (startsWithAny(path, SIGNED_IN_ONLY) || path.startsWith("/welcome"))) {
    return redirectTo(request, "/sign-in", here);
  }
  // 3. Signed in with Google but no name, username or birthday yet: finish that first.
  if (needsProfile && !startsWithAny(path, BEFORE_PROFILE)) {
    const to = redirectTo(request, "/welcome", path.startsWith("/sign-") || path === "/" ? "/onboarding" : here);
    // Keep any refreshed sign-in cookies.
    response.cookies.getAll().forEach((c) => to.cookies.set(c));
    return to;
  }
  return response;
}

export const config = {
  // Skip Next.js internals and files like images.
  matcher: ["/((?!_next/|favicon.ico|.*\\.[a-zA-Z0-9]+$).*)"],
};
