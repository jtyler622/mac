import type { SupabaseClient } from "@supabase/supabase-js";
import type { JarCheckIn, JarFacts } from "@/lib/jar";

export type Jar = Omit<JarFacts, "strain"> & {
  id: number;
  logId: number | null;
  strainId: number;
  strain: string;
  openedAt: string;
  /** Feelings to offer first. */
  likely: string[];
  /** The entry's own "How do you feel?" is still coming, and its answer is the first check-in. */
  asksSoon: boolean;
  /** That answer, when it just came in and isn't counted as a check-in yet. */
  firstAnswer: { at: string; feelings: string[] } | null;
};
export type DayOff = { day: string; feelings: string[] };
export type Jars = { open: Jar[]; daysOff: DayOff[] };

type Row = {
  id: number; log_id: number | null; strain_id: number; opened_at: string; closed_at: string | null;
  strains: { name: string } | null;
  jar_check_ins: { day: string; hour: number; effect_ids: number[] }[];
};

/** The feelings nearly everyone knows, for a strain we know nothing about yet. */
const COMMON = ["Relax", "Happy", "Creative", "Sleepy", "Hungry"];
const MAX_JARS = 6;

/** Someone's open jars, the one they touched last first. Null until supabase-m36-in-my-jar.sql has run. */
export async function loadJars(
  supabase: SupabaseClient,
  userId: string,
  about: { effects: { id: number; name: string }[]; goals: string[]; entries: Map<number, { terpenes: string[]; feelings: string[] }>; knownFor: Map<string, string[]> },
): Promise<Jars | null> {
  const soon = new Date(Date.now() - 86400000).toISOString();
  const [{ data, error }, { data: off }, { data: asking }] = await Promise.all([
    supabase.from("jars").select("id, log_id, strain_id, opened_at, closed_at, strains (name), jar_check_ins (day, hour, effect_ids)")
      .eq("user_id", userId).order("id", { ascending: false }).limit(40),
    supabase.from("jar_check_ins").select("day, effect_ids").eq("user_id", userId).is("jar_id", null).order("day", { ascending: false }).limit(3),
    supabase.from("check_ins").select("log_id, done_at").eq("user_id", userId).gt("ask_at", soon),
  ]);
  if (error) return null;
  const nameOf = new Map(about.effects.map((e) => [e.id, e.name]));
  const names = (ids: number[]) => ids.flatMap((id) => nameOf.get(id) ?? []);
  const checkIns = (r: Row): JarCheckIn[] =>
    r.jar_check_ins.map((c) => ({ day: c.day, hour: c.hour, feelings: names(c.effect_ids) })).filter((c) => c.feelings.length).sort((a, b) => a.day.localeCompare(b.day));

  const rows = (data ?? []) as unknown as Row[];
  const touched = (r: Row) => [r.opened_at.slice(0, 10), ...r.jar_check_ins.map((c) => c.day)].sort().at(-1)!;
  const open = rows.filter((r) => !r.closed_at).sort((a, b) => touched(b).localeCompare(touched(a)) || b.id - a.id).slice(0, MAX_JARS);
  const finished = rows.filter((r) => r.closed_at && r.jar_check_ins.length).sort((a, b) => b.closed_at!.localeCompare(a.closed_at!));
  const { data: others } = open.length ? await supabase.rpc("jar_others", { strain_ids: open.map((r) => r.strain_id) }) : { data: [] };
  const othersOf = new Map(((others ?? []) as { strain_id: number; members: number; feelings: { name: string; count: number }[] }[]).map((o) => [Number(o.strain_id), o]));
  const asked = new Map(((asking ?? []) as { log_id: number; done_at: string | null }[]).map((a) => [Number(a.log_id), a.done_at]));

  return {
    daysOff: ((off ?? []) as { day: string; effect_ids: number[] }[]).map((d) => ({ day: d.day, feelings: names(d.effect_ids) })),
    open: open.map((r) => {
      const entry = r.log_id ? about.entries.get(Number(r.log_id)) : undefined;
      const terpenes = entry?.terpenes ?? [];
      const knownFor = [...new Set(terpenes.slice(0, 3).flatMap((t) => (about.knownFor.get(t) ?? []).slice(0, 1)))];
      const mine = checkIns(r);
      const last = finished.find((f) => f.strain_id !== r.strain_id);
      const o = othersOf.get(Number(r.strain_id));
      const known = new Set(about.effects.map((e) => e.name));
      return {
        id: r.id, logId: r.log_id, strainId: Number(r.strain_id), strain: r.strains?.name ?? "Unknown strain", openedAt: r.opened_at,
        checkIns: mine, terpenes, knownFor,
        others: o ? { members: o.members, feelings: o.feelings } : null,
        last: last ? { strain: last.strains?.name ?? "your last strain", checkIns: checkIns(last) } : null,
        likely: [...new Set([...mine.toReversed().flatMap((c) => c.feelings), ...(entry?.feelings ?? []), ...about.goals, ...knownFor, ...COMMON])].filter((f) => known.has(f)).slice(0, 5),
        asksSoon: mine.length === 0 && asked.get(Number(r.log_id)) === null,
        firstAnswer: mine.length === 0 && asked.get(Number(r.log_id)) && entry?.feelings.length ? { at: asked.get(Number(r.log_id))!, feelings: entry.feelings } : null,
      };
    }),
  };
}
