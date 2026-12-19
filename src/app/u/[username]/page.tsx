import type { Metadata } from "next";
import { Suspense } from "react";
import ProfileClips from "@/components/ProfileClips";
import { notFound, redirect } from "next/navigation";
import SiteHeader from "@/components/SiteHeader";
import AddFriendButton from "@/components/AddFriendButton";
import ProfileView, { type Avatar, type Favorite, type Terpene } from "@/app/profile/ProfileView";
import { createClient } from "@/lib/supabase/server";
import { fetchRecentStrains } from "@/lib/recent";

type PickRow = { kind: string; rank: number; effects: { name: string } | null; activities: { name: string } | null };

export const metadata: Metadata = { title: "Profile | Let's Sesh" };

export default function UserPage({ params }: PageProps<"/u/[username]">) {
  return (
    <>
      <SiteHeader />
      <main className="page">
        <Suspense fallback={<p className="muted">Loading profile…</p>}>
          <UserProfile params={params} />
        </Suspense>
      </main>
    </>
  );
}

async function UserProfile({ params }: { params: PageProps<"/u/[username]">["params"] }) {
  const { username } = await params;
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) redirect(`/sign-in?next=/u/${encodeURIComponent(username)}`);

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, display_name, username, avatars (name, image_path)")
    .ilike("username", decodeURIComponent(username).replace(/[\\%_]/g, (c) => `\\${c}`))
    .maybeSingle();
  if (!profile) notFound();
  if (profile.id === auth.claims.sub) redirect("/profile");

  const [{ data: terpenes }, { data: favorites }, { data: picks }, { data: tally }, { data: relation }, recent] = await Promise.all([
    supabase.rpc("profile_terpenes", { profile_id: profile.id }),
    supabase.rpc("profile_favorite_strains", { profile_id: profile.id }),
    supabase
      .from("profile_picks")
      .select("kind, rank, effects (name), activities (name)")
      .eq("user_id", profile.id)
      .in("kind", ["effect", "activity"])
      .order("rank"),
    supabase.rpc("joint_point_tally", { profile_id: profile.id }),
    supabase.rpc("friendship_with", { other_id: profile.id }),
    fetchRecentStrains(supabase, profile.id),
  ]);

  const pickRows = (picks ?? []) as unknown as PickRow[];
  return (
    <>
    <ProfileView
      own={false}
      action={<AddFriendButton username={profile.username} initial={String(relation ?? "none")} />}
      displayName={profile.display_name}
      username={profile.username}
      avatar={profile.avatars as unknown as Avatar | null}
      feelings={pickRows.filter((p) => p.kind === "effect").flatMap((p) => (p.effects ? [p.effects.name] : []))}
      activities={pickRows.filter((p) => p.kind === "activity").flatMap((p) => (p.activities ? [p.activities.name] : []))}
      terpenes={(terpenes ?? []) as Terpene[]}
      favorites={(favorites ?? []) as Favorite[]}
      jointPoints={(tally as { sent: number; received: number }[] | null)?.[0] ?? null}
      recent={recent}
    />
    <ProfileClips hostId={profile.id} own={false} />
    </>
  );
}
