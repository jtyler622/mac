import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import SiteHeader from "@/components/SiteHeader";
import { createClient } from "@/lib/supabase/server";
import StartRoomForm, { type CirclePerson } from "./StartRoomForm";
import "../rooms.css";

export const metadata: Metadata = { title: "Start a Sesh Room | Let's Sesh" };

export default function StartRoomPage({ searchParams }: PageProps<"/rooms/start">) {
  return (
    <>
      <SiteHeader />
      <main className="page room-start-page">
        <Suspense fallback={<p className="muted">Getting your room ready…</p>}>
          <Start searchParams={searchParams} />
        </Suspense>
      </main>
    </>
  );
}

async function Start({ searchParams }: { searchParams: PageProps<"/rooms/start">["searchParams"] }) {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) redirect("/sign-in?next=/rooms/start");
  const [{ data: me }, { data: topics }, { data: circle }, { data: locked }] = await Promise.all([
    supabase.from("profiles").select("username").eq("id", auth.claims.sub).single(),
    supabase.from("room_topics").select("id, name").order("sort"),
    supabase.rpc("my_room_circle"),
    supabase.rpc("room_locked_out"),
  ]);
  // Coming from a topic on the Sesh Rooms page: that topic is filled in.
  const sp = await searchParams;
  const asked = sp.topic;
  // "Start it" on a scheduled sesh fills in its name too.
  const askedTitle = (Array.isArray(sp.title) ? sp.title[0] : sp.title)?.slice(0, 80) ?? "";
  const topicList = (topics ?? []) as { id: number; name: string }[];
  const initialTopic = topicList.find((t) => String(t.id) === (Array.isArray(asked) ? asked[0] : asked))?.id ?? null;
  return (
    <StartRoomForm
      initialTopic={initialTopic}
      initialTitle={askedTitle}
      initialPrivate={sp.private === "1"}
      username={me?.username ?? "Your"}
      topics={(topics ?? []) as { id: number; name: string }[]}
      circle={(circle ?? []) as CirclePerson[]}
      lockedOut={Boolean(locked)}
    />
  );
}
