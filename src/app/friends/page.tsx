import type { Metadata } from "next";
import { Suspense } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import SiteHeader from "@/components/SiteHeader";
import CloudSizeArea from "@/components/CloudSizeArea";
import LogGrid, { type LogRow } from "@/components/LogGrid";
import { cloudSizeCookie, readCloudSize } from "@/lib/cloud-size";
import { likelyPhone } from "@/lib/phone";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Friends | Let's Sesh" };

export default function FriendsPage() {
  return (
    <>
      <SiteHeader />
      <main className="page cloud-page friends-page">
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
  const circle = (data ?? []) as LogRow[];

  const sizeChoice = readCloudSize((await cookies()).get(cloudSizeCookie("friends"))?.value);
  return (
    <section>
      <h1>My Circle</h1>
      <p className="muted">What your friends logged in the last 2 weeks. Closest to your Terpene Profile first.</p>
      {circle.length === 0 ? (
        <p className="muted card empty-circle">
          Nothing from friends in the last 2 weeks yet. Tap the cloud button in the corner to add friends or see Suggested Friends.
        </p>
      ) : (
        <CloudSizeArea list="friends" initial={sizeChoice} phone={await likelyPhone()} count={circle.length}>
          <LogGrid rows={circle} label="Your friends' logs" myId={auth.claims.sub} favorites={favorites} />
        </CloudSizeArea>
      )}
    </section>
  );
}
