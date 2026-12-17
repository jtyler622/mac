import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { AGE_COOKIE } from "@/lib/age";
import { updateSession } from "@/lib/supabase/session";

// Pages that work without passing the age gate first.
const NO_AGE_GATE = ["/age-check", "/api/", "/auth/"];
// Pages that need a signed-in user.
const SIGNED_IN_ONLY = ["/onboarding", "/profile", "/journal", "/try", "/friends", "/feed", "/u/", "/terpenes", "/points"];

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
  const { response, userId } = await updateSession(request);
  if (!userId && startsWithAny(path, SIGNED_IN_ONLY)) {
    return redirectTo(request, "/sign-in", here);
  }
  return response;
}

export const config = {
  // Skip Next.js internals and files like images.
  matcher: ["/((?!_next/|favicon.ico|.*\\.[a-zA-Z0-9]+$).*)"],
};
