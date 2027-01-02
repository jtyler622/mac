"use client";

import JointIcon from "@/components/JointIcon";
import UserHigh from "@/components/UserHigh";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LiveKitRoom, RoomAudioRenderer, StartAudio } from "@livekit/components-react";
import { DisconnectReason } from "livekit-client";
import { createClient } from "@/lib/supabase/client";
import { endRoom, extendRoom, getJoinPass, lockRoom, setRoomPrivacy, updateRoom, type JoinPass } from "../actions";
import Stage from "./Stage";
import Comments from "./Comments";
import Floaters from "./Floaters";
import InviteDialog from "./InviteDialog";
import Duck from "./Duck";
import SeshBuddies from "./SeshBuddies";
import Sparkles from "@/components/Sparkles";
import OnlineFriends from "./OnlineFriends";
import VibeTicker from "./VibeTicker";
import RoomQuestion from "./RoomQuestion";

export type RoomInfo = {
  id: string;
  hostId: string;
  cohostId: string | null;
  hostUsername: string;
  title: string;
  topicId: number;
  status: "live" | "ended";
  endsAt: string;
  startedAt: string;
  locked: boolean;
  isPrivate: boolean;
};
export type CommentRow = { id: number; user_id: string; username: string; body: string; likes: number; floated_at: string | null; created_at: string };
export type PinRow = { id: number; comment_id: number | null; room_id: string | null; username: string; body: string; likes: number; scope: "sesh" | "forever"; created_at: string };

const fmt = (s: number) => {
  const m = Math.floor(s / 60);
  const sec = s % 60;
  return m >= 60 ? `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}:${String(sec).padStart(2, "0")}` : `${m}:${String(sec).padStart(2, "0")}`;
};

export default function SeshRoom(props: {
  room: RoomInfo;
  me: string;
  myUsername: string;
  access: string;
  topics: { id: number; name: string }[];
  initialComments: CommentRow[];
  initialLiked: number[];
  initialPins: PinRow[];
  videoReady: boolean;
}) {
  const { me, topics, videoReady } = props;
  const router = useRouter();
  const [room, setRoom] = useState(props.room);
  const [pass, setPass] = useState<JoinPass | null>(null);
  const [joinError, setJoinError] = useState("");
  const [joining, setJoining] = useState(false);
  const [left, setLeft] = useState<string>("");
  const [counts, setCounts] = useState({ cams: 0, watching: 0 });
  const [now, setNow] = useState(() => Date.now());
  const [notice, setNotice] = useState("");
  const [editing, setEditing] = useState(false);
  const [inviting, setInviting] = useState(false);
  const supabase = useMemo(() => createClient(), []);

  const isOrigHost = me === room.hostId;
  const isHost = isOrigHost || me === room.cohostId;
  const canEnter = ["host", "cohost", "guest", "guest_locked"].includes(props.access);
  const topicName = topics.find((t) => t.id === room.topicId)?.name ?? "";
  const secondsLeft = Math.max(0, Math.floor((new Date(room.endsAt).getTime() - now) / 1000));
  const ended = room.status === "ended" || secondsLeft === 0;
  // Corner clock counts DOWN; hovering it shows time spent / the room's limit (45:00, more after extra time).
  const startMs = new Date(room.startedAt).getTime();
  const totalSeconds = Math.max(0, Math.round((new Date(room.endsAt).getTime() - startMs) / 1000));
  const elapsed = Math.min(totalSeconds, Math.max(0, Math.floor((now - startMs) / 1000)));
  const [cameraAtStart, setCameraAtStart] = useState(true);
  const stageRef = useRef<HTMLElement>(null);
  const srRef = useRef<HTMLDivElement>(null);
  const [timePopClosed, setTimePopClosed] = useState(false);
  const [balance, setBalance] = useState<number | null>(null);
  const [adding, setAdding] = useState(false);
  const [greenAt, setGreenAt] = useState<null | { x: number; y: number; key: number }>(null);
  const showTimePop = secondsLeft > 0 && secondsLeft <= 300 && !ended && Boolean(pass) && !timePopClosed;

  // The extra-time pop-up needs your Joint Points balance (to show "Need some? Shop" if you're short).
  useEffect(() => {
    if (!showTimePop || balance !== null) return;
    supabase.rpc("my_points").then(({ data }) => {
      const row = Array.isArray(data) ? data[0] : data;
      setBalance(Number((row as { balance?: number } | null)?.balance ?? 0));
    });
  }, [showTimePop, balance, supabase]);

  // Clock.
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  // Title, topic, co-host, time and "ended" change live for everyone.
  useEffect(() => {
    const ch = supabase
      .channel(`room-${room.id}`)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "sesh_rooms", filter: `id=eq.${room.id}` }, (p) => {
        const r = p.new as { title: string; topic_id: number; cohost_id: string | null; status: RoomInfo["status"]; ends_at: string; locked: boolean; is_private?: boolean };
        setRoom((old) => ({ ...old, title: r.title, topicId: r.topic_id, cohostId: r.cohost_id, status: r.status, endsAt: r.ends_at, locked: r.locked, isPrivate: r.is_private ?? old.isPrivate }));
      })
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [supabase, room.id]);

  // When time runs out, whoever is here closes the room (the database allows it once time is up).
  const closing = useRef(false);
  useEffect(() => {
    if (room.status === "live" && secondsLeft === 0 && pass && !closing.current) {
      closing.current = true;
      endRoom(room.id).then(() => setRoom((r) => ({ ...r, status: "ended" })));
    }
  }, [secondsLeft, room.status, room.id, pass]);

  const join = useCallback(async (camera: boolean) => {
    setJoining(true);
    setJoinError("");
    const res = await getJoinPass(room.id, camera);
    setJoining(false);
    if ("error" in res) setJoinError(res.error);
    else {
      setPass(res);
      if (camera && res.full) setNotice("All 8 camera spots are taken, so you're watching for now. You can still comment.");
    }
  }, [room.id]);

  const addTime = async (e?: React.MouseEvent<HTMLElement>) => {
    if (adding) return;
    setAdding(true);
    const btn = e?.currentTarget.getBoundingClientRect();
    const res = await extendRoom(room.id);
    setAdding(false);
    if ("error" in res) setNotice(res.error);
    else if (res.result === "short") { setBalance(0); setTimePopClosed(false); setNotice("You need 20 Joint Points to add 25 minutes."); }
    else {
      setNotice("+25 minutes! You got 12 Joint Points back. 🎉");
      setBalance(null);
      setTimePopClosed(true);
      const st = srRef.current?.getBoundingClientRect();
      if (btn && st) {
        setGreenAt({ x: btn.left - st.left + btn.width / 2, y: btn.top - st.top + btn.height / 2, key: Date.now() });
        setTimeout(() => setGreenAt(null), 1300);
      }
    }
  };

  const end = async () => {
    if (!confirmEnd()) return;
    await endRoom(room.id);
    setRoom((r) => ({ ...r, status: "ended" }));
  };
  const [askEnd, setAskEnd] = useState(false);
  const confirmEnd = () => {
    if (!askEnd) { setAskEnd(true); setTimeout(() => setAskEnd(false), 4000); return false; }
    return true;
  };

  if (!canEnter && props.access !== "ended") {
    const msg: Record<string, string> = {
      not_invited: "This Sesh Room is private. Ask the host to invite you.",
      paused: "This sesh can't take new people right now. We're at this month's free video limit.",
      kicked: "The host removed you from this Sesh Room.",
      banned: "You can't join this host's Sesh Rooms.",
      locked_out: "You can't join Sesh Rooms right now because of recent bans.",
    };
    return (
      <div className="page"><div className="card narrow">
        <h1>{room.hostUsername}&apos;s Sesh Room</h1>
        <p className="muted">{msg[props.access] ?? "You can't join this Sesh Room."}</p>
        {props.access === "locked_out" ? <Link href="/contact?reason=room_ban">Think it&apos;s a mistake? Send us a message.</Link> : null}
        <Link href="/rooms" className="button-primary">See Sesh Rooms</Link>
      </div></div>
    );
  }

  const headTitle = editing ? (
    <EditTitle
      room={room}
      topics={topics}
      onDone={() => setEditing(false)}
      onSave={async (t, tp) => {
        const res = await updateRoom(room.id, t, tp);
        if ("error" in res) return res.error;
        setRoom((r) => ({ ...r, title: t, topicId: tp }));
        setEditing(false);
        return "";
      }}
    />
  ) : (
    <>
      <h1 className="sr-head-title">
        {room.title}
        {isHost && !ended ? (
          <button type="button" className="sr-edit" onClick={() => setEditing(true)} aria-label="Change the title or topic">✏️</button>
        ) : null}
      </h1>
      <p className="sr-head-details">
        {room.hostUsername}&apos;s Sesh Room<UserHigh username={room.hostUsername} /> · {topicName} · {room.isPrivate ? "🔒 Private" : "🌐 Open"}
      </p>
    </>
  );

  return (
    <div className={`sr${pass && !pass.onCamera ? " sr-watcher" : ""}`} ref={srRef}>
      <OnlineFriends roomId={room.id} isHost={isHost} />
      {/* Top of the page: back to Sesh Rooms, the title with its details, then the clock and options. */}
      <div className="sr-top">
        <Link href="/rooms" className="room-tool sr-back">← Sesh Rooms</Link>
        <div className="sr-head">
          {headTitle}
          {!ended ? <RoomQuestion supabase={supabase} roomId={room.id} topicId={room.topicId} /> : null}
          {!ended ? <VibeTicker /> : null}
        </div>
        {!ended ? (
          <div className="sr-top-right">
            <span
              className={`sr-clock${secondsLeft < 300 ? " low" : ""}`}
              tabIndex={0}
              aria-label={`${fmt(secondsLeft)} left. ${fmt(elapsed)} spent of ${fmt(totalSeconds)}.`}
            >
              ⏱ {fmt(secondsLeft)}
              <span className="sr-clock-tip" aria-hidden="true">{fmt(elapsed)} spent / {Math.round(totalSeconds / 60)} minutes</span>
            </span>
            <RoomOptions
              canAddTime={Boolean(pass)}
              adding={adding}
              onAddTime={addTime}
              isHost={isHost}
              locked={room.locked}
              onLock={async () => {
                const r = await lockRoom(room.id, !room.locked);
                if ("error" in r) setNotice(r.error); else setRoom((x) => ({ ...x, locked: !x.locked }));
              }}
              onEdit={isHost ? () => setEditing(true) : null}
              isPrivate={room.isPrivate}
              onPrivacy={async () => {
                const r = await setRoomPrivacy(room.id, !room.isPrivate);
                if ("error" in r) setNotice(r.error); else setRoom((x) => ({ ...x, isPrivate: !x.isPrivate }));
              }}
            />
            {isOrigHost ? (
              <button type="button" className="sr-head-btn danger" onClick={end}>{askEnd ? "Tap again to end" : <>End<span className="sr-opt-word"> Sesh</span></>}</button>
            ) : pass ? (
              <button type="button" className="sr-head-btn" onClick={() => { setPass(null); router.push("/rooms"); }}>Leave</button>
            ) : null}
          </div>
        ) : <span />}
      </div>

      {notice ? (
        <p className="sr-notice" role="status">
          {notice} <button type="button" onClick={() => setNotice("")} aria-label="Dismiss">✕</button>
        </p>
      ) : null}

      <section className="sr-stage" aria-label="Live video" ref={stageRef}>
        {/* Comments with 2+ likes float up and stay along the top of the screen. */}
        <Floaters roomId={room.id} hostId={room.hostId} isHost={isHost} initialPins={props.initialPins} />

        {ended ? (
          <div className="sr-ended">
            <p className="sr-ended-title">This Sesh has ended. Peace ✌️</p>
            {isOrigHost ? <Link href="/rooms/clips" className="button-primary">Review clips from this room</Link> : null}
            <Link href="/rooms" className="button-ghost">Back to Sesh Rooms</Link>
          </div>
        ) : !pass ? (
          <div className="sr-join card">
            {left ? <p className="sr-left">{left}</p> : null}
            <p className="sr-join-title">{isHost ? "Ready to go live?" : `Join ${room.hostUsername}'s Sesh Room`}</p>
            <p className="muted small">
              ✂️ Clips are on: anyone here can save the last 15 seconds. {isOrigHost ? "You decide" : `${room.hostUsername} decides`} which clips get posted.
            </p>
            {!videoReady ? (
              <p className="age-error">Live video isn&apos;t switched on yet (the LiveKit keys still need to be added). Comments work.</p>
            ) : (
              <>
              <fieldset className="sr-cam-choice">
                <legend className="small">Your camera when you join</legend>
                <label><input type="radio" name="cam-start" checked={cameraAtStart} onChange={() => setCameraAtStart(true)} /> 🎥 Video on</label>
                <label><input type="radio" name="cam-start" checked={!cameraAtStart} onChange={() => setCameraAtStart(false)} /> 🙂 Video off (just my avatar)</label>
              </fieldset>
              <div className="sr-join-buttons">
                <button type="button" className="button-primary" disabled={joining} onClick={() => join(true)}>
                  {joining ? "Joining…" : isHost ? (cameraAtStart ? "🎥 Go live" : "🎙️ Go live, video off") : (cameraAtStart ? "🎥 Join on camera" : "🎙️ Join, video off")}
                </button>
                {!isOrigHost ? (
                  <button type="button" className="button-ghost" disabled={joining} onClick={() => join(false)}>👀 Just watch</button>
                ) : null}
              </div>
              </>
            )}
            {joinError ? <p className="age-error" role="alert">{joinError}</p> : null}
          </div>
        ) : (
          <LiveKitRoom
            token={pass.token}
            serverUrl={pass.url}
            connect
            video={pass.onCamera && cameraAtStart}
            audio={pass.onCamera}
            options={{ adaptiveStream: true, dynacast: true }}
            onDisconnected={(reason) => {
              setPass(null);
              if (reason === DisconnectReason.PARTICIPANT_REMOVED) {
                setLeft("The host removed you from this Sesh Room.");
                router.refresh();
              } else if (reason === DisconnectReason.ROOM_DELETED) {
                setRoom((r) => ({ ...r, status: "ended" }));
              } else if (reason !== DisconnectReason.CLIENT_INITIATED) {
                setLeft("You got disconnected. Join again when you're ready.");
              }
            }}
            onError={(e) => setNotice(`Video problem: ${e.message}`)}
            className="sr-lk"
          >
            <Stage
              room={room}
              me={me}
              isHost={isHost}
              isOrigHost={isOrigHost}
              onCounts={setCounts}
              onNotice={setNotice}
              cameraAtStart={cameraAtStart}
              viewer={pass.role === "viewer"}
            />
            <Duck roomId={room.id} startedAt={room.startedAt} onNotice={setNotice} />
            <SeshBuddies />
            <RoomAudioRenderer />
            <StartAudio label="🔊 Tap to hear the room" className="sr-start-audio" />
          </LiveKitRoom>
        )}

        {/* Corners: on camera (top left), Invite (top right, hosts), watching (bottom right). */}
        {!ended ? (
          <>
            <p className="sr-corner sr-count" aria-label={`${counts.cams} of 8 on camera`}>🎥 {counts.cams}/8</p>
            {isHost ? (
              <button type="button" className="sr-corner sr-btn sr-invite-on" onClick={() => setInviting(true)}>+ Invite</button>
            ) : null}
            <p className="sr-corner sr-watching" aria-label={`${counts.watching} watching`}>👀 {counts.watching}</p>
          </>
        ) : null}
        {showTimePop ? (
          <div className="sr-time-pop" role="status">
            <button type="button" className="sr-time-pop-x" aria-label="Close" onClick={() => setTimePopClosed(true)}>✕</button>
            <p className="sr-time-pop-left">⏳ {Math.ceil(secondsLeft / 60)} min left in this sesh</p>
            {balance !== null && balance < 20 ? (
              <p>Users get Joint Points when they log strains and Live Sesh! Need some? <Link href="/points">Shop</Link></p>
            ) : (
              <>
                <p><strong>Joint Points get you extra time!</strong> 20 = 25 minutes</p>
                <button type="button" className="button-primary sr-time-pop-buy" onClick={addTime} disabled={adding || balance === null}>
                  {adding ? "Adding…" : <><JointIcon /> Add 25 min · 20 JP</>}
                </button>
                <p className="small muted">You get 12 Joint Points back.</p>
              </>
            )}
          </div>
        ) : null}
      </section>
      {greenAt ? <Sparkles key={greenAt.key} x={greenAt.x} y={greenAt.y} color="green" /> : null}

      <Comments
        roomId={room.id}
        me={me}
        isHost={isHost}
        canPost={!ended}
        initial={props.initialComments}
        initialLiked={props.initialLiked}
      />

      {inviting ? <InviteDialog roomId={room.id} onClose={() => setInviting(false)} /> : null}
    </div>
  );
}

function EditTitle({ room, topics, onSave, onDone }: {
  room: RoomInfo;
  topics: { id: number; name: string }[];
  onSave: (title: string, topic: number) => Promise<string>;
  onDone: () => void;
}) {
  const [title, setTitle] = useState(room.title);
  const [topic, setTopic] = useState(room.topicId);
  const [err, setErr] = useState("");
  return (
    <form
      className="sr-edit-form"
      onSubmit={async (e) => {
        e.preventDefault();
        setErr(await onSave(title, topic));
      }}
    >
      <label className="sr-only" htmlFor="sr-edit-title">Title</label>
      <input id="sr-edit-title" value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} />
      <label className="sr-only" htmlFor="sr-edit-topic">Topic</label>
      <select id="sr-edit-topic" value={topic} onChange={(e) => setTopic(Number(e.target.value))}>
        {topics.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
      </select>
      <button type="submit" className="sr-btn">Save</button>
      <button type="button" className="sr-btn" onClick={onDone}>Cancel</button>
      {err ? <p className="age-error" role="alert">{err}</p> : null}
    </form>
  );
}

/** "⋯ Options" at the top of the room: extra time, lock, edit title. */
function RoomOptions({ canAddTime, adding, onAddTime, isHost, locked, onLock, onEdit, isPrivate, onPrivacy }: {
  canAddTime: boolean;
  adding: boolean;
  onAddTime: (e?: React.MouseEvent<HTMLElement>) => void;
  isHost: boolean;
  locked: boolean;
  onLock: () => void;
  onEdit: (() => void) | null;
  isPrivate: boolean;
  onPrivacy: () => void;
}) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (!wrap.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", away); document.removeEventListener("keydown", esc); };
  }, [open]);
  if (!canAddTime && !isHost) return null;
  return (
    <div className="sr-options" ref={wrap}>
      <button type="button" className="sr-head-btn" aria-expanded={open} aria-haspopup="menu" aria-label="Options" onClick={() => setOpen(!open)}>⋯<span className="sr-opt-word"> Options</span></button>
      {open ? (
        <ul className="sr-menu sr-options-menu" role="menu">
          {canAddTime ? (
            <li><button role="menuitem" type="button" disabled={adding} onClick={(e) => { onAddTime(e); setOpen(false); }}>⏱ +25 min · 20 Joint Points</button></li>
          ) : null}
          {isHost ? (
            <li><button role="menuitem" type="button" onClick={() => { onLock(); setOpen(false); }}>{locked ? "🔐 Unlock room" : "🔓 Lock room"}</button></li>
          ) : null}
          {isHost ? (
            <li><button role="menuitem" type="button" onClick={() => { onPrivacy(); setOpen(false); }}>{isPrivate ? "🌐 Make it open" : "🔒 Make it private"}</button></li>
          ) : null}
          {onEdit ? (
            <li><button role="menuitem" type="button" onClick={() => { onEdit(); setOpen(false); }}>✏️ Edit title or topic</button></li>
          ) : null}
        </ul>
      ) : null}
    </div>
  );
}
