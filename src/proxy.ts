import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { AGE_COOKIE } from "@/lib/age";

// Every page sits behind the 21+ age gate until the visitor confirms their age.
export function proxy(request: NextRequest) {
  if (request.cookies.get(AGE_COOKIE)?.value === "1") {
    return NextResponse.next();
  }
  const url = request.nextUrl.clone();
  const next = request.nextUrl.pathname + request.nextUrl.search;
  url.pathname = "/age-check";
  url.search = next === "/" ? "" : `?next=${encodeURIComponent(next)}`;
  return NextResponse.redirect(url);
}

export const config = {
  // Skip the gate itself, API routes, Next.js internals and files like images.
  matcher: ["/((?!age-check|api/|_next/|favicon.ico|.*\\.[a-zA-Z0-9]+$).*)"],
};
