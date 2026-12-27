"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { MAX_GOALS } from "@/lib/terpene-profile";

/** Saves the feelings someone is after (the same picks as "Likes to feel" on their profile). */
export async function saveFeelings(effectIds: number[]): Promise<{ error?: string }> {
  if (
    !Array.isArray(effectIds) ||
    effectIds.length < 1 ||
    effectIds.length > MAX_GOALS ||
    new Set(effectIds).size !== effectIds.length ||
    !effectIds.every((id) => Number.isInteger(id) && id > 0)
  ) {
    return { error: `Pick 1 to ${MAX_GOALS} feelings.` };
  }
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) return { error: "Please sign in again." };
  const userId = auth.claims.sub;

  // Write the new picks over the old ones first, so a failure never leaves someone with none.
  const { error } = await supabase
    .from("profile_picks")
    .upsert(effectIds.map((id, i) => ({ user_id: userId, kind: "effect", effect_id: id, rank: i + 1 })), { onConflict: "user_id,kind,rank" });
  if (error) return { error: "We couldn't save your feelings. Please try again." };
  const { error: extra } = await supabase
    .from("profile_picks")
    .delete()
    .eq("user_id", userId)
    .eq("kind", "effect")
    .gt("rank", effectIds.length);
  if (extra) return { error: "We couldn't save your feelings. Please try again." };
  revalidatePath("/journal");
  revalidatePath("/profile");
  return {};
}
