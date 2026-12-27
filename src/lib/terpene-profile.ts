import type { LibraryTerpene } from "./terpenes";

/** What "My Terpene Profile" needs from one journal entry. */
export type ProfileLog = { hearts: number | null; terpenes: string[]; effects: string[] };

export type TerpeneMatch = {
  id: number;
  name: string;
  color: string | null;
  /** The person's feelings this terpene matches, in the order they picked them. */
  hits: { feeling: string; /** false when only their own journal shows it. */ known: boolean }[];
  /** Everything else it's known for. */
  others: string[];
  /** Journal entries that list this terpene. */
  logs: number;
  /** Which of their feelings came up in those entries, and in how many, most first. */
  felt: { feeling: string; count: number }[];
};

export const MAX_GOALS = 3;
/** Fewer entries than this is luck, not a pattern. */
const MIN_LOGS = 2;

/** A terpene that isn't known for a feeling needs more entries: some terpenes are in nearly every strain. */
const MIN_LOGS_UNKNOWN = 3;

/** Effect names turned into words that fit "To feel …". */
const FEEL_WORDS: Record<string, string> = {
  Relax: "relaxed",
  Calming: "calm",
  "Anti-Anxiety": "less anxious",
  "Anti-Appetite": "less hungry",
  "Anti-Pain": "less achy",
  Grounding: "grounded",
  Clarity: "clear-headed",
  Stimulating: "stimulated",
  Sedative: "sedated",
};
export const feelWord = (effect: string) => FEEL_WORDS[effect] ?? effect.toLowerCase();

/** The feelings that come up most on strains they gave 4 or 5 hearts, for people who haven't picked any. */
export function feelingsFromLogs(logs: ProfileLog[]): string[] {
  const counts = new Map<string, number>();
  for (const log of logs) {
    if ((log.hearts ?? 0) < 4) continue;
    for (const f of new Set(log.effects)) counts.set(f, (counts.get(f) ?? 0) + 1);
  }
  return [...counts]
    .filter(([, n]) => n >= MIN_LOGS)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, MAX_GOALS)
    .map(([name]) => name);
}

/**
 * The terpenes that best fit the feelings someone is after. What a terpene is known
 * for gets it on the list; their own journal moves it up or down. Each pick makes the
 * feelings it covers count for less, so every feeling gets a terpene where one exists.
 */
export function matchTerpenes(library: LibraryTerpene[], goals: string[], logs: ProfileLog[], count = 3): TerpeneMatch[] {
  const candidates = library.map((t) => {
    const mine = logs.filter((l) => l.terpenes.includes(t.name));
    const feltCount = (g: string) => mine.filter((l) => l.effects.includes(g)).length;
    const rated = mine.flatMap((l) => (l.hearts ? [l.hearts] : []));
    const average = rated.length >= MIN_LOGS ? rated.reduce((a, b) => a + b, 0) / rated.length : null;
    const perGoal = goals.map((g) => {
      const n = feltCount(g);
      const known = t.known_for.includes(g);
      const rate = mine.length > 0 ? n / mine.length : 0;
      const proven = known ? n >= MIN_LOGS : n >= MIN_LOGS_UNKNOWN && rate >= 0.5;
      return { goal: g, n, known, hit: known || proven, points: (known ? 1 : 0) + (proven ? rate * (known ? 1 : 0.5) : 0) };
    });
    return { t, mine, perGoal, liking: average === null ? 0 : (average - 3) * 0.25 };
  });

  const left = candidates.filter((c) => c.perGoal.some((g) => g.hit));
  const covered = new Set<string>();
  const picked: typeof left = [];
  while (picked.length < count && left.length > 0) {
    const score = (c: (typeof left)[number]) =>
      c.perGoal.reduce((sum, g) => sum + (g.hit ? g.points * (covered.has(g.goal) ? 0.2 : 1) : 0), 0) + c.liking;
    left.sort(
      (a, b) =>
        score(b) - score(a) ||
        Number(b.t.in_my_profile) - Number(a.t.in_my_profile) ||
        b.t.reports - a.t.reports ||
        a.t.name.localeCompare(b.t.name),
    );
    const next = left.shift()!;
    next.perGoal.forEach((g) => g.points >= 1 && covered.add(g.goal));
    picked.push(next);
  }

  return picked.map(({ t, mine, perGoal }) => {
    const hits = perGoal.filter((g) => g.hit).map((g) => ({ feeling: g.goal, known: g.known }));
    return {
      id: t.terpene_id,
      name: t.name,
      color: t.color,
      hits,
      others: t.known_for.filter((k) => !hits.some((h) => h.feeling === k)),
      logs: mine.length,
      felt: perGoal.filter((g) => g.n > 0).sort((a, b) => b.n - a.n).map((g) => ({ feeling: g.goal, count: g.n })),
    };
  });
}
