import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import FavoriteStar from "@/components/FavoriteStar";
import { redirect } from "next/navigation";
import StrainCloud from "@/components/StrainCloud";
import JointPointButton from "@/components/JointPointButton";
import SiteHeader from "@/components/SiteHeader";
import { createClient } from "@/lib/supabase/server";
import RankPopup, { type RankLog } from "./RankPopup";
import FavoritesEditor, { type EditableFavorite } from "@/components/FavoritesEditor";
import RecentStrains from "@/components/RecentStrains";
import { fetchRecentStrains } from "@/lib/recent";
import HowHighCloud from "@/components/HowHighCloud";

export const metadata: Metadata = { title: "Strain Journal | Let's Sesh" };

export default function JournalPage({ searchParams }: PageProps<"/journal">) {
  return (
    <>
      <SiteHeader />
      <main className="page">
        {/* "How High Are You?" stays at the top of the page people land on after signing in (JT). */}
        <HowHighCloud />
        <div className="page-title">
          <h1>Strain Journal</h1>
          <div className="title-actions">
            <Link href="/try" className="button-ghost">List To Try</Link>
            <Link href="/journal/new" className="button-primary float-cta log-fab">+ Log a strain</Link>
          </div>
        </div>
        <Suspense fallback={<p className="muted">Loading your journal…</p>}>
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

  const COLUMNS =
    // "*" so newer columns (lab report link, loose date) show up once their SQL has run.
    "*, strains (id, name), " +
    "log_tags (id, kind, percent, terpenes (name, color), effects (name), activities (name)), joint_points (count)";
  const load = (columns: string) => {
    let query = supabase.from("strain_logs").select(columns).eq("user_id", auth.claims.sub);
    // Top rated: most hearts first, then the order picked in "Which do you like more?".
    if (top) query = query.order("hearts", { ascending: false, nullsFirst: false }).order("rank_score", { ascending: false, nullsFirst: false });
    return query.order("logged_on", { ascending: false }).order("id", { ascending: false }).limit(200);
  };
  // The lab report link needs supabase-m7-package-scan.sql; without it, load the journal anyway.
  const { data } = await load(COLUMNS);
  const entries = (data ?? []) as unknown as Entry[];
  const [{ data: favIds }, { data: favRows }, recent] = await Promise.all([
    supabase.rpc("my_favorite_strain_ids"),
    supabase.rpc("profile_favorite_strains", { profile_id: auth.claims.sub }),
    fetchRecentStrains(supabase, auth.claims.sub),
  ]);
  const favorites = new Set(((favIds ?? []) as number[]).map(Number));
  const favList: EditableFavorite[] = ((favRows ?? []) as { strain_id: number; name: string; source: string }[]).map((f) => ({
    strainId: Number(f.strain_id),
    name: f.name,
    source: f.source,
  }));
  const top3 = <FavoritesEditor favorites={favList} />;

  if (entries.length === 0) {
    return (
      <>
      {top3}
      <div className="card empty">
        <p>Your journal is empty.</p>
        <p className="muted">Log the strains you try to track what you love and grow your Terpene Profile.</p>
        <Link href="/journal/new" className="button-primary float-cta">Log your first strain</Link>
      </div>
      </>
    );
  }

  return (
    <>
      {Number.isInteger(rankId) && rankId > 0 && <RankLoader logId={rankId} userId={auth.claims.sub} />}
      {posted && (
        <p className="posted-note" role="status">
          👍 <strong>+1 Joint Point</strong> for posting! Spend them in <Link href="/points">Points Place</Link>.
        </p>
      )}
      {top3}
      <RecentStrains items={recent} />
      <nav className="journal-sort" aria-label="Sort the journal">
        <span className="muted small">Sort by</span>
        <Link href="/journal" className={`chip${top ? "" : " selected"}`}>Newest</Link>
        <Link href="/journal?sort=top" className={`chip${top ? " selected" : ""}`}>Top rated</Link>
      </nav>
      {top && !entries.some((e) => e.hearts) && (
        <div className="top-empty" role="status">
          <strong>You haven&apos;t favorited any of the strains you&apos;ve tried here!</strong>
          <p>Fill out more of your strains: open one, tap Edit and give it hearts. Your favorites will line up here, best first.</p>
        </div>
      )}
    <div className={`journal-list cloud-grid size-${entries.length <= 2 ? "l" : entries.length <= 8 ? "m" : "s"}`}>
      {entries.map((e) => {
        const tags = [...e.log_tags].sort((a, b) => a.id - b.id);
        const terps = tags
          .filter((t) => t.kind === "terpene" && t.terpenes)
          .map((t) => ({ name: t.terpenes!.name, color: t.terpenes!.color, percent: t.percent }))
          .sort((a, b) => (b.percent ?? -1) - (a.percent ?? -1));
        return (
          <StrainCloud
            key={e.id}
            data={{
              strainName: e.strains?.name ?? "Unknown strain",
              brand: e.brand,
              dispensaryName: e.dispensary_name,
              city: e.dispensary_city,
              state: e.dispensary_state,
              loggedOn: e.logged_on,
              loggedWhen: e.logged_when ?? null,
              type: e.type,
              hearts: e.hearts,
              notes: e.notes,
              terpenes: terps,
              effects: tags.filter((t) => t.kind === "effect" && t.effects).map((t) => t.effects!.name),
              smells: e.smells ?? [],
              activities: tags.filter((t) => t.kind === "activity" && t.activities).map((t) => t.activities!.name),
            }}
            footer={<JointPointButton logId={e.id} count={e.joint_points?.[0]?.count ?? 0} given={false} own />}
            actions={
              <>
                {e.strains && <FavoriteStar strainId={e.strains.id} starred={favorites.has(e.strains.id)} />}
                {e.coa_url && (
                  <a href={e.coa_url} target="_blank" rel="noopener noreferrer nofollow" className="link-button" title="Lab report from the package">
                    🔬 Lab report
                  </a>
                )}
                <Link href={`/journal/${e.id}/edit`} className="link-button">Edit</Link>
              </>
            }
          />
        );
      })}
    </div>
    </>
  );
}

type RankRow = { id: number; logged_on: string; hearts: number; strain_id: number; strains: { name: string } | null };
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
  if (!log || !log.hearts || log.rank_score !== null) return null;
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
