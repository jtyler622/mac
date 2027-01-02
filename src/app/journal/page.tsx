import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import JointIcon from "@/components/JointIcon";
import SiteHeader from "@/components/SiteHeader";
import { createClient } from "@/lib/supabase/server";
import RankPopup, { type RankLog } from "./RankPopup";
import FavoritesEditor, { type EditableFavorite } from "@/components/FavoritesEditor";
import NotifyButton from "@/components/NotifyButton";
import RecentStrains from "@/components/RecentStrains";
import { fetchRecentStrains } from "@/lib/recent";
import { cloudSizeCookie, readCloudSize } from "@/lib/cloud-size";
import { feelingsFromLogs, matchTerpenes, type ProfileLog } from "@/lib/terpene-profile";
import type { LibraryTerpene } from "@/lib/terpenes";
import JournalView, { type JournalEntry } from "./JournalView";
import MyJar from "./jar/MyJar";
import { loadJars } from "./jar/load";
import PickedForYou from "./PickedForYou";
import TerpeneProfile from "./TerpeneProfile";

export const metadata: Metadata = { title: "Strain Journal | Let's Sesh" };

export default function JournalPage({ searchParams }: PageProps<"/journal">) {
  return (
    <>
      <SiteHeader />
      <main className="page cloud-page">
        <Suspense fallback={<><div className="journal-head"><h1>My Strain Journal</h1></div><p className="muted center">Loading your journal…</p></>}>
          <Journal searchParams={searchParams} />
        </Suspense>
      </main>
    </>
  );
}

type Tag = {
  id: number;
  kind: "terpene" | "effect" | "activity";
  percent: number | null;
  terpenes: { name: string; color: string | null } | null;
  effects: { name: string } | null;
  activities: { name: string } | null;
};
type Entry = {
  id: number;
  coa_url?: string | null;
  logged_on: string;
  logged_when?: string | null;
  type: string | null;
  brand: string | null;
  dispensary_name: string | null;
  dispensary_city: string | null;
  dispensary_state: string | null;
  smells: string[];
  hearts: number | null;
  hearts_auto?: boolean;
  notes: string | null;
  strains: { id: number; name: string } | null;
  log_tags: Tag[];
  joint_points?: { count: number }[];
};

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

async function Journal({ searchParams }: { searchParams: PageProps<"/journal">["searchParams"] }) {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) redirect("/sign-in?next=/journal");
  const params = await searchParams;
  const top = first(params.sort) === "top";
  const rankId = Number(first(params.rank));
  const posted = first(params.posted) === "1";
  const askId = Number(first(params.ask));

  const COLUMNS =
    // "*" so newer columns (lab report link, loose date) show up once their SQL has run.
    "*, strains (id, name), " +
    "log_tags (id, kind, percent, terpenes (name, color), effects (name), activities (name)), joint_points (count)";
  const load = (columns: string) => {
    let query = supabase.from("strain_logs").select(columns).eq("user_id", auth.claims.sub);
    // Top rated: most hearts first, then the order picked in "Which do you like more?".
    if (top) query = query.order("hearts", { ascending: false, nullsFirst: false }).order("rank_score", { ascending: false, nullsFirst: false });
    return query.order("logged_on", { ascending: false }).order("id", { ascending: false }).limit(1000);
  };
  // The lab report link needs supabase-m7-package-scan.sql; without it, load the journal anyway.
  const { data } = await load(COLUMNS);
  const entries = (data ?? []) as unknown as Entry[];
  const [{ data: favIds }, { data: favRows }, recent, { data: library }, { data: effects }, { data: picks }, { data: counts }] = await Promise.all([
    supabase.rpc("my_favorite_strain_ids"),
    supabase.rpc("profile_favorite_strains", { profile_id: auth.claims.sub }),
    fetchRecentStrains(supabase, auth.claims.sub),
    supabase.rpc("terpene_library"),
    supabase.from("effects").select("id, name").order("id"),
    supabase.from("profile_picks").select("rank, effects (name)").eq("user_id", auth.claims.sub).eq("kind", "effect").order("rank"),
    // The whole count, buddies' points included, and whether their own buddy gave one. Needs supabase-m23-dougy-points.sql;
    // without it, the count is the points members gave.
    supabase.from("log_cards").select("log_id, joint_points, dougy").eq("user_id", auth.claims.sub).order("log_id", { ascending: false }).limit(1000),
  ]);
  const points = new Map(((counts ?? []) as { log_id: number; joint_points: number; dougy: boolean }[]).map((c) => [Number(c.log_id), c]));
  const favorites = new Set(((favIds ?? []) as number[]).map(Number));
  const favList: EditableFavorite[] = ((favRows ?? []) as { strain_id: number; name: string; source: string }[]).map((f) => ({
    strainId: Number(f.strain_id),
    name: f.name,
    source: f.source,
  }));
  const top3 = <FavoritesEditor favorites={favList} />;

  const logs: ProfileLog[] = entries.map((e) => ({
    hearts: e.hearts,
    terpenes: e.log_tags.flatMap((t) => (t.kind === "terpene" && t.terpenes ? [t.terpenes.name] : [])),
    effects: e.log_tags.flatMap((t) => (t.kind === "effect" && t.effects ? [t.effects.name] : [])),
  }));
  const terpenes = (library ?? []) as LibraryTerpene[];
  const pickedFeelings = ((picks ?? []) as unknown as { effects: { name: string } | null }[]).flatMap((p) => (p.effects ? [p.effects.name] : []));
  const goals = pickedFeelings.length > 0 ? pickedFeelings : feelingsFromLogs(logs);
  const matches = matchTerpenes(terpenes, goals, logs);
  const terpeneProfile = terpenes.length > 0 && (
    <TerpeneProfile
      goals={goals}
      fromLogs={pickedFeelings.length === 0}
      matches={matches}
      others={terpenes
        .filter((t) => t.in_my_profile && !matches.some((m) => m.id === t.terpene_id))
        .map((t) => ({ id: t.terpene_id, name: t.name, color: t.color, effects: t.known_for }))}
      effects={(effects ?? []) as { id: number; name: string }[]}
    />
  );

  const jars = entries.length > 0
    ? await loadJars(supabase, auth.claims.sub, {
      effects: (effects ?? []) as { id: number; name: string }[],
      goals,
      entries: new Map(entries.map((e, i) => [e.id, { terpenes: logs[i].terpenes, feelings: logs[i].effects }])),
      knownFor: new Map(terpenes.map((t) => [t.name, t.known_for])),
    })
    : null;

  const picked = <Suspense fallback={null}><PickedForYou userId={auth.claims.sub} goals={goals} /></Suspense>;

  const sizeChoice = readCloudSize((await cookies()).get(cloudSizeCookie("journal"))?.value);

  if (entries.length === 0) {
    return (
      <JournalView entries={[]} sort="new" sizeChoice={sizeChoice}>
        {terpeneProfile}
        {picked}
        {top3}
        <div className="card empty">
          <p>Your journal is empty.</p>
          <p className="muted">Log the strains you try to track what you love and grow your Terpene Profile.</p>
          <Link href="/journal/new" className="button-primary float-cta">Log your first strain</Link>
        </div>
      </JournalView>
    );
  }

  const items: JournalEntry[] = entries.map((e) => {
    const tags = [...e.log_tags].sort((a, b) => a.id - b.id);
    return {
      id: e.id,
      strainId: e.strains?.id ?? null,
      starred: e.strains ? favorites.has(e.strains.id) : false,
      coaUrl: e.coa_url ?? null,
      jointPoints: points.get(Number(e.id))?.joint_points ?? e.joint_points?.[0]?.count ?? 0,
      dougy: points.get(Number(e.id))?.dougy ?? false,
      cloud: {
        strainName: e.strains?.name ?? "Unknown strain",
        brand: e.brand,
        dispensaryName: e.dispensary_name,
        city: e.dispensary_city,
        state: e.dispensary_state,
        loggedOn: e.logged_on,
        loggedWhen: e.logged_when ?? null,
        type: e.type,
        hearts: e.hearts,
        heartsAuto: e.hearts_auto,
        notes: e.notes,
        terpenes: tags
          .filter((t) => t.kind === "terpene" && t.terpenes)
          .map((t) => ({ name: t.terpenes!.name, color: t.terpenes!.color, percent: t.percent }))
          .sort((a, b) => (b.percent ?? -1) - (a.percent ?? -1)),
        effects: tags.filter((t) => t.kind === "effect" && t.effects).map((t) => t.effects!.name),
        smells: e.smells ?? [],
        activities: tags.filter((t) => t.kind === "activity" && t.activities).map((t) => t.activities!.name),
      },
    };
  });

  return (
    <>
      {Number.isInteger(rankId) && rankId > 0 && <RankLoader logId={rankId} userId={auth.claims.sub} />}
      <JournalView entries={items} sort={top ? "top" : "new"} sizeChoice={sizeChoice} inJars={jars?.open.map((j) => j.strainId) ?? null}>
        {posted && (
          <p className="posted-note" role="status">
            <JointIcon /> <strong>+1 Joint Point</strong> for posting! Spend them in <Link href="/points">Points Place</Link>.
          </p>
        )}
        {posted && Number.isInteger(askId) && askId > 0 && <AskLater logId={askId} />}
        {jars && <MyJar jars={jars} effects={(effects ?? []) as { id: number; name: string }[]} recent={recent} />}
        {terpeneProfile}
        {picked}
        {top3}
        <RecentStrains items={recent} />
        {top && !entries.some((e) => e.hearts) && (
          <div className="top-empty" role="status">
            <strong>You haven&apos;t favorited any of the strains you&apos;ve tried here!</strong>
            <p>Fill out more of your strains: open one, tap Edit and give it hearts. Your favorites will line up here, best first.</p>
          </div>
        )}
      </JournalView>
    </>
  );
}

/** After a quick log: when we'll ask how they feel (CheckInPrompt), and the way to get that as a notification. */
async function AskLater({ logId }: { logId: number }) {
  const supabase = await createClient();
  const { data } = await supabase.from("check_ins").select("started_at, ask_at").eq("log_id", logId).is("done_at", null).maybeSingle();
  // The database decides the wait, so read it from there.
  const minutes = data && Math.round((Date.parse(data.ask_at) - Date.parse(data.started_at)) / 60000);
  return (
    <section className="ask-later" aria-label="Check-in">
      {minutes
        ? <p>We&apos;ll ask how you feel in <strong>{minutes} minutes</strong>, here on the site.</p>
        : <p>We couldn&apos;t set a reminder for this one.</p>}
      {minutes && <NotifyButton />}
      <p className="small"><Link href={`/journal/${logId}/feel`}>{minutes ? "Answer now" : "Add how you feel"}</Link></p>
    </section>
  );
}

type RankRow = { id: number; logged_on: string; hearts: number | null; strain_id: number; strains: { name: string } | null };
const toRankLog = (r: RankRow): RankLog => ({ id: r.id, name: r.strains?.name ?? "Unknown strain", loggedOn: r.logged_on, hearts: r.hearts });

/** Loads the "Which do you like more?" pop-up for a log that was just rated and has no place yet. */
async function RankLoader({ logId, userId }: { logId: number; userId: string }) {
  const supabase = await createClient();
  const { data: row } = await supabase
    .from("strain_logs")
    .select("id, logged_on, hearts, strain_id, rank_score, strains (name)")
    .eq("id", logId)
    .eq("user_id", userId)
    .maybeSingle();
  const log = row as unknown as (RankRow & { rank_score: number | null }) | null;
  if (!log) return null;
  if (!log.hearts) return <AutoRankLoader log={log} userId={userId} />;
  if (log.rank_score !== null) return null;
  const { data } = await supabase
    .from("strain_logs")
    .select("id, logged_on, hearts, strain_id, strains (name)")
    .eq("user_id", userId)
    .eq("hearts", log.hearts)
    .neq("id", log.id)
    .neq("strain_id", log.strain_id)
    .not("rank_score", "is", null)
    .order("rank_score", { ascending: false })
    .limit(64);
  const others = ((data ?? []) as unknown as RankRow[]).map(toRankLog);
  if (others.length === 0) return null;
  return <RankPopup key={log.id} log={toRankLog(log)} others={others} />;
}

/**
 * The same pop-up for a log with no hearts (JT's Beli idea, 2026-12-29): it's compared with everything
 * rated, best first, and ends up with an automatic rating. With nothing rated yet, one other entry will do.
 */
async function AutoRankLoader({ log, userId }: { log: RankRow; userId: string }) {
  const supabase = await createClient();
  // hearts_auto is only here to make this come back empty until the quick-log SQL has run.
  const others = () =>
    supabase
      .from("strain_logs")
      .select("id, logged_on, hearts, strain_id, hearts_auto, strains (name)")
      .eq("user_id", userId)
      .neq("id", log.id)
      .neq("strain_id", log.strain_id);
  const { data: rated } = await others()
    .not("rank_score", "is", null)
    .not("hearts", "is", null)
    .order("hearts", { ascending: false })
    .order("rank_score", { ascending: false })
    .limit(1000);
  const rows = rated?.length
    ? rated
    : (await others().is("hearts", null).order("logged_on", { ascending: false }).order("id", { ascending: false }).limit(1)).data;
  const list = ((rows ?? []) as unknown as RankRow[]).map(toRankLog);
  if (list.length === 0) return null;
  return <RankPopup key={log.id} log={toRankLog(log)} others={list} />;
}
