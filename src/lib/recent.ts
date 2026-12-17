import type { SupabaseClient } from "@supabase/supabase-js";

export type RecentStrain = { strainId: number; name: string; loggedOn: string; hearts: number | null; brand: string | null; logId: number };

/** The last few different strains someone logged, newest first. */
export async function fetchRecentStrains(supabase: SupabaseClient, userId: string, count = 6): Promise<RecentStrain[]> {
  const { data } = await supabase
    .from("strain_logs")
    .select("id, logged_on, hearts, brand, strains (id, name)")
    .eq("user_id", userId)
    .order("logged_on", { ascending: false })
    .order("id", { ascending: false })
    .limit(40);
  type Row = { id: number; logged_on: string; hearts: number | null; brand: string | null; strains: { id: number; name: string } | null };
  const seen = new Set<number>();
  const out: RecentStrain[] = [];
  for (const r of (data ?? []) as unknown as Row[]) {
    if (!r.strains || seen.has(r.strains.id)) continue;
    seen.add(r.strains.id);
    out.push({ strainId: r.strains.id, name: r.strains.name, loggedOn: r.logged_on, hearts: r.hearts, brand: r.brand, logId: r.id });
    if (out.length >= count) break;
  }
  return out;
}
