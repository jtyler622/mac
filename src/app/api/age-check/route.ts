import { NextResponse } from "next/server";
import { AGE_COOKIE, AGE_COOKIE_MAX_AGE, BIRTHDAY_COOKIE, safeNextPath } from "@/lib/age";

export async function POST(request: Request) {
  const form = await request.formData();
  const next = safeNextPath(form.get("next"));
  if (form.get("answer") !== "yes") {
    return NextResponse.redirect(new URL("/age-check/sorry", request.url), 303);
  }
  const response = NextResponse.redirect(new URL(next, request.url), 303);
  response.cookies.set(AGE_COOKIE, "1", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: AGE_COOKIE_MAX_AGE,
    path: "/",
  });
  // The birthday is now asked at sign-up; clear one remembered from the old age check.
  response.cookies.delete(BIRTHDAY_COOKIE);
  return response;
}
