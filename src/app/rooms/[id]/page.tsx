import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import SiteHeader from "@/components/SiteHeader";
import { createClient } from "@/lib/supabase/server";
import { livekitReady } from "@/lib/livekit";
import SeshRoom, { type RoomInfo, type CommentRow, type PinRow } from "./SeshRoom";
import "../rooms.css";

export const metadata: Metadata = { title: "Sesh Room | Let's Sesh" };

export default function RoomPage({ params }: PageProps<"/rooms/[id]">) {
  return (
    <>
      <SiteHeader />
      <main className="room-page">
        <Suspense fallback={<p className="muted page">Opening the Sesh Room…</p>}>
          <Room params={params} />
        </Suspense>
      </main>
    </>
  );
}

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function Room({ params }: { params: PageProps<"/rooms/[id]">["params"] }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) redirect(`/sign-in?next=/rooms/${id}`);
  const me = auth.claims.sub as string;

  const notHere = (msg: string) => (
    <div className="page"><div className="card narrow">
      <h1>Sesh Room</h1>
      <p className="muted">{msg}</p>
      <Link href="/rooms" className="button-primary">See Sesh Rooms</Link>
    </div></div>
  );
  if (!uuid.test(id)) return notHere("We couldn't find that Sesh Room.");

  const { data: room } = await supabase
    .from("sesh_rooms")
    .select("id, host_id, cohost_id, title, topic_id, is_private, locked, status, ends_at, started_at, profiles!sesh_rooms_host_id_fkey(username, avatars(image_path))")
    .eq("id", id)
    .maybeSingle();
  if (!room) return notHere("This Sesh Room is private. Ask the host to invite you.");

  const [{ data: check }, { data: topics }, { data: comments }, { data: likes }, { data: pins }, { data: myProfile }] = await Promise.all([
    supabase.rpc("room_join_check", { room: id }),
    supabase.from("room_topics").select("id, name").order("sort"),
    supabase.from("room_comments").select("id, user_id, username, body, likes, floated_at, created_at")
      .eq("room_id", id).eq("hidden", false).order("created_at", { ascending: false }).limit(80),
    supabase.from("room_comment_likes").select("comment_id").eq("room_id", id).eq("user_id", me),
    supabase.from("room_pins").select("id, comment_id, room_id, username, body, likes, scope, created_at").eq("host_id", room.host_id),
    supabase.from("profiles").select("username").eq("id", me).single(),
  ]);

  const host = room.profiles as unknown as { username: string; avatars: { image_path: string } | null } | null;
  const info: RoomInfo = {
    id: room.id,
    hostId: room.host_id,
    cohostId: room.cohost_id,
    hostUsername: host?.username ?? "Someone",
    title: room.title,
    topicId: room.topic_id,
    status: room.status as RoomInfo["status"],
    endsAt: room.ends_at,
    startedAt: room.started_at,
    locked: room.locked,
    isPrivate: room.is_private !== false,
  };
  return (
    <SeshRoom
      room={info}
      me={me}
      myUsername={myProfile?.username ?? ""}
      access={String(check)}
      topics={(topics ?? []) as { id: number; name: string }[]}
      initialComments={((comments ?? []) as CommentRow[]).reverse()}
      initialLiked={(likes ?? []).map((l) => Number(l.comment_id))}
      initialPins={(pins ?? []) as PinRow[]}
      videoReady={livekitReady()}
    />
  );
}
