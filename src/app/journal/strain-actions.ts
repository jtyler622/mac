"use server";

import { createClient } from "@/lib/supabase/server";

/** Adds a free-typed strain name (or finds the existing one). Runs on the server with the signed-in session. */
export async function addStrain(name: string): Promise<{ id: number; name: string } | { error: string }> {
  const clean = (name ?? "").replace(/\s+/g, " ").trim();
  if (clean.length < 2 || clean.length > 60) return { error: "Strain names are 2 to 60 characters." };
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) return { error: "Please sign in again to add a strain." };
  const { data, error } = await supabase.rpc("add_strain", { strain_name: clean });
  if (error || !data) {
    const msg = error?.message ?? "";
    if (msg.includes("not allowed")) return { error: "That name isn't allowed. Please pick a different one." };
    if (msg.includes("Not signed in")) return { error: "Please sign in again to add a strain." };
    return { error: `We couldn't add that strain. Please try again. (${msg || "no reply"})` };
  }
  return { id: Number(data), name: clean };
}
