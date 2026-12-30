"use client";

import UserHigh from "@/components/UserHigh";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  VideoTrack,
  useDataChannel,
  useIsSpeaking,
  useLocalParticipant,
  useParticipants,
  useTracks,
  type TrackReferenceOrPlaceholder,
} from "@livekit/components-react";
import { Track, type Participant } from "livekit-client";
import { banFromRooms, heartbeat, hostControl, reportPerson, setOnCamera, type BanReason, type HostAction } from "../actions";
import type { RoomInfo } from "./SeshRoom";
import ClipButton from "./Clips";
import NudityGuard from "./NudityGuard";

type Meta = { username?: string; displayName?: string; avatar?: string | null; border?: string | null };
/** Sesh Room borders sold in Points Place (styles live in rooms.css). */
const BORDERS = new Set(["gold", "purple", "green", "sunset", "rainbow", "candy", "checkers", "tiedye"]);
const meta = (p: Participant): Meta => {
  try { return JSON.parse(p.metadata || "{}") as Meta; } catch { return {}; }
};
const onCam = (p: Participant) => Boolean(p.permissions?.canPublish);

/** A steady color per person, for avatars when their camera is off. */
export const colorFor = (name: string) => {
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) % 360;
  return `hsl(${h} 55% 62%)`;
};

export default function Stage({ room, me, isHost, isOrigHost, onCounts, onNotice, cameraAtStart = true, viewer = false }: {
  room: RoomInfo;
  me: string;
  isHost: boolean;
  isOrigHost: boolean;
  onCounts: (c: { cams: number; watching: number }) => void;
  onNotice: (s: string) => void;
  cameraAtStart?: boolean;
  /** Walked into an open sesh: watch and chat until the host invites you on camera. */
  viewer?: boolean;
}) {
  const participants = useParticipants();
  const { localParticipant } = useLocalParticipant();
  const cams = participants.filter(onCam);
  const watching = participants.length - cams.length;
  const camTracks = useTracks([{ source: Track.Source.Camera, withPlaceholder: true }], { onlySubscribed: false })
    .filter((t) => onCam(t.participant));
  const [ask, setAsk] = useState<"" | "ask_unmute" | "ask_camera_on" | "invited_on_camera">("");
  const [canCam, setCanCam] = useState(!viewer);
  const [showWatchers, setShowWatchers] = useState(false);
  const watchers = participants.filter((p) => !onCam(p) && p.identity !== me);
  const iAmOnCam = onCam(localParticipant);
  const [busy, setBusy] = useState(false);
  // ✂️ Clip lives at the top of the chat (for viewers too), so it's drawn there through a portal.
  const [clipSlot, setClipSlot] = useState<HTMLElement | null>(null);
  useEffect(() => {
    const find = () => setClipSlot(document.getElementById("sr-chat-tools"));
    const t = setTimeout(find, 0);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => { onCounts({ cams: cams.length, watching }); }, [cams.length, watching, onCounts]);

  // Every page in the room checks in (the server counts one per 30 s): keeps the home page's numbers
  // fresh and adds up this month's video minutes for the free-tier guard.
  const latest = useRef({ cams: 0, watching: 0 });
  useEffect(() => { latest.current = { cams: cams.length, watching }; }, [cams.length, watching]);
  useEffect(() => {
    const beat = () => heartbeat(room.id, latest.current.cams, latest.current.watching);
    beat();
    const t = setInterval(beat, 30_000);
    return () => clearInterval(t);
  }, [room.id]);

  // The host can ask (never force) someone to unmute or turn their camera on.
  useDataChannel("host", (msg) => {
    try {
      const m = JSON.parse(new TextDecoder().decode(msg.payload)) as { type: string };
      if (m.type === "ask_unmute" || m.type === "ask_camera_on") setAsk(m.type);
      if (m.type === "invited_on_camera") { setCanCam(true); setAsk("invited_on_camera"); }
    } catch { /* ignore */ }
  });

  // When the server gives a camera spot, turn the camera and mic on.
  // The first time, follow the "video on / video off" choice from the join card.
  const wasOnCam = useRef(iAmOnCam);
  const firstSpot = useRef(true);
  useEffect(() => {
    if (iAmOnCam && !wasOnCam.current) {
      const camera = firstSpot.current ? cameraAtStart : true;
      firstSpot.current = false;
      localParticipant.setCameraEnabled(camera).catch(() => onNotice("We couldn't turn on your camera. Check your browser's camera permission."));
      localParticipant.setMicrophoneEnabled(true).catch(() => null);
    }
    wasOnCam.current = iAmOnCam;
  }, [iAmOnCam, localParticipant, onNotice, cameraAtStart]);

  // Fewer people = bigger boxes. 1 fills the stage, 2 side by side, up to 8 in a tidy grid.
  const layout = camTracks.length <= 1 ? "one" : camTracks.length === 2 ? "two" : camTracks.length <= 4 ? "four" : "eight";

  return (
    <>
      <div className={`sr-grid sr-grid-${layout}`}>
        {camTracks.length === 0 ? (
          <p className="sr-empty-stage muted">Nobody&apos;s on camera yet.</p>
        ) : camTracks.map((t) => (
          <Tile
            key={t.participant.identity}
            track={t}
            room={room}
            me={me}
            isHost={isHost}
            isOrigHost={isOrigHost}
            onNotice={onNotice}
          />
        ))}
      </div>

      {clipSlot ? createPortal(<ClipButton room={room} me={me} onNotice={onNotice} />, clipSlot) : null}
      <div className="sr-stage-bottom">
        {iAmOnCam ? (
          <>
          <button
            type="button"
            className="sr-btn"
            aria-pressed={!localParticipant.isCameraEnabled}
            onClick={() => {
              localParticipant.setCameraEnabled(!localParticipant.isCameraEnabled)
                .catch(() => onNotice("We couldn't turn on your camera. Check your browser's camera permission."));
            }}
          >{localParticipant.isCameraEnabled ? "🙂 Video off" : "🎥 Video on"}</button>
          <button
            type="button"
            className="sr-btn"
            aria-pressed={!localParticipant.isMicrophoneEnabled}
            onClick={() => {
              localParticipant.setMicrophoneEnabled(!localParticipant.isMicrophoneEnabled)
                .catch(() => onNotice("We couldn't turn on your mic. Check your browser's microphone permission."));
            }}
          >{localParticipant.isMicrophoneEnabled ? "🔇 Mute" : "🎙️ Unmute"}</button>
          <button
            type="button"
            className="sr-btn"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                // Camera and mic go off right away, even if the server is slow to answer.
                await Promise.allSettled([
                  localParticipant.setCameraEnabled(false),
                  localParticipant.setMicrophoneEnabled(false),
                ]);
                const r = await setOnCamera(room.id, false);
                if ("error" in r) onNotice(r.error);
              } catch (e) {
                console.error("step off camera", e);
                onNotice("Your camera is off, but we couldn't move you to watching. Try the button again.");
              } finally {
                setBusy(false);
              }
            }}
          >{busy ? "Stepping off…" : "👀 Just watch"}</button>
          </>
        ) : !canCam ? (
          <p className="sr-watch-note">👀 Watching and chatting. The host can invite you on camera.</p>
        ) : (
          <button
            type="button"
            className="sr-btn"
            disabled={busy || cams.length >= 8}
            onClick={async () => {
              setBusy(true);
              try {
                const r = await setOnCamera(room.id, true);
                if ("error" in r) onNotice(r.error);
              } catch (e) {
                console.error("get on camera", e);
                onNotice("We couldn't reach the video server. Try again in a moment.");
              } finally {
                setBusy(false);
              }
            }}
          >{cams.length >= 8 ? "All 8 camera spots taken" : "🎥 Get on camera"}</button>
        )}
      </div>

      {iAmOnCam ? <NudityGuard roomId={room.id} onNotice={onNotice} /> : null}

      {isHost && watchers.length > 0 ? (
        <div className="sr-watchers">
          <button type="button" className="sr-btn sr-watchers-btn" aria-expanded={showWatchers} onClick={() => setShowWatchers((v) => !v)}>
            👀 Watching ({watchers.length})
          </button>
          {showWatchers ? (
            <ul className="sr-watchers-list">
              {watchers.map((p) => {
                const who = meta(p).username || p.name || "someone";
                return (
                  <li key={p.identity}>
                    <span>{who}</span>
                    <button type="button" onClick={async () => {
                      const r = await hostControl(room.id, p.identity, "invite_on_camera");
                      onNotice("error" in r ? r.error : `Invited ${who} on camera.`);
                    }}>Invite on camera</button>
                    <button type="button" onClick={async () => {
                      const r = await hostControl(room.id, p.identity, "kick");
                      onNotice("error" in r ? r.error : `${who} was removed.`);
                    }}>Kick</button>
                  </li>
                );
              })}
            </ul>
          ) : null}
        </div>
      ) : null}

      {ask ? (
        <div className="sr-ask" role="alertdialog" aria-label="The host is asking">
          <p>{ask === "ask_unmute" ? "The host is asking you to unmute." : ask === "invited_on_camera" ? "The host invited you on camera!" : "The host is asking you to turn your camera on."}</p>
          <button
            type="button"
            className="button-primary"
            onClick={async () => {
              if (ask === "ask_unmute") localParticipant.setMicrophoneEnabled(true);
              else if (ask === "invited_on_camera") {
                const r = await setOnCamera(room.id, true);
                if ("error" in r) onNotice(r.error);
              } else localParticipant.setCameraEnabled(true);
              setAsk("");
            }}
          >{ask === "ask_unmute" ? "Unmute" : ask === "invited_on_camera" ? "🎥 Get on camera" : "Turn camera on"}</button>
          <button type="button" className="button-ghost" onClick={() => setAsk("")}>Not now</button>
        </div>
      ) : null}
    </>
  );
}

function Tile({ track, room, me, isHost, isOrigHost, onNotice }: {
  track: TrackReferenceOrPlaceholder;
  room: RoomInfo;
  me: string;
  isHost: boolean;
  isOrigHost: boolean;
  onNotice: (s: string) => void;
}) {
  const p = track.participant;
  const m = meta(p);
  const name = m.username || p.name || "someone";
  const speaking = useIsSpeaking(p);
  const isMe = p.identity === me;
  const videoOn = Boolean(track.publication && !track.publication.isMuted && track.publication.track);
  const micOn = p.isMicrophoneEnabled;
  const [open, setOpen] = useState(false);
  const [banning, setBanning] = useState(false);
  const [reporting, setReporting] = useState(false);
  const role = p.identity === room.hostId ? "Host" : p.identity === room.cohostId ? "Co-host" : "";
  const menuId = `menu-${p.identity}`;

  const act = async (a: HostAction) => {
    setOpen(false);
    const r = await hostControl(room.id, p.identity, a);
    if ("error" in r) onNotice(r.error);
    else if (a === "ask_unmute" || a === "ask_camera_on") onNotice(`Asked ${name}.`);
  };

  const local = p.isLocal ? (p as unknown as { setCameraEnabled: (b: boolean) => Promise<unknown>; setMicrophoneEnabled: (b: boolean) => Promise<unknown> }) : null;

  return (
    <div
      className={`sr-tile${speaking ? " speaking" : ""}${m.border && BORDERS.has(m.border) ? " bordered" : ""}`}
      data-identity={p.identity}
      data-border={m.border && BORDERS.has(m.border) ? m.border : undefined}
    >
      <div className="sr-tile-media">
        {videoOn ? (
          <VideoTrack trackRef={track as Parameters<typeof VideoTrack>[0]["trackRef"]} className="sr-video" />
        ) : (
          <AvatarPulse name={name} avatar={m.avatar ?? null} speaking={speaking} />
        )}
        <span className="sr-tile-name">
          {!micOn ? <span aria-label="muted">🔇 </span> : null}
          {name}{isMe ? " (you)" : ""}{m.username ? <UserHigh username={m.username} /> : null}{role ? <span className="sr-role"> · {role}</span> : null}
        </span>
      </div>
      <button
        type="button"
        className="sr-tile-arrow"
        aria-expanded={open}
        aria-controls={menuId}
        aria-label={`Options for ${name}`}
        onClick={() => setOpen(!open)}
      >▾</button>
      {open ? (
        <ul id={menuId} className="sr-menu" role="menu">
          {isMe && local ? (
            <>
              <li><button role="menuitem" type="button" onClick={() => { local.setCameraEnabled(!p.isCameraEnabled); setOpen(false); }}>{p.isCameraEnabled ? "Video Off" : "Video On"}</button></li>
              <li><button role="menuitem" type="button" onClick={() => { local.setMicrophoneEnabled(!micOn); setOpen(false); }}>{micOn ? "Mute Mic" : "Unmute Mic"}</button></li>
            </>
          ) : isHost && p.identity !== room.hostId ? (
            <>
              <li><button role="menuitem" type="button" onClick={() => act(micOn ? "mute" : "ask_unmute")}>{micOn ? "Mute" : "Ask to unmute"}</button></li>
              <li><button role="menuitem" type="button" onClick={() => act(videoOn ? "camera_off" : "ask_camera_on")}>{videoOn ? "Video Off" : "Ask to turn video on"}</button></li>
              {isOrigHost ? (
                <li><button role="menuitem" type="button" onClick={() => act(p.identity === room.cohostId ? "take_back_host" : "make_cohost")}>
                  {p.identity === room.cohostId ? "Take back host" : "Make co-host"}
                </button></li>
              ) : null}
              <li><button role="menuitem" type="button" onClick={() => act("kick")}>Kick</button></li>
              <li><button role="menuitem" type="button" className="danger" onClick={() => { setOpen(false); setBanning(true); }}>Ban</button></li>
            </>
          ) : (
            <li><button role="menuitem" type="button" onClick={() => { setOpen(false); setReporting(true); }}>Report {name}</button></li>
          )}
        </ul>
      ) : null}
      {banning ? <BanDialog roomId={room.id} target={p.identity} name={name} onClose={() => setBanning(false)} /> : null}
      {reporting ? <ReportDialog roomId={room.id} target={p.identity} name={name} onClose={() => setReporting(false)} /> : null}
    </div>
  );
}

/** No avatar picked yet: one of the 10 free cloud avatars, always the same one for a name. */
function fallbackAvatar(name: string) {
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return `/avatars/cloud-${String((h % 10) + 1).padStart(2, "0")}.svg`;
}

/** Camera off: their avatar, whose color pulses, bolds and moves a little when they talk. */
export function AvatarPulse({ name, avatar, speaking }: { name: string; avatar: string | null; speaking: boolean }) {
  return (
    <div className={`sr-avatar${speaking ? " speaking" : ""}`} style={{ "--sr-color": colorFor(name) } as React.CSSProperties}>
      <span className="sr-avatar-ring" aria-hidden="true" />
      <img src={avatar || fallbackAvatar(name)} alt="" />
    </div>
  );
}

const BAN_REASONS: { value: BanReason; label: string }[] = [
  { value: "violent", label: "Violent/Aggressive/Inappropriate Language or Behavior" },
  { value: "racist", label: "Racist/Discriminatory Language or Behavior" },
  { value: "spam", label: "Spamming" },
  { value: "illegal_sale", label: "Promoting Illegal Sale of Cannabis" },
  { value: "jerk", label: "Being a Jerk" },
  { value: "other", label: "Other" },
];

function useModal(onClose: () => void) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    d.showModal();
    const close = () => onClose();
    d.addEventListener("close", close);
    return () => d.removeEventListener("close", close);
  }, [onClose]);
  return ref;
}

function BanDialog({ roomId, target, name, onClose }: { roomId: string; target: string; name: string; onClose: () => void }) {
  const ref = useModal(onClose);
  const [why, setWhy] = useState<BanReason | "">("");
  const [other, setOther] = useState("");
  const [done, setDone] = useState(false);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <dialog ref={ref} className="sr-dialog" aria-labelledby="ban-title">
      {done ? (
        <div className="sr-dialog-body">
          <p id="ban-title">
            Thanks for your report. The appropriate actions have been taken. &ldquo;{name}&rdquo; will not be allowed to join your
            Sesh Rooms anymore. You can change this action in your <a href="/profile/edit#room-bans">User Settings</a>.
          </p>
          <button type="button" className="button-primary" onClick={() => ref.current?.close()}>Peace.</button>
        </div>
      ) : (
        <form
          className="sr-dialog-body"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!why) return;
            setBusy(true);
            const r = await banFromRooms(roomId, target, why, other);
            setBusy(false);
            if ("error" in r) setErr(r.error);
            else setDone(true);
          }}
        >
          <h2 id="ban-title">Quickly tell us why you banned {name}</h2>
          <fieldset className="sr-reasons">
            <legend className="sr-only">Reason</legend>
            {BAN_REASONS.map((r) => (
              <label key={r.value} className="sr-reason">
                <input type="radio" name="ban-why" value={r.value} checked={why === r.value} onChange={() => setWhy(r.value)} />
                {r.label}
                {r.value === "other" && why === "other" ? (
                  <input className="sr-other" value={other} maxLength={300} onChange={(e) => setOther(e.target.value)} placeholder="What happened?" aria-label="Other reason" required />
                ) : null}
              </label>
            ))}
          </fieldset>
          {err ? <p className="age-error" role="alert">{err}</p> : null}
          <div className="sr-dialog-actions">
            <button type="submit" className="button-primary danger" disabled={!why || busy}>{busy ? "Banning…" : `Ban ${name}`}</button>
            <button type="button" className="button-ghost" onClick={() => ref.current?.close()}>Cancel</button>
          </div>
        </form>
      )}
    </dialog>
  );
}

function ReportDialog({ roomId, target, name, onClose }: { roomId: string; target: string; name: string; onClose: () => void }) {
  const ref = useModal(onClose);
  const [why, setWhy] = useState("");
  const [details, setDetails] = useState("");
  const [done, setDone] = useState(false);
  const [err, setErr] = useState("");
  const reasons = useMemo(() => BAN_REASONS.map((r) => r.label), []);
  return (
    <dialog ref={ref} className="sr-dialog" aria-labelledby="report-title">
      {done ? (
        <div className="sr-dialog-body">
          <p id="report-title">Thanks. Our team will take a look. You can also leave the room any time.</p>
          <button type="button" className="button-primary" onClick={() => ref.current?.close()}>Peace.</button>
        </div>
      ) : (
        <form
          className="sr-dialog-body"
          onSubmit={async (e) => {
            e.preventDefault();
            const r = await reportPerson(roomId, target, why, details);
            if ("error" in r) setErr(r.error); else setDone(true);
          }}
        >
          <h2 id="report-title">Report {name}</h2>
          <label className="room-field">
            <span className="room-field-label">What&apos;s going on?</span>
            <select value={why} onChange={(e) => setWhy(e.target.value)} required>
              <option value="" disabled>Pick one</option>
              {reasons.map((r) => <option key={r} value={r.slice(0, 60)}>{r}</option>)}
              <option value="Nudity">Nudity</option>
            </select>
          </label>
          <label className="room-field">
            <span className="room-field-label">Anything else? (optional)</span>
            <textarea value={details} maxLength={1000} onChange={(e) => setDetails(e.target.value)} rows={3} />
          </label>
          {err ? <p className="age-error" role="alert">{err}</p> : null}
          <div className="sr-dialog-actions">
            <button type="submit" className="button-primary" disabled={!why}>Send report</button>
            <button type="button" className="button-ghost" onClick={() => ref.current?.close()}>Cancel</button>
          </div>
        </form>
      )}
    </dialog>
  );
}
