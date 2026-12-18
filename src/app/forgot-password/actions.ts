"use server";

import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { type FormState, text } from "@/lib/forms";

async function siteUrl() {
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL;
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? "https";
  return `${proto}://${host}`;
}

/** Emails a link to choose a new password. Says the same thing whether or not the email has an account. */
export async function sendResetLink(_prev: FormState, form: FormData): Promise<FormState & { sent?: boolean }> {
  const values = { email: text(form, "email").toLowerCase() };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email)) return { error: "Enter a valid email address.", values };
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(values.email, {
    redirectTo: `${await siteUrl()}/auth/confirm?next=/reset-password`,
    captchaToken: text(form, "cf-turnstile-response") || undefined,
  });
  if (error?.code === "captcha_failed") return { error: "Please complete the robot check.", values };
  if (error?.code === "over_email_send_rate_limit") return { error: "Too many emails just now. Wait a minute and try again.", values };
  if (error) console.error("resetPasswordForEmail failed", error);
  return { sent: true, values };
}
