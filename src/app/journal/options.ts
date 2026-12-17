import type { SupabaseClient } from "@supabase/supabase-js";
import type { LogFormOptions } from "./LogForm";

/** Terpenes, feelings and activities for the log form. */
export async function loadLogOptions(supabase: SupabaseClient): Promise<LogFormOptions> {
  const [terpenes, effects, activities] = await Promise.all([
    supabase.from("terpenes").select("id, name, color").order("onboarding", { ascending: false }).order("id"),
    supabase.from("effects").select("id, name").order("id"),
    supabase.from("activities").select("id, name").order("onboarding", { ascending: false }).order("id"),
  ]);
  return { terpenes: terpenes.data ?? [], effects: effects.data ?? [], activities: activities.data ?? [] };
}
