"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export async function addToTry(strainId: number): Promise<{ error?: string }> {
  if (!Number.isInteger(strainId)) return { error: "Pick a strain." };
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) return { error: "Please sign in again." };
  const { error } = await supabase
    .from("try_list")
    .upsert({ user_id: auth.claims.sub, strain_id: strainId }, { onConflict: "user_id,strain_id", ignoreDuplicates: true });
  if (error) return { error: "We couldn't add that strain. Please try again." };
  revalidatePath("/try");
  return {};
}

export async function removeFromTry(itemId: number): Promise<{ error?: string }> {
  if (!Number.isInteger(itemId)) return { error: "Not found." };
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) return { error: "Please sign in again." };
  const { error } = await supabase.from("try_list").delete().eq("id", itemId).eq("user_id", auth.claims.sub);
  if (error) return { error: "We couldn't remove that strain. Please try again." };
  revalidatePath("/try");
  return {};
}
