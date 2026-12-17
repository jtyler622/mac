import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import SiteHeader from "@/components/SiteHeader";
import LogCard, { type LogCardData } from "@/components/LogCard";
import { activityLabel } from "@/lib/activities";
import { createClient } from "@/lib/supabase/server";
import StrainNotes from "./StrainNotes";
import SuggestedFeed from "./SuggestedFeed";

export const metadata: Metadata = { title: "Feed | Let's Sesh" };

type Row = { card: LogCardData; matching_terpenes: string[] };
type StrainOfWeek = {
  strain_id: number;
  name: string;
  users: number;
  logs: number;
  terpenes: string[];
  matching_terpenes: string[];
  effects: string[];
  activities: string[];
  notes: number;
};

export default function FeedPage() {
  return (
    <>
      <SiteHeader />
      <main className="page friends-page">
        <Suspense fallback={<p className="muted">Loading the feed…</p>}>
          <Feed />
        </Suspense>
      </main>
    </>
  );
}

async function Feed() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) redirect("/sign-in?next=/feed");
  const myId = auth.claims.sub;

  const [{ data: sotwData }, { data: likeData }, { data: suggData }] = await Promise.all([
    supabase.rpc("strain_of_the_week"),
    supabase.rpc("feed_like_you", { max_results: 30 }),
    supabase.rpc("feed_suggested", { page_offset: 0, page_size: 20 }),
  ]);
  const sotw = ((sotwData ?? []) as StrainOfWeek[])[0] ?? null;
  const likeYou = (likeData ?? []) as Row[];
  const suggested = (suggData ?? []) as Row[];

  return (
    <>
      <section className="card sotw">
        <p className="eyebrow">#1 Strain This Week</p>
        {sotw ? (
          <>
            <h1>{sotw.name}</h1>
            <p className="muted">Logged by {sotw.users} {sotw.users === 1 ? "user" : "users"} this week</p>
            {sotw.terpenes.length > 0 && (
              <div className="tags">
                {sotw.terpenes.map((t) => (
                  <span key={t} className={`tag ${sotw.matching_terpenes.includes(t) ? "glow" : ""}`} title={sotw.matching_terpenes.includes(t) ? "In your Terpene Profile" : undefined}>
                    {t}
                  </span>
                ))}
              </div>
            )}
            {sotw.effects.length > 0 && <p className="small">Feels <strong>{sotw.effects.join(", ")}</strong></p>}
            {sotw.activities.length > 0 && <p className="small">Great for <strong>{sotw.activities.map(activityLabel).join(", ")}</strong></p>}
            <div className="sotw-actions">
              <StrainNotes strainId={sotw.strain_id} count={sotw.notes} myId={myId} />
              <Link className="button-ghost" href={`/journal/new?strain=${sotw.strain_id}`}>Log it</Link>
            </div>
          </>
        ) : (
          <p className="muted">Nothing logged this week yet. <Link href="/journal/new">Log a strain</Link> to start it off.</p>
        )}
      </section>

      <section className="feed-section">
        <h2>Like You</h2>
        <p className="muted small">Friends&apos; logs this week that share your terpenes.</p>
        {likeYou.length === 0 ? (
          <p className="muted card empty-circle">No matches from friends this week yet.</p>
        ) : (
          <div className="circle-feed cloud-grid size-m">
            {likeYou.map((r) => <LogCard key={r.card.log_id} log={r.card} matching={r.matching_terpenes} myId={myId} />)}
          </div>
        )}
      </section>

      <section className="feed-section">
        <h2>Suggested</h2>
        <p className="muted small">Recent logs from the community, closest to your Terpene Profile first.</p>
        <SuggestedFeed initial={suggested} myId={myId} />
      </section>
    </>
  );
}
