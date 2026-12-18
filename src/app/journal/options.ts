import type { SupabaseClient } from "@supabase/supabase-js";
import type { LogFormOptions } from "./LogForm";
import type { FriendHandle } from "@/components/MentionTextarea";

/** Terpenes (with their feelings and smells), feelings and activities for the log form. */
export async function loadLogOptions(supabase: SupabaseClient): Promise<LogFormOptions> {
  const [terpenes, effects, activities, friends] = await Promise.all([
    supabase
      .from("terpenes")
      .select("id, name, color, smells, terpene_effects (effect_id)")
      .order("onboarding", { ascending: false })
      .order("id"),
    supabase.from("effects").select("id, name").order("id"),
    supabase.from("activities").select("id, name").order("onboarding", { ascending: false }).order("id"),
    supabase.rpc("my_friend_handles"),
  ]);
  type TerpeneRow = { id: number; name: string; color: string | null; smells: string[] | null; terpene_effects: { effect_id: number }[] };
  return {
    terpenes: ((terpenes.data ?? []) as TerpeneRow[]).map((t) => ({
      id: t.id,
      name: t.name,
      color: t.color,
      smells: t.smells ?? [],
      effectIds: t.terpene_effects.map((te) => te.effect_id),
    })),
    effects: effects.data ?? [],
    activities: activities.data ?? [],
    // Friends you can @-mention in your notes (empty until the ads-and-mentions SQL is run).
    friends: (friends.data ?? []) as FriendHandle[],
  };
}
