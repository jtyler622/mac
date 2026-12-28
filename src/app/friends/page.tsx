import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import SiteHeader from "@/components/SiteHeader";
import { strainLooks } from "@/lib/cloud-look";
import LogCard, { type LogCardData } from "@/components/LogCard";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Friends | Let's Sesh" };

type CircleRow = { card: LogCardData; matching_terpenes: string[] };

export default function FriendsPage() {
  return (
    <>
      <SiteHeader />
      <main className="page friends-page">
        <Suspense fallback={<p className="muted">Loading your circle…</p>}>
          <Friends />
        </Suspense>
      </main>
    </>
  );
}

async function Friends() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) redirect("/sign-in?next=/friends");

  const [{ data }, { data: favData }] = await Promise.all([supabase.rpc("my_circle"), supabase.rpc("my_favorite_strain_ids")]);
  const favorites = ((favData ?? []) as number[]).map(Number);
  const circle = (data ?? []) as CircleRow[];

  const looks = strainLooks(circle.map((r) => r.card));
  return (
    <section>
      <h1>My Circle</h1>
      <p className="muted">What your friends logged in the last 2 weeks. Closest to your Terpene Profile first.</p>
      {circle.length === 0 ? (
        <p className="muted card empty-circle">
          Nothing from friends in the last 2 weeks yet. Tap the cloud button in the corner to add friends or see Suggested Friends.
        </p>
      ) : (
        <div className="circle-feed cloud-grid size-m">
          {circle.map((r, i) => (
            <LogCard key={r.card.log_id} log={r.card} matching={r.matching_terpenes} myId={auth.claims.sub} favorites={favorites} look={looks[i]} />
          ))}
        </div>
      )}
    </section>
  );
}
