import Schedule, { type Upcoming } from "./Schedule";
import { RequestTopic, TopicAsks, type TopicAsk } from "./TopicRequest";
import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import CloudShape from "@/components/CloudShape";
import { createClient } from "@/lib/supabase/server";
import SideDrawer from "@/components/SideDrawer";
import RoomTools from "./RoomTools";
import "./rooms.css";

export const metadata: Metadata = { title: "Sesh Rooms | Let's Sesh" };

type FriendRoom = {
  id: string;
  title: string;
  topic: string;
  host_username: string;
  host_avatar: string | null;
  on_camera: number;
  watching: number;
  invited: boolean;
};

type LiveRoom = {
  id: string;
  title: string;
  topic_id: number;
  topic: string;
  host_id: string;
  host_username: string;
  host_avatar: string | null;
  on_camera: number;
  watching: number;
  started_at: string;
  ends_at: string;
  is_mine: boolean;
};

export default function RoomsHome({ searchParams }: PageProps<"/rooms">) {
  return (
    <>
      <SiteHeader />
      <main className="page rooms-home">
        <Suspense fallback={<p className="muted">Finding live Sesh Rooms…</p>}>
          <Home searchParams={searchParams} />
        </Suspense>
      </main>
    </>
  );
}

async function Home({ searchParams }: { searchParams: PageProps<"/rooms">["searchParams"] }) {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const params = await searchParams;
  const pick = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
  const topicFilter = Number(pick(params.topic)) || null;
  if (!auth?.claims) return <VisitorHome topicFilter={topicFilter} />;
  const q = pick(params.q).trim().toLowerCase();
  const sort = pick(params.sort) === "new" ? "new" : "popular";

  const [{ data: roomData }, { data: topicData }, { count: pending }, { data: budgetData }, { data: friendData }, { data: askData }, { data: meData }, { data: schedData }] = await Promise.all([
    supabase.rpc("live_sesh_rooms"),
    supabase.from("room_topics").select("id, name").order("sort"),
    supabase.from("room_clips").select("id", { count: "exact", head: true }).eq("host_id", auth.claims.sub).eq("status", "pending"),
    supabase.rpc("video_budget"),
    // Friends' live rooms show first (empty until the SQL for this is run).
    supabase.rpc("friends_live_rooms"),
    // Requested topics, only filled in for moderators and admins.
    supabase.rpc("room_topic_request_list"),
    supabase.from("profiles").select("role").eq("id", auth.claims.sub).maybeSingle(),
    // Live Sesh schedule, for the picked topic (empty until the SQL for it is run).
    supabase.rpc("upcoming_seshes", topicFilter ? { topic: topicFilter } : {}),
  ]);
  const upcoming = (schedData ?? []) as Upcoming[];
  const topicAsks = (askData ?? []) as TopicAsk[];
  const isAdmin = (meData as { role?: string } | null)?.role === "admin";
  const friendRooms = (friendData ?? []) as FriendRoom[];
  const friendIds = new Set(friendRooms.map((r) => r.id));
  const budget = ((budgetData ?? []) as { state: "ok" | "warn" | "paused"; used: number | null; cap: number | null }[])[0];
  const all = (roomData ?? []) as LiveRoom[];
  const topics = (topicData ?? []) as { id: number; name: string }[];
  const liveByTopic = new Map<number, number>();
  for (const r of all) liveByTopic.set(r.topic_id, (liveByTopic.get(r.topic_id) ?? 0) + 1);

  let rooms = all.filter((r) => !friendIds.has(r.id) && (!topicFilter || r.topic_id === topicFilter)
    && (!q || `${r.title} ${r.topic} ${r.host_username}`.toLowerCase().includes(q)));
  if (sort === "new") rooms = [...rooms].sort((a, b) => b.started_at.localeCompare(a.started_at));
  const mine = all.find((r) => r.is_mine);
  const topicName = topics.find((t) => t.id === topicFilter)?.name;
  // "Start one" fills in the topic you picked (JT).
  const startHref = topicFilter ? `/rooms/start?topic=${topicFilter}` : "/rooms/start";
  const friendShown = friendRooms.filter((r) => (!topicName || r.topic === topicName)
    && (!q || `${r.title} ${r.topic} ${r.host_username}`.toLowerCase().includes(q)));

  return (
    <div className="rooms-layout">
      {/* Topics open from a side bar on the left, over the page, so the room clouds never move (JT). */}
      <SideDrawer title="Live Sesh Topics" tabLabel="Topics" storageKey="rooms-topics">
        <TopicList topics={topics} topicFilter={topicFilter} liveByTopic={liveByTopic} />
        <RequestTopic />
        <TopicAsks asks={topicAsks} isAdmin={isAdmin} />
      </SideDrawer>

      <section className="rooms-main" aria-labelledby="rooms-heading">
        <RoomTools q={q} sort={sort} />
        <div className="rooms-head">
          <h1 id="rooms-heading">Sesh Rooms{topicName ? <span className="rooms-heading-topic"> · {topicName}</span> : null}</h1>
          {mine ? (
            <Link href={`/rooms/${mine.id}`} className="button-primary rooms-start">Back to your Sesh Room</Link>
          ) : (
            <Link href={startHref} className="button-primary rooms-start">+ Start a Sesh Room</Link>
          )}
        </div>
        {pending ? (
          <Link href="/rooms/clips" className="rooms-pending">✂️ {pending} clip{pending === 1 ? "" : "s"} waiting for your OK</Link>
        ) : null}
        <p className="muted rooms-intro">
          Live video hangouts with your circle, up to 8 on camera. For now every room is private: you see rooms you started
          or were invited to.
        </p>
        {budget?.used != null ? (
          <p className={`rooms-budget${budget.state !== "ok" ? " warn" : ""}`}>
            Admin: video this month {budget.used.toLocaleString()} / {budget.cap?.toLocaleString()} free person-minutes
            {budget.state === "warn" ? " (over 80%, getting close)" : budget.state === "paused" ? " (new rooms are paused until next month)" : ""}
          </p>
        ) : budget?.state === "paused" ? (
          <p className="rooms-budget warn">Sesh Rooms are taking a break until next month. We hit this month&apos;s free video limit.</p>
        ) : null}
        {friendShown.length > 0 ? (
          <section className="rooms-friends" aria-labelledby="rooms-friends-h">
            <h2 id="rooms-friends-h">Friends live now</h2>
            <ul className="rooms-clouds">
              {friendShown.map((r) => (
                <li key={r.id}>
                  <Link href={`/rooms/${r.id}`} className="room-cloud">
                    <CloudShape />
                    <span className="room-cloud-body">
                      <span className="room-cloud-title">{r.title}</span>
                      <span className="room-cloud-topic">&ldquo;{r.topic}&rdquo;</span>
                      <span className="room-cloud-host">
                        {/* eslint-disable-next-line @next/next/no-img-element -- small local SVGs */}
                        {r.host_avatar ? <img src={r.host_avatar} alt="" width={28} height={28} /> : null}
                        {r.host_username}&apos;s Sesh Room
                      </span>
                      <span className="room-cloud-stats">
                        <span>🎥 {r.on_camera}/8 on camera</span>
                        <span>👀 {r.watching} watching</span>
                      </span>
                      {!r.invited ? <span className="room-cloud-ask">Ask {r.host_username} for an invite</span> : null}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        {rooms.length === 0 && friendShown.length > 0 ? null : rooms.length === 0 ? (
          <div className="rooms-empty card">
            <p>{q || topicFilter ? "No live rooms match that right now." : "No Sesh Rooms are live in your circle right now."}</p>
            <Link href={startHref} className="button-primary">Invite a friend and Let&apos;s Sesh!</Link>
          </div>
        ) : (
          <ul className="rooms-clouds">
            {rooms.map((r) => (
              <li key={r.id}>
                <Link href={`/rooms/${r.id}`} className="room-cloud">
                  <CloudShape />
                  <span className="room-cloud-body">
                    <span className="room-cloud-title">{r.title}</span>
                    <span className="room-cloud-topic">&ldquo;{r.topic}&rdquo;</span>
                    <span className="room-cloud-host">
                      {r.host_avatar ? <img src={r.host_avatar} alt="" width={28} height={28} /> : null}
                      {r.is_mine ? "Your room" : `${r.host_username}'s Sesh Room`}
                    </span>
                    <span className="room-cloud-stats">
                      <span>🎥 {r.on_camera}/8 on camera</span>
                      <span>👀 {r.watching} watching</span>
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        <Schedule items={upcoming} topics={topics} topicFilter={topicFilter} />
      </section>
    </div>
  );
}

function TopicList({ topics, topicFilter, liveByTopic }: { topics: { id: number; name: string }[]; topicFilter: number | null; liveByTopic: Map<number, number> }) {
  return (
    <ul className="rooms-topics">
      <li><Link href="/rooms" aria-current={!topicFilter ? "page" : undefined}>All topics</Link></li>
      {topics.map((t) => (
        <li key={t.id}>
          <Link href={`/rooms?topic=${t.id}`} aria-current={topicFilter === t.id ? "page" : undefined}>
            {t.name}
            {liveByTopic.get(t.id) ? <span className="rooms-topic-live">{liveByTopic.get(t.id)} live</span> : null}
          </Link>
        </li>
      ))}
    </ul>
  );
}

/**
 * Sesh Rooms for someone without an account (JT, 2026-12-30: look, but no video). Visitors see
 * each live room's topic and how busy it is, not its name or host. Opening one shows the "Hey there!" pop-up.
 */
async function VisitorHome({ topicFilter }: { topicFilter: number | null }) {
  const supabase = await createClient();
  const [{ data: liveData }, { data: topicData }, { data: schedData }] = await Promise.all([
    supabase.rpc("visitor_live_rooms"),
    supabase.from("room_topics").select("id, name").order("sort"),
    supabase.rpc("visitor_upcoming_seshes", topicFilter ? { topic: topicFilter } : {}),
  ]);
  const live = (liveData ?? []) as { topic_id: number; topic: string; on_camera: number; watching: number; is_private: boolean }[];
  const topics = (topicData ?? []) as { id: number; name: string }[];
  const liveByTopic = new Map<number, number>();
  for (const r of live) liveByTopic.set(r.topic_id, (liveByTopic.get(r.topic_id) ?? 0) + 1);
  const topicName = topics.find((t) => t.id === topicFilter)?.name;
  const shown = live.filter((r) => !topicFilter || r.topic_id === topicFilter);

  return (
    <div className="rooms-layout">
      <SideDrawer title="Live Sesh Topics" tabLabel="Topics" storageKey="rooms-topics">
        <TopicList topics={topics} topicFilter={topicFilter} liveByTopic={liveByTopic} />
        <RequestTopic signedIn={false} />
      </SideDrawer>
      <section className="rooms-main" aria-labelledby="rooms-heading">
        <div className="rooms-head">
          <h1 id="rooms-heading">Sesh Rooms{topicName ? <span className="rooms-heading-topic"> · {topicName}</span> : null}</h1>
          <Link href="/rooms/start" className="button-primary rooms-start">+ Start a Sesh Room</Link>
        </div>
        <p className="muted rooms-intro">Live video hangouts, up to 8 on camera. Here&apos;s what people are chatting about right now. You&apos;ll need an account to go in.</p>
        {shown.length === 0 ? (
          <div className="rooms-empty card"><p>{topicName ? "No live rooms on this topic right now." : "No Sesh Rooms are live right now."}</p></div>
        ) : (
          <ul className="rooms-clouds">
            {shown.map((r, i) => (
              <li key={i}>
                <Link href="/rooms/start" className="room-cloud">
                  <CloudShape />
                  <span className="room-cloud-body">
                    <span className="room-cloud-title">{r.topic}</span>
                    <span className="room-cloud-host">{r.is_private ? "🔒 Private" : "🌐 Open"} Sesh Room</span>
                    <span className="room-cloud-stats">
                      <span>🎥 {r.on_camera}/8 on camera</span>
                      <span>👀 {r.watching} watching</span>
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        <Schedule items={(schedData ?? []) as Upcoming[]} topics={topics} topicFilter={topicFilter} signedIn={false} />
      </section>
    </div>
  );
}
