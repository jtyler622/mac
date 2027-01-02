import type { SupabaseClient } from "@supabase/supabase-js";

export type CheckInEntry = {
  id: number;
  /** Logged in the last 24 hours. */
  recent: boolean;
  strainName: string;
  hearts: number | null;
  notes: string;
  smells: string[];
  effectIds: number[];
  /** Smells that go with this strain's terpenes, for quick picks. */
  likelySmells: string[];
  allSmells: string[];
};

/** "Clove" and "Cloves" are one quick pick. */
const noPlurals = (list: string[]) => {
  const bare = (x: string) => x.toLowerCase().replace(/s$/, "");
  return list.filter((x, i) => list.findIndex((y) => bare(y) === bare(x)) === i);
};

/** One of the person's own entries, with what the smell and feeling questions need. Null if it isn't theirs. */
export async function loadCheckInEntry(supabase: SupabaseClient, logId: number, userId: string): Promise<CheckInEntry | null> {
  const [{ data }, { data: terpenes }] = await Promise.all([
    supabase
      .from("strain_logs")
      .select("id, created_at, hearts, notes, smells, strains (name), log_tags (id, kind, terpene_id, effect_id)")
      .eq("id", logId)
      .eq("user_id", userId)
      .order("id", { referencedTable: "log_tags" })
      .maybeSingle(),
    supabase.from("terpenes").select("id, smells"),
  ]);
  type Row = {
    id: number; created_at: string; hearts: number | null; notes: string | null; smells: string[] | null; strains: { name: string } | null;
    log_tags: { kind: string; terpene_id: number | null; effect_id: number | null }[];
  };
  const row = data as unknown as Row | null;
  if (!row) return null;
  const smellsOf = new Map(((terpenes ?? []) as { id: number; smells: string[] | null }[]).map((t) => [t.id, t.smells ?? []]));
  return {
    id: row.id,
    recent: Date.now() - Date.parse(row.created_at) < 86400000,
    strainName: row.strains?.name ?? "Unknown strain",
    hearts: row.hearts,
    notes: row.notes ?? "",
    smells: row.smells ?? [],
    effectIds: row.log_tags.flatMap((t) => (t.kind === "effect" && t.effect_id ? [t.effect_id] : [])),
    likelySmells: noPlurals([...new Set(row.log_tags.flatMap((t) => (t.kind === "terpene" && t.terpene_id ? smellsOf.get(t.terpene_id) ?? [] : [])))]).slice(0, 8),
    allSmells: [...new Set([...smellsOf.values()].flat())].sort(),
  };
}
