import { feelWord } from "./terpene-profile";

/** "In my jar" (JT, 2027-01-02): one strain someone stays on for a while, and what its daily check-ins say. */
export type JarCheckIn = { day: string; hour: number; feelings: string[] };
export type JarFacts = {
  strain: string;
  /** Oldest first. */
  checkIns: JarCheckIn[];
  /** The strain's terpenes on their entry, and what those are known for. */
  terpenes: string[];
  knownFor: string[];
  /** What other members' journals say; null until 3 of them logged feelings for it. */
  others: { members: number; feelings: { name: string; count: number }[] } | null;
  /** The jar they finished before this one. */
  last: { strain: string; checkIns: JarCheckIn[] } | null;
};

type Kind = "terpenes" | "top" | "others" | "time" | "last";

const list = (words: string[]) => (words.length < 2 ? (words[0] ?? "") : `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`);
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const words = (names: string[]) => list(names.map(feelWord));

/** Feelings by how many check-ins had them, most first. */
export function tally(checkIns: JarCheckIn[]) {
  const counts = new Map<string, number>();
  for (const c of checkIns) for (const f of c.feelings) counts.set(f, (counts.get(f) ?? 0) + 1);
  return [...counts].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

/** What came up most, in words. Ties count, so "mostly" stays true. */
function most(checkIns: JarCheckIn[]) {
  const all = tally(checkIns);
  const tied = all.filter((f) => f.count === all[0].count).map((f) => f.name);
  return tied.length > 3 ? "a bit of everything" : words(tied);
}

/** Day is 4 AM to 6 PM. */
const isDay = (c: JarCheckIn) => c.hour >= 4 && c.hour < 18;

/** What there is to tell about this jar, in the order the check-ins bring it up. */
function kinds(f: JarFacts): Kind[] {
  const all: [Kind, boolean][] = [
    ["terpenes", f.terpenes.length > 0],
    ["top", true],
    ["others", f.others !== null],
    ["time", true],
    ["last", f.last !== null && f.last.checkIns.length > 0],
  ];
  return all.filter(([, have]) => have).map(([kind]) => kind);
}

/** What the newest check-in tells them: something different each time. */
export function insight(f: JarFacts): { title: string; text: string } {
  const all = kinds(f);
  const n = f.checkIns.length;
  const mostly = most(f.checkIns);
  switch (all[(n - 1) % all.length]) {
    case "terpenes":
      return {
        title: `What's in ${f.strain}`,
        text: `It usually has ${list(f.terpenes.slice(0, 3))}.${f.knownFor.length ? ` People connect ${f.terpenes.length === 1 ? "it" : "them"} with feeling ${words(f.knownFor.slice(0, 3))}.` : ""}`,
      };
    case "others": {
      const o = f.others!;
      return { title: "How it treats other members", text: `${o.members} members logged how ${f.strain} felt. Most often: ${words(o.feelings.slice(0, 2).map((x) => x.name))}. You: ${mostly}.` };
    }
    case "time": {
      const day = f.checkIns.filter(isDay);
      const night = f.checkIns.filter((c) => !isDay(c));
      if (!day.length || !night.length) {
        const when = day.length ? "before" : "after";
        return { title: day.length ? "A daytime strain for you, so far" : "An evening strain for you, so far", text: `${n === 1 ? "Your check-in was" : `All ${n} check-ins were`} ${when} 6\u00a0PM, mostly ${mostly}.` };
      }
      const [a, b] = [most(day), most(night)];
      return a === b
        ? { title: "Same feeling, day or night", text: `Before and after 6\u00a0PM, you mostly feel ${a}.` }
        : { title: "It changes with the time of day", text: `Before 6\u00a0PM you mostly feel ${a}. After 6\u00a0PM, ${b}.` };
    }
    case "last":
      return { title: `Next to ${f.last!.strain}`, text: `${f.strain} mostly leaves you ${mostly}. Your last jar, ${f.last!.strain}, mostly left you ${most(f.last!.checkIns)}.` };
    default: {
      const first = tally(f.checkIns)[0];
      return n === 1
        ? { title: `First check-in: ${feelWord(first.name)}`, text: "Check in again and you'll start to see a pattern." }
        : { title: `Mostly ${mostly}`, text: `You've felt ${feelWord(first.name)} in ${first.count} of ${n} check-ins.` };
    }
  }
}

const TEASERS: Record<Kind, string> = {
  terpenes: "What's in it",
  top: "How it mostly makes you feel",
  others: "How it treats other members",
  time: "What time of day does to it",
  last: "How it compares with your last jar",
};
/** What the next check-in will tell them. */
export function nextInsight(f: JarFacts) {
  const all = kinds(f);
  return TEASERS[all[f.checkIns.length % all.length]];
}

/** The line on the empty jar. */
export function recap(checkIns: JarCheckIn[]) {
  if (!checkIns.length) return "No check-ins on this one.";
  const day = checkIns.filter(isDay).length;
  const when = checkIns.length < 3 ? "" : day === checkIns.length ? " Always before 6\u00a0PM." : day === 0 ? " Always after 6\u00a0PM." : "";
  return `${plural(checkIns.length, "check-in")}. Mostly ${most(checkIns)}.${when}`;
}

/** The calendar day and hour where they are, now or at another time. */
export function localNow(now = new Date()) {
  return { day: new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10), hour: now.getHours() };
}
export const shortDay = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: iso.length === 10 ? "UTC" : undefined });
