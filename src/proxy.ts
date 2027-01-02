import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { AGE_COOKIE } from "@/lib/age";
import { isMembersOnly } from "@/lib/members-only";
import { updateSession } from "@/lib/supabase/session";

// Pages that work without passing the age gate first.
// Privacy, Terms and the Disclaimer stay readable for everyone, including Google's app review.
// Invite links open first and ask for age right after (and phones can read the name for the link preview).
const NO_AGE_GATE = ["/join/", "/age-check", "/api/", "/auth/", "/privacy", "/termsofservice", "/terms", "/disclaimer"];
// Pages a Google sign-up can see before finishing on /welcome.
const BEFORE_PROFILE = ["/join/", "/welcome", "/age-check", "/api/", "/auth/", "/reset-password", "/privacy", "/termsofservice", "/terms", "/disclaimer"];
// Pages someone can still open before finishing the profile setup.
const BEFORE_SETUP = [...BEFORE_PROFILE, "/onboarding", "/contact"];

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
  const { response, userId, needsProfile, needsSetup } = await updateSession(request);
  // Logging a strain or writing a post is what asks a visitor to make an account.
  if (!userId && (path.startsWith("/journal/new") || path.startsWith("/posts/new"))) {
    return redirectTo(request, "/sign-up", here);
  }
  if (!userId && (isMembersOnly(path) || path.startsWith("/welcome"))) {
    return redirectTo(request, "/sign-in", here);
  }
  // 3. Signed in with Google but no name, username or birthday yet: finish that first.
  if (needsProfile && !startsWithAny(path, BEFORE_PROFILE)) {
    const to = redirectTo(request, "/welcome", path.startsWith("/sign-") || path === "/" ? "/onboarding" : here);
    // Keep any refreshed sign-in cookies.
    response.cookies.getAll().forEach((c) => to.cookies.set(c));
    return to;
  }
  // 4. Every member, old and new, goes through the profile setup once (JT, 2026-12-30).
  // Only when opening a page, so nobody loses a post or comment they're in the middle of sending.
  if (needsSetup && !needsProfile && ["GET", "HEAD"].includes(request.method) && !startsWithAny(path, BEFORE_SETUP)) {
    const to = redirectTo(request, "/onboarding", path.startsWith("/sign-") ? undefined : here);
    response.cookies.getAll().forEach((c) => to.cookies.set(c));
    return to;
  }
  return response;
}

export const config = {
  // Skip Next.js internals and files like images.
  matcher: ["/((?!_next/|favicon.ico|.*\\.[a-zA-Z0-9]+$).*)"],
};
