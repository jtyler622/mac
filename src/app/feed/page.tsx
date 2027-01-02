import type { Metadata } from "next";
import { Suspense } from "react";
import { cookies } from "next/headers";
import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import CloudSizeArea from "@/components/CloudSizeArea";
import type { LogCardData } from "@/components/LogCard";
import LogGrid, { type LogRow } from "@/components/LogGrid";
import { cloudSizeCookie, readCloudSize } from "@/lib/cloud-size";
import HowHighCloud from "@/components/HowHighCloud";
import { activityLabel } from "@/lib/activities";
import { likelyPhone } from "@/lib/phone";
import { createClient } from "@/lib/supabase/server";
import StrainNotes from "./StrainNotes";
import SuggestedFeed from "./SuggestedFeed";
import Discover, { type DiscoverStat, type DiscoverStrain } from "./Discover";

export const metadata: Metadata = { title: "Feed | Let's Sesh" };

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
      <main className="page cloud-page friends-page">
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
  // Visitors can browse the feed too; giving Joint Points and logging need an account.
  const myId = (auth?.claims?.sub as string | undefined) ?? null;

  const [{ data: sotwData }, { data: likeData }, { data: suggData }, { data: mentionData }, { data: favData }] = await Promise.all([
    supabase.rpc("strain_of_the_week"),
    myId ? supabase.rpc("feed_like_you", { max_results: 30 }) : Promise.resolve({ data: [] }),
    supabase.rpc("feed_suggested", { page_offset: 0, page_size: 20 }),
    myId ? supabase.rpc("my_mentions", { max_results: 6 }) : Promise.resolve({ data: [] }),
    myId ? supabase.rpc("my_favorite_strain_ids") : Promise.resolve({ data: [] }),
  ]);
  // Discover: what's popular, by feeling, in my circle, and this week's stats.
  const [{ data: popData }, { data: circleData }, { data: feelData }, { data: statData }] = await Promise.all([
    supabase.rpc("discover_strains", { row_kind: "popular", max_results: 12 }),
    myId ? supabase.rpc("discover_strains", { row_kind: "circle", max_results: 12 }) : Promise.resolve({ data: null }),
    supabase.rpc("discover_feelings", { max_results: 10 }),
    supabase.rpc("discover_stats"),
  ]);
  const feelings = ((feelData ?? []) as { name: string }[]).map((f) => f.name);
  const firstFeeling = feelings[0] ?? null;
  const { data: byFeelData } = firstFeeling
    ? await supabase.rpc("discover_strains", { row_kind: "feeling", feeling: firstFeeling, max_results: 12 })
    : { data: [] };
  const favorites = ((favData ?? []) as number[]).map(Number);
  const mentions = (mentionData ?? []) as LogCardData[];
  const sotw = ((sotwData ?? []) as StrainOfWeek[])[0] ?? null;
  const likeYou = (likeData ?? []) as LogRow[];
  const suggested = (suggData ?? []) as LogRow[];
  const popular = (popData ?? []) as DiscoverStrain[];
  const sizeChoice = readCloudSize((await cookies()).get(cloudSizeCookie("feed"))?.value);

  return (
    <>
      {myId && <HowHighCloud />}
      {!myId && (
        <section className="card visitor-banner">
          <p>
            <strong>Welcome to Let&apos;s Sesh!</strong> Browse what the community is smoking. <Link href="/sign-up?next=/feed">Make a free account</Link> to log your own strains, give Joint Points and build your Terpene Profile.
          </p>
        </section>
      )}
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

      <CloudSizeArea list="feed" initial={sizeChoice} phone={await likelyPhone()} count={Math.max(mentions.length, likeYou.length, popular.length, suggested.length)}>
      {myId && mentions.length > 0 && (
        <section className="feed-section">
          <h2>Mentioned you</h2>
          <p className="muted small">Friends who tagged you in their logs.</p>
          <LogGrid rows={mentions.map((card) => ({ card, matching_terpenes: [] }))} label="Logs that mention you" myId={myId} favorites={favorites} showHigh />
        </section>
      )}

      {myId && <section className="feed-section">
        <h2>Like You</h2>
        <p className="muted small">Friends&apos; logs this week that share your terpenes.</p>
        {likeYou.length === 0 ? (
          <p className="muted card empty-circle">No matches from friends this week yet.</p>
        ) : (
          <LogGrid rows={likeYou} label="Friends' logs like yours" myId={myId} favorites={favorites} showHigh />
        )}
      </section>}

      <Discover
        popular={popular}
        circle={myId ? ((circleData ?? []) as DiscoverStrain[]) : null}
        feelings={feelings}
        firstFeeling={firstFeeling}
        byFeeling={(byFeelData ?? []) as DiscoverStrain[]}
        stats={(statData ?? []) as DiscoverStat[]}
        myId={myId}
        favorites={favorites}
      />

      <section className="feed-section">
        <h2>{myId ? "Suggested" : "From the community"}</h2>
        <p className="muted small">{myId ? "Recent logs from the community, closest to your Terpene Profile first." : "Recent logs from people on Let's Sesh."}</p>
        <SuggestedFeed initial={suggested} myId={myId} favorites={favorites} />
      </section>
      </CloudSizeArea>
    </>
  );
}
