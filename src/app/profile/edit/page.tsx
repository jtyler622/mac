import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import SiteHeader from "@/components/SiteHeader";
import { createClient } from "@/lib/supabase/server";
import { usableLooks } from "@/lib/looks";
import NotifyButton from "@/components/NotifyButton";
import EditProfileForm from "./EditProfileForm";
import RoomBans from "./RoomBans";
import "@/app/rooms/rooms.css";

export const metadata: Metadata = { title: "Edit profile | Let's Sesh" };

export default function EditProfilePage() {
  return (
    <>
      <SiteHeader />
      <main className="page">
        <div className="card narrow">
          <h1>Edit profile</h1>
          <Suspense fallback={<p className="muted">Loading…</p>}>
            <EditProfile />
          </Suspense>
        </div>
        <section className="card narrow" aria-labelledby="notify-title" style={{ marginTop: 24 }}>
          <h2 id="notify-title">Notifications</h2>
          <p className="muted small">We ask how you feel 5 minutes after you tap Smoking, or 30 after Edible. Notifications never name a strain.</p>
          <NotifyButton settings />
        </section>
        <RoomBans />
      </main>
    </>
  );
}

async function EditProfile() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) redirect("/sign-in?next=/profile/edit");
  const [{ data: profile }, avatars] = await Promise.all([
    supabase.from("profiles").select("display_name, username, avatar_id").eq("id", auth.claims.sub).single(),
    usableLooks<{ id: number; name: string; image_path: string }>(supabase, "avatars", "id, name, image_path", auth.claims.sub),
  ]);
  if (!profile) redirect("/sign-in?next=/profile/edit");
  return (
    <EditProfileForm
      current={{ displayName: profile.display_name, username: profile.username, avatarId: profile.avatar_id }}
      avatars={avatars ?? []}
    />
  );
}
