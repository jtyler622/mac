"use server";

import { HOME_PATH } from "@/lib/home";

import { redirect } from "next/navigation";
import { safeNextPath } from "@/lib/age";
import { setupDone } from "@/lib/setup";
import { createClient } from "@/lib/supabase/server";
import { supabaseConfigured } from "@/lib/supabase/config";
import { type FormState, text } from "@/lib/forms";

export async function signIn(_prev: FormState, form: FormData): Promise<FormState> {
  const values = { email: text(form, "email").toLowerCase() };
  const password = String(form.get("password") ?? "");
  if (!values.email || !password) return { error: "Enter your email and password.", values };
  if (!supabaseConfigured) return { error: "Sign-in isn't switched on yet.", values };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: values.email,
    password,
    options: { captchaToken: text(form, "cf-turnstile-response") || undefined },
  });
  if (error) {
    if (error.code === "email_not_confirmed") {
      return { error: "Confirm your email first. Check your inbox for the link.", values };
    }
    if (error.code === "captcha_failed") return { error: "Please complete the robot check.", values };
    return { error: "That email and password don't match.", values };
  }

  const next = safeNextPath(text(form, "next") || HOME_PATH);
  // Not through the profile setup yet: do that first, then carry on to where they were going.
  if (!setupDone(data.user.user_metadata)) redirect(next === "/" ? "/onboarding" : `/onboarding?next=${encodeURIComponent(next)}`);
  redirect(next);
}
