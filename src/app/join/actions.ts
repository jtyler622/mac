"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AGE_COOKIE } from "@/lib/age";
import { type FormState, text } from "@/lib/forms";
import { checkInvite, readCode, saveInvite } from "@/lib/invite";

/** The invite page's two buttons. Either way the invite is remembered for when they make an account. */
export async function acceptInvite(form: FormData) {
  await saveInvite(readCode(text(form, "code")));
  const to = form.get("go") === "look" ? "/feed" : "/sign-up";
  // Straight to the age check when it's still ahead, so the address (and where to go next) is right.
  const ageChecked = (await cookies()).get(AGE_COOKIE)?.value === "1";
  redirect(ageChecked ? to : `/age-check?next=${encodeURIComponent(to)}`);
}

/** The code box on sign-up, for someone who arrived without opening an invite link. */
export async function enterInvite(_prev: FormState, form: FormData): Promise<FormState> {
  const typed = text(form, "invite");
  const code = readCode(typed);
  if (!code) return { error: "Enter the code or paste the whole link.", values: { invite: typed } };
  const { inviter, failed } = await checkInvite(code);
  if (failed) return { error: "We couldn't check that just now. Please try again.", values: { invite: typed } };
  if (!inviter) return { error: "We don't know that code. Check it with the friend who sent it.", values: { invite: typed } };
  await saveInvite(code);
  redirect(form.get("from") === "welcome" ? "/welcome" : "/sign-up");
}
