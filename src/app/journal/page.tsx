import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import FavoriteStar from "@/components/FavoriteStar";
import { redirect } from "next/navigation";
import Hearts from "@/components/Hearts";
import SiteHeader from "@/components/SiteHeader";
import { terpeneColor } from "@/lib/colors";
import { createClient } from "@/lib/supabase/server";
import { activityLabel } from "@/lib/activities";
import RankPopup, { type RankLog } from "./RankPopup";
import FavoritesEditor, { type EditableFavorite } from "@/components/FavoritesEditor";
import RecentStrains from "@/components/RecentStrains";
import { fetchRecentStrains } from "@/lib/recent";

export const metadata: Metadata = { title: "Strain Journal | Let's Sesh" };

export default function JournalPage({ searchParams }: PageProps<"/journal">) {
  return (
    <>
      <SiteHeader />
      <main className="page">
        <div className="page-title">
          <h1>Strain Journal</h1>
          <div className="title-actions">
            <Link href="/try" className="button-ghost">List To Try</Link>
            <Link href="/journal/new" className="button-primary float-cta">+ Log a strain</Link>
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
  kind: "terpene" | "effect" | "activity";
  terpenes: { name: string; color: string | null } | null;
  effects: { name: string } | null;
  activities: { name: string } | null;
};
type Entry = {
  id: number;
  logged_on: string;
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
};

const TYPE_LABELS: Record<string, string> = { indica: "Indica", sativa: "Sativa", hybrid: "Hybrid" };

function formatDate(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

async function Journal({ searchParams }: { searchParams: PageProps<"/journal">["searchParams"] }) {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) redirect("/sign-in?next=/journal");
  const params = await searchParams;
  const top = first(params.sort) === "top";
  const rankId = Number(first(params.rank));

  let query = supabase
    .from("strain_logs")
    .select(
      "id, logged_on, type, brand, dispensary_name, dispensary_city, dispensary_state, hearts, notes, smells, strains (id, name), " +
        "log_tags (kind, terpenes (name, color), effects (name), activities (name))",
    )
    .eq("user_id", auth.claims.sub);
  // Top rated: most hearts first, then the order picked in "Which do you like more?".
  if (top) query = query.order("hearts", { ascending: false, nullsFirst: false }).order("rank_score", { ascending: false, nullsFirst: false });
  const { data } = await query
    .order("logged_on", { ascending: false })
    .order("id", { ascending: false })
    .limit(200);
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
      {top3}
      <RecentStrains items={recent} />
      <nav className="journal-sort" aria-label="Sort the journal">
        <span className="muted small">Sort by</span>
        <Link href="/journal" className={`chip${top ? "" : " selected"}`}>Newest</Link>
        <Link href="/journal?sort=top" className={`chip${top ? " selected" : ""}`}>Top rated</Link>
      </nav>
    <div className="journal-list">
      {entries.map((e) => {
        const terps = e.log_tags.filter((t) => t.kind === "terpene" && t.terpenes).map((t) => t.terpenes!);
        const feels = e.log_tags.filter((t) => t.kind === "effect" && t.effects).map((t) => t.effects!.name);
        const acts = e.log_tags.filter((t) => t.kind === "activity" && t.activities).map((t) => activityLabel(t.activities!.name));
        const where = [e.dispensary_name, [e.dispensary_city, e.dispensary_state].filter(Boolean).join(", ")]
          .filter(Boolean)
          .join(" · ");
        return (
          <article key={e.id} className="card entry">
            <header>
              <div>
                <h3>
                  {e.strains?.name ?? "Unknown strain"}{" "}
                  {e.strains && <FavoriteStar strainId={e.strains.id} starred={favorites.has(e.strains.id)} />}
                </h3>
                <p className="muted small">
                  {formatDate(e.logged_on)}
                  {e.brand ? ` · ${e.brand}` : ""}
                </p>
              </div>
              <div className="entry-side">
                {e.type && <span className={`type type-${e.type}`}>{TYPE_LABELS[e.type] ?? e.type}</span>}
                <Link href={`/journal/${e.id}/edit`} className="link-button">Edit</Link>
              </div>
            </header>
            <Hearts value={e.hearts} />
            {terps.length > 0 && (
              <div className="tags">
                {terps.map((t) => (
                  <span key={t.name} className="tag small with-dot">
                    <span className="dot" style={{ background: terpeneColor(t.color) }} aria-hidden="true" />
                    {t.name}
                  </span>
                ))}
              </div>
            )}
            {(feels.length > 0 || acts.length > 0) && (
              <p className="small">
                {feels.length > 0 && <>Felt <strong>{feels.join(", ")}</strong></>}
                {feels.length > 0 && acts.length > 0 && " · "}
                {acts.length > 0 && <>while <strong>{acts.join(", ")}</strong></>}
              </p>
            )}
            {e.smells?.length > 0 && <p className="small">Smelled <strong>{e.smells.join(", ")}</strong></p>}
            {e.notes && <p className="notes">“{e.notes}”</p>}
            {where && <p className="muted small">{where}</p>}
          </article>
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
