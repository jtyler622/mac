import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import SiteHeader from "@/components/SiteHeader";
import { createClient } from "@/lib/supabase/server";
import StartRoomForm, { type CirclePerson } from "./StartRoomForm";
import "../rooms.css";

export const metadata: Metadata = { title: "Start a Sesh Room | Let's Sesh" };

export default function StartRoomPage() {
  return (
    <>
      <SiteHeader />
      <main className="page room-start-page">
        <Suspense fallback={<p className="muted">Getting your room ready…</p>}>
          <Start />
        </Suspense>
      </main>
    </>
  );
}

async function Start() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) redirect("/sign-in?next=/rooms/start");
  const [{ data: me }, { data: topics }, { data: circle }, { data: locked }] = await Promise.all([
    supabase.from("profiles").select("username").eq("id", auth.claims.sub).single(),
    supabase.from("room_topics").select("id, name").order("sort"),
    supabase.rpc("my_room_circle"),
    supabase.rpc("room_locked_out"),
  ]);
  return (
    <StartRoomForm
      username={me?.username ?? "Your"}
      topics={(topics ?? []) as { id: number; name: string }[]}
      circle={(circle ?? []) as CirclePerson[]}
      lockedOut={Boolean(locked)}
    />
  );
}
