import { localNow } from "@/lib/jar";
import type { createClient } from "@/lib/supabase/client";

/**
 * Something Dougy can tell a member about. It only uses what they could already see on the site.
 * strong: a friend's recent log that fits, or a strain whose terpenes are all on their profile. He runs for those.
 */
export type Tip =
  | { kind: "strain"; key: string; strainId: number; strain: string; text: string; strong: boolean }
  | { kind: "member"; key: string; username: string; name: string; text: string }
  | { kind: "jar"; key: string; text: string }
  | { kind: "gift"; key: string; href: string | null; text: string };

type CircleRow = {
  card: { user_id: string; display_name: string; strain_id: number; strain_name: string; hearts: number | null };
  matching_terpenes: string[];
};
type Pick = { strain_id: number; name: string; terpenes: { name: string; mine: boolean }[]; feelings: string[]; similar_to: string | null };
type Suggestion = { username: string; display_name: string; shared_terpenes: string[] };

const list = (words: string[]) => (words.length < 2 ? (words[0] ?? "") : `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`);
const onProfile = (terpenes: string[]) => `${list(terpenes)}, which ${terpenes.length === 1 ? "is" : "are"} on your Terpene Profile`;

function pickTip(p: Pick): Tip | null {
  const mine = p.terpenes.filter((t) => t.mine).map((t) => t.name);
  const why = mine.length
    ? `It usually has ${onProfile(mine)}.`
    : p.similar_to ? `It's similar to ${p.similar_to}, which you love.`
    : p.feelings.length ? `People connect its terpenes with feeling: ${list(p.feelings)}.` : null;
  if (!why) return null;
  return { kind: "strain", key: `s${p.strain_id}`, strainId: Number(p.strain_id), strain: p.name, strong: p.terpenes.length >= 2 && mine.length === p.terpenes.length, text: `I found a strain that fits you: ${p.name}. ${why}` };
}

const count = (points: number) => `${points === 1 ? "a" : points} Joint Point${points === 1 ? "" : "s"}`;
export const everyPageTip = (id: number, points: number): Tip => ({ kind: "gift", key: `g${id}`, href: null, text: `You looked at every page today! Here's ${count(points)} for the tour.` });

/**
 * Joint Points their own Dougy gave them: a surprise if today is a day for one, and his likes on their logs and posts this
 * week. One from someone else's buddy looks like any other point, so it isn't mentioned (the database leaves it out).
 * Needs supabase-m24-dougy-likes-more.sql; without it there are none.
 */
export async function loadGifts(supabase: ReturnType<typeof createClient>, userId: string): Promise<Tip[]> {
  await supabase.rpc("buddy_surprise");
  const { data } = await supabase
    .from("buddy_gifts").select("id, points, log_id, post_id, comment_id, every_page, strain_logs (strains (name))").eq("to_user", userId)
    .gt("created_at", new Date(Date.now() - 7 * 24 * 3600_000).toISOString()).order("id", { ascending: false }).limit(5);
  type Gift = { id: number; points: number; log_id: number | null; post_id: number | null; comment_id: number | null; every_page: boolean; strain_logs: { strains: { name: string } | null } | null };
  return ((data ?? []) as unknown as Gift[]).map((g) => {
    const points = count(g.points);
    if (g.log_id) return { kind: "gift", key: `g${g.id}`, href: `/log/${g.log_id}`, text: `I liked your ${g.strain_logs?.strains?.name ?? "strain"} log, so I gave it a Joint Point!` };
    if (g.post_id) return { kind: "gift", key: `g${g.id}`, href: `/posts/${g.post_id}`, text: "I liked one of your posts, so I gave it a Joint Point!" };
    if (g.comment_id) return { kind: "gift", key: `g${g.id}`, href: null, text: `I liked one of your comments, so here's ${points} for it!` };
    if (g.every_page) return everyPageTip(g.id, g.points);
    return { kind: "gift", key: `g${g.id}`, href: null, text: `Surprise! I found ${points} for you.` };
  });
}

/** "How's it treating you today?", once a day, when something is in their jar and they haven't checked in. */
async function jarTip(supabase: ReturnType<typeof createClient>, userId: string): Promise<Tip[]> {
  const { day } = localNow();
  const [jars, today] = await Promise.all([
    supabase.from("jars").select("strains (name)").eq("user_id", userId).is("closed_at", null).order("id", { ascending: false }).limit(1),
    supabase.from("jar_check_ins").select("id").eq("user_id", userId).eq("day", day).limit(1),
  ]);
  const name = (jars.data as unknown as { strains: { name: string } | null }[] | null)?.[0]?.strains?.name;
  if (!name || today.error || today.data.length) return [];
  return [{ kind: "jar", key: `j${day}`, text: `How's ${name} treating you today? Check in on your jar and it'll tell you something new. Days off count too!` }];
}

/**
 * Up to a handful of tips, taking turns: a friend's strain, a strain that fits, then a member with the same terpenes.
 * Joint Points from him come first. Uses the same matching as My Circle, Picked for you and Suggested friends. Anything that fails is just left out.
 */
export async function loadTips(supabase: ReturnType<typeof createClient>, userId: string): Promise<Tip[]> {
  const gifts = loadGifts(supabase, userId).catch(() => []);
  const jar = jarTip(supabase, userId).catch(() => []);
  const { data: effects } = await supabase
    .from("profile_picks").select("effects (name)").eq("user_id", userId).eq("kind", "effect").order("rank");
  const goals = ((effects ?? []) as unknown as { effects: { name: string } | null }[]).flatMap((e) => (e.effects ? [e.effects.name] : []));
  const [circle, picked, people] = await Promise.all([
    supabase.rpc("my_circle"),
    supabase.rpc("picked_for_you", { goals, max_results: 6 }),
    supabase.rpc("suggested_friends", { max_results: 10 }),
  ]);

  const rows = ((circle.data ?? []) as CircleRow[]).filter((r) => r.matching_terpenes?.length > 0 && (r.card.hearts ?? 5) >= 3);
  const ids = [...new Set(rows.map((r) => r.card.strain_id))];
  const known = new Set<number>();
  if (ids.length > 0) {
    // Leave out strains they've tried, starred or already put on their list.
    const mine = await Promise.all(
      (["strain_logs", "try_list", "profile_picks"] as const).map((t) => supabase.from(t).select("strain_id").eq("user_id", userId).in("strain_id", ids)),
    );
    // If we can't tell, say nothing about friends' strains.
    if (mine.some((m) => m.error)) rows.length = 0;
    mine.forEach((m) => ((m.data ?? []) as { strain_id: number }[]).forEach((r) => known.add(Number(r.strain_id))));
  }

  const friends: Tip[] = rows.filter((r) => !known.has(Number(r.card.strain_id))).slice(0, 6).map((r) => ({
    kind: "strain", key: `s${r.card.strain_id}`, strainId: Number(r.card.strain_id), strain: r.card.strain_name, strong: true,
    text: `Your friend ${r.card.display_name} logged ${r.card.strain_name}. It has ${onProfile(r.matching_terpenes)}.`,
  }));
  const strains = ((picked.data ?? []) as Pick[]).flatMap((p) => pickTip(p) ?? []);
  const members: Tip[] = ((people.data ?? []) as Suggestion[]).filter((p) => p.shared_terpenes?.length > 0).slice(0, 3).map((p) => ({
    kind: "member", key: `m${p.username}`, username: p.username, name: p.display_name,
    text: `${p.display_name} matches your profile! They've been logging strains with ${onProfile(p.shared_terpenes)}.`,
  }));

  const tips: Tip[] = [...(await gifts), ...(await jar)];
  for (let i = 0; i < 6; i++) for (const row of [friends, strains, members]) if (row[i]) tips.push(row[i]);
  return tips.filter((t, i) => tips.findIndex((o) => o.key === t.key) === i);
}
