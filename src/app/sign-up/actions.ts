"use server";

import { cookies, headers } from "next/headers";
import { BIRTHDAY_COOKIE } from "@/lib/age";
import { redirect } from "next/navigation";
import { checkInvite, savedInvite } from "@/lib/invite";
import { createClient } from "@/lib/supabase/server";
import { supabaseConfigured } from "@/lib/supabase/config";
import { type FormState, text } from "@/lib/forms";
import { checkSignUp, isoDate } from "@/lib/validation";

async function siteUrl() {
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL;
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? "https";
  return `${proto}://${host}`;
}

export async function signUp(_prev: FormState, form: FormData): Promise<FormState> {
  const values = {
    displayName: text(form, "displayName"),
    username: text(form, "username"),
    email: text(form, "email").toLowerCase(),
    month: text(form, "month"),
    day: text(form, "day"),
    year: text(form, "year"),
  };
  const password = String(form.get("password") ?? "");
  const year = Number(values.year);
  const month = Number(values.month);
  const day = Number(values.day);

  const problem = checkSignUp({ ...values, password, year, month, day });
  if (problem) return { error: problem, values };
  if (password !== String(form.get("confirmPassword") ?? "")) return { error: "Those passwords don't match.", values };
  if (!supabaseConfigured) return { error: "Sign-up isn't switched on yet.", values };

  const supabase = await createClient();
  const { data: available, error: lookupError } = await supabase.rpc("username_available", {
    name: values.username,
  });
  if (lookupError) return { error: "Something went wrong. Please try again.", values };
  if (!available) return { error: "That username is taken. Try another one.", values };

  // The database checks the invite too; this gives a clear message first.
  const invite = await savedInvite();
  const { needed, inviter, failed } = await checkInvite(invite);
  if (failed) return { error: "Something went wrong. Please try again.", values };
  if (needed && !inviter) return { error: "You need a friend's invite to make an account. Open their link again, then come back here.", values };

  const { data: created, error } = await supabase.auth.signUp({
    email: values.email,
    password,
    options: {
      emailRedirectTo: `${await siteUrl()}/auth/confirm?next=/onboarding`,
      captchaToken: text(form, "cf-turnstile-response") || undefined,
      data: {
        username: values.username,
        display_name: values.displayName,
        birthday: isoDate(year, month, day),
        ...(inviter ? { invite_code: invite } : {}),
      },
    },
  });
  if (error) {
    if (error.code === "user_already_exists") {
      return { error: "That email already has an account. Try signing in.", values };
    }
    if (error.code === "weak_password") {
      return { error: "Pick a stronger password.", values };
    }
    if (error.code === "captcha_failed") {
      return { error: "Please complete the robot check.", values };
    }
    return { error: "We couldn't create your account. Please try again.", values };
  }
  // Supabase doesn't say when an email is already registered (and sends no email); it returns
  // a user with no identities instead. Tell the person, rather than "check your email".
  if (created.user && (created.user.identities?.length ?? 0) === 0) {
    return { error: "That email already has an account. Sign in instead, or use Continue with Google.", values };
  }
  // The birthday is on the account now, so the browser no longer needs it.
  (await cookies()).delete(BIRTHDAY_COOKIE);
  redirect(`/sign-up/check-email?email=${encodeURIComponent(values.email)}`);
}
