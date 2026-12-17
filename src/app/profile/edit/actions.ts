"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { type FormState, text } from "@/lib/forms";
import { USERNAME_PATTERN } from "@/lib/validation";

export async function updateProfile(_prev: FormState, form: FormData): Promise<FormState> {
  const values = {
    displayName: text(form, "displayName"),
    username: text(form, "username"),
    avatarId: text(form, "avatarId"),
  };
  if (!values.displayName || values.displayName.length > 60) {
    return { error: "Enter your name (up to 60 characters).", values };
  }
  if (!USERNAME_PATTERN.test(values.username)) {
    return { error: "Usernames are 3 to 24 letters, numbers, dots or underscores.", values };
  }
  const avatarId = values.avatarId ? Number(values.avatarId) : null;
  if (avatarId !== null && !Number.isInteger(avatarId)) return { error: "Pick an avatar.", values };

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) redirect("/sign-in?next=/profile/edit");

  const { error } = await supabase
    .from("profiles")
    .update({ display_name: values.displayName, username: values.username, avatar_id: avatarId })
    .eq("id", auth.claims.sub);
  if (error) {
    if (error.code === "23505") return { error: "That username is taken. Try another one.", values };
    return { error: "We couldn't save your changes. Please try again.", values };
  }
  redirect("/profile");
}
