import { NextResponse } from "next/server";
import { AGE_COOKIE, AGE_COOKIE_MAX_AGE, MIN_AGE, ageOn, safeNextPath } from "@/lib/age";

export async function POST(request: Request) {
  const form = await request.formData();
  const year = Number(form.get("year"));
  const month = Number(form.get("month"));
  const day = Number(form.get("day"));
  const next = safeNextPath(form.get("next"));

  const age = ageOn(year, month, day);
  if (age === null) {
    return NextResponse.redirect(new URL("/age-check?invalid=1", request.url), 303);
  }
  if (age < MIN_AGE) {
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
  return response;
}
