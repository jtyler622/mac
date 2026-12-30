"use server";

import { splitBrand } from "@/lib/brands";
import { createClient } from "@/lib/supabase/server";

/**
 * Adds a free-typed strain name (or finds the existing one). Runs on the server with the signed-in session.
 * A brand typed in front ("Jungle Boys Wedding Cake") comes back apart, unless the whole text is a strain on the list.
 */
export async function addStrain(name: string): Promise<{ id: number; name: string; brand: string | null } | { error: string }> {
  const typed = (typeof name === "string" ? name : "").replace(/\s+/g, " ").trim();
  const split = splitBrand(typed);
  if (typed.length < 2 || (split?.rest ?? typed).length > 60) return { error: "Strain names are 2 to 60 characters." };
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) return { error: "Please sign in again to add a strain." };
  let clean = typed;
  let brand: string | null = null;
  if (split) {
    const { data: hits } = await supabase.rpc("search_strains", { query: typed, max_results: 1 });
    const whole = (hits as { name: string }[] | null)?.[0]?.name.toLowerCase() === typed.toLowerCase();
    if (!whole) [clean, brand] = [split.rest, split.brand];
  }
  const { data, error } = await supabase.rpc("add_strain", { strain_name: clean });
  if (error || !data) {
    const msg = error?.message ?? "";
    if (msg.includes("not allowed")) return { error: "That name isn't allowed. Please pick a different one." };
    if (msg.includes("Not signed in")) return { error: "Please sign in again to add a strain." };
    return { error: `We couldn't add that strain. Please try again. (${msg || "no reply"})` };
  }
  return { id: Number(data), name: clean, brand };
}
