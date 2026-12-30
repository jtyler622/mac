"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { BIRTHDAY_COOKIE, MIN_AGE, ageOn, safeNextPath } from "@/lib/age";
import { type FormState, text } from "@/lib/forms";
import { savedInvite } from "@/lib/invite";
import { createClient } from "@/lib/supabase/server";
import { USERNAME_PATTERN, isoDate } from "@/lib/validation";

/** Finishes a Google sign-up: name, username and a 21+ birthday make the profile. */
export async function finishSignUp(_prev: FormState, form: FormData): Promise<FormState> {
  const values = {
    displayName: text(form, "displayName"),
    username: text(form, "username"),
    month: text(form, "month"),
    day: text(form, "day"),
    year: text(form, "year"),
  };
  const [year, month, day] = [values.year, values.month, values.day].map(Number);
  if (!values.displayName || values.displayName.length > 60) return { error: "Enter your name (up to 60 characters).", values };
  if (!USERNAME_PATTERN.test(values.username)) return { error: "Usernames are 3 to 24 letters, numbers, dots or underscores.", values };
  const age = ageOn(year, month, day);
  if (age === null) return { error: "That birthday doesn't look right.", values };

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) redirect("/sign-in");

  if (age < MIN_AGE) {
    // Under 21: remove the half-made account and sign out.
    await supabase.rpc("delete_unfinished_account");
    await supabase.auth.signOut();
    return { error: "Let's Sesh is only for adults 21 and older, so we didn't create an account.", values, };
  }

  const birthday = isoDate(year, month, day);
  const answers = { name: values.displayName, handle: values.username, born: birthday };
  let { data: outcome, error } = await supabase.rpc("finish_sign_up", { ...answers, invite: await savedInvite() });
  // PGRST202: the invite SQL hasn't been run yet, so there's no invite to send.
  if (error?.code === "PGRST202") ({ data: outcome, error } = await supabase.rpc("finish_sign_up", answers));
  if (error?.message === "invite_needed") {
    return { error: "You need a friend's invite to make an account. Open their link again, then come back here.", values };
  }
  if (error) {
    console.error("finish_sign_up failed", error);
    return { error: `We couldn't finish your account. Please try again. (${error.message})`, values };
  }
  if (outcome === "taken") return { error: "That username is taken. Try another one.", values };
  if (outcome === "under_21") return { error: "Let's Sesh is only for adults 21 and older.", values };

  // Mark the sign-in as finished so the site stops sending this account to /welcome.
  await supabase.auth.updateUser({ data: { birthday, username: values.username, display_name: values.displayName } });
  await supabase.auth.refreshSession();
  (await cookies()).delete(BIRTHDAY_COOKIE);
  redirect(safeNextPath(text(form, "next") || "/onboarding"));
}
