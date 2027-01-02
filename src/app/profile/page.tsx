import type { Metadata } from "next";
import { Suspense } from "react";
import ProfileClips from "@/components/ProfileClips";
import { redirect } from "next/navigation";
import SiteHeader from "@/components/SiteHeader";
import { createClient } from "@/lib/supabase/server";
import { fetchRecentStrains } from "@/lib/recent";
import BuddyPicker, { type OwnedBuddy } from "./BuddyPicker";
import ProfileView, { type Avatar, type Favorite, type Terpene } from "./ProfileView";

type PickRow = { kind: string; rank: number; effects: { name: string } | null; activities: { name: string } | null };

export const metadata: Metadata = { title: "Your profile | Let's Sesh" };

export default function ProfilePage() {
  return (
    <>
      <SiteHeader />
      <main className="page">
        <Suspense fallback={<p className="muted">Loading your profile…</p>}>
          <Profile />
        </Suspense>
      </main>
    </>
  );
}

async function Profile() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) redirect("/sign-in?next=/profile");
  const userId = auth.claims.sub;

  const { data: profile } = await supabase
    .from("profiles")
    .select("display_name, username, onboarded_at, buddy_id, avatars (name, image_path)")
    .eq("id", userId)
    .single();
  if (!profile) redirect("/sign-in?next=/profile");
  if (!profile.onboarded_at) redirect("/onboarding");

  const [{ data: terpenes }, { data: favorites }, { data: picks }, { data: tally }, recent, { data: allBuddies }, { data: bought }] = await Promise.all([
    supabase.rpc("profile_terpenes", { profile_id: userId }),
    supabase.rpc("profile_favorite_strains", { profile_id: userId }),
    supabase
      .from("profile_picks")
      .select("kind, rank, effects (name), activities (name)")
      .eq("user_id", userId)
      .in("kind", ["effect", "activity"])
      .order("rank"),
    supabase.rpc("joint_point_tally", { profile_id: userId }),
    fetchRecentStrains(supabase, userId),
    supabase.from("buddies").select("id, name, image_path").order("id"),
    supabase.from("point_purchases").select("shop_items (buddy_id)").eq("user_id", userId),
  ]);

  // Dougy is everyone's; the others only show once this member has them.
  const has = new Set(((bought ?? []) as unknown as { shop_items: { buddy_id: number | null } | null }[]).map((b) => b.shop_items?.buddy_id));
  const buddies: OwnedBuddy[] = [
    { id: null, name: "Dougy", image_path: "/avatars/premium-dougy.png" },
    ...((allBuddies ?? []) as { id: number; name: string; image_path: string }[]).filter((b) => has.has(b.id)),
  ];
  const pickRows = (picks ?? []) as unknown as PickRow[];
  return (
    <>
    <ProfileView
      displayName={profile.display_name}
      username={profile.username}
      avatar={profile.avatars as unknown as Avatar | null}
      feelings={pickRows.filter((p) => p.kind === "effect").flatMap((p) => (p.effects ? [p.effects.name] : []))}
      activities={pickRows.filter((p) => p.kind === "activity").flatMap((p) => (p.activities ? [p.activities.name] : []))}
      terpenes={(terpenes ?? []) as Terpene[]}
      favorites={(favorites ?? []) as Favorite[]}
      jointPoints={(tally as { sent: number; received: number }[] | null)?.[0] ?? null}
      recent={recent}
      buddies={<BuddyPicker buddies={buddies} using={profile.buddy_id} />}
    />
    <ProfileClips hostId={userId} own={true} />
    </>
  );
}

