"use server";

import { redirect } from "next/navigation";
import { HOME_PATH } from "@/lib/home";
import { createClient } from "@/lib/supabase/server";
import { type FormState } from "@/lib/forms";
import { MIN_PASSWORD_LENGTH } from "@/lib/validation";

/** Sets a new password for the person who opened the reset link (it signed them in). */
export async function setNewPassword(_prev: FormState, form: FormData): Promise<FormState> {
  const password = String(form.get("password") ?? "");
  if (password.length < MIN_PASSWORD_LENGTH) return { error: `Passwords need at least ${MIN_PASSWORD_LENGTH} characters.` };
  if (password !== String(form.get("confirmPassword") ?? "")) return { error: "Those passwords don't match." };
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) return { error: "That reset link has expired. Ask for a new one." };
  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    if (error.code === "same_password") return { error: "That's your current password. Pick a new one." };
    if (error.code === "weak_password") return { error: "Pick a stronger password." };
    return { error: "We couldn't change your password. Please try again." };
  }
  redirect(`${HOME_PATH}?password=changed`);
}
