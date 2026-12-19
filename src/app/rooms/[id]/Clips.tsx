"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useTracks } from "@livekit/components-react";
import { Track } from "livekit-client";
import { createClient } from "@/lib/supabase/client";
import { submitClip } from "../actions";
import type { RoomInfo } from "./SeshRoom";
import { colorFor } from "./Stage";

/**
 * Clips: everyone's browser keeps the last ~17-34 seconds of the room (all the camera boxes plus
 * everyone's audio) in memory. Nothing is saved or sent anywhere until someone taps ✂️ Clip.
 * Then they trim it (3 to 17 seconds, starting as the last 15) and it goes to the HOST to post or toss.
 * Free: the recording happens in the browser, not on LiveKit's paid recording service.
 */
const CYCLE_MS = 34_000; // each recorder restarts every 34 s; two of them, 17 s apart, so one always has 17+ s
const W = 640;
const H = 360;
const FPS = 12;

type Slot = { rec: MediaRecorder | null; chunks: Blob[]; startedAt: number };

const pickMime = () => {
  if (typeof MediaRecorder === "undefined") return "";
  for (const m of ["video/webm;codecs=vp8,opus", "video/webm", "video/mp4;codecs=avc1,mp4a", "video/mp4"]) {
    if (MediaRecorder.isTypeSupported(m)) return m;
  }
  return "";
};

/** Draws the camera boxes, as laid out on screen, onto one 640x360 picture. */
function drawRoom(ctx: CanvasRenderingContext2D, title: string) {
  ctx.fillStyle = "#2f2b18";
  ctx.fillRect(0, 0, W, H);
  const grid = document.querySelector(".sr-grid") as HTMLElement | null;
  if (grid) {
    const g = grid.getBoundingClientRect();
    const scale = Math.min(W / g.width, (H - 28) / g.height);
    const offX = (W - g.width * scale) / 2;
    const offY = 28 + (H - 28 - g.height * scale) / 2;
    grid.querySelectorAll<HTMLElement>(".sr-tile").forEach((tile) => {
      const r = tile.getBoundingClientRect();
      const x = offX + (r.left - g.left) * scale;
      const y = offY + (r.top - g.top) * scale;
      const w = r.width * scale;
      const h = r.height * scale;
      const video = tile.querySelector("video");
      if (video && video.readyState >= 2 && video.videoWidth) {
        // Cover-fit the video into its box.
        const vr = video.videoWidth / video.videoHeight;
        const br = w / h;
        let sw = video.videoWidth, sh = video.videoHeight, sx = 0, sy = 0;
        if (vr > br) { sw = sh * br; sx = (video.videoWidth - sw) / 2; } else { sh = sw / br; sy = (video.videoHeight - sh) / 2; }
        ctx.drawImage(video, sx, sy, sw, sh, x, y, w, h);
      } else {
        const name = tile.querySelector(".sr-tile-name")?.textContent?.replace(/^🔇\s*/, "") ?? "?";
        ctx.fillStyle = "#fff5eb";
        ctx.fillRect(x, y, w, h);
        ctx.fillStyle = colorFor(name.split(/[ ·(]/)[0]);
        ctx.beginPath();
        ctx.arc(x + w / 2, y + h / 2, Math.min(w, h) * 0.28, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#fff";
        ctx.font = `600 ${Math.round(Math.min(w, h) * 0.22)}px sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(name.slice(0, 1).toUpperCase(), x + w / 2, y + h / 2);
      }
      const label = tile.querySelector(".sr-tile-name")?.textContent ?? "";
      ctx.fillStyle = "rgba(0,0,0,.45)";
      ctx.fillRect(x, y + h - 18, Math.min(w, ctx.measureText(label).width + 14), 18);
      ctx.fillStyle = "#fff";
      ctx.font = "500 11px sans-serif";
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(label, x + 6, y + h - 9);
    });
  }
  // Title and watermark.
  ctx.fillStyle = "#fff";
  ctx.font = "600 14px sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(title.slice(0, 60), 10, 14);
  ctx.textAlign = "right";
  ctx.font = "500 11px sans-serif";
  ctx.fillStyle = "rgba(255,255,255,.8)";
  ctx.fillText("☁ Let's Sesh · connectandsesh.com", W - 10, 14);
}

export default function ClipButton({ room, me, onNotice }: { room: RoomInfo; me: string; onNotice: (s: string) => void }) {
  const mime = useMemo(() => pickMime(), []);
  const micTracks = useTracks([Track.Source.Microphone], { onlySubscribed: false });
  const slots = useRef<Slot[]>([{ rec: null, chunks: [], startedAt: 0 }, { rec: null, chunks: [], startedAt: 0 }]);
  const streamRef = useRef<MediaStream | null>(null);
  const audio = useRef<{ ctx: AudioContext; dest: MediaStreamAudioDestinationNode; nodes: Map<string, MediaStreamAudioSourceNode> } | null>(null);
  const titleRef = useRef(room.title);
  useEffect(() => { titleRef.current = room.title; }, [room.title]);
  const [clip, setClip] = useState<{ blob: Blob; duration: number } | null>(null);

  // Build the picture + sound stream once, and keep two staggered recorders running.
  useEffect(() => {
    if (!mime || typeof document === "undefined") return;
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const draw = setInterval(() => drawRoom(ctx, titleRef.current), 1000 / FPS);
    const actx = new AudioContext();
    const dest = actx.createMediaStreamDestination();
    audio.current = { ctx: actx, dest, nodes: new Map() };
    const stream = new MediaStream([...canvas.captureStream(FPS).getVideoTracks(), ...dest.stream.getAudioTracks()]);
    streamRef.current = stream;

    const startSlot = (i: number) => {
      const s = slots.current[i];
      try { if (s.rec && s.rec.state !== "inactive") s.rec.stop(); } catch { /* already stopped */ }
      const chunks: Blob[] = [];
      const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 900_000, audioBitsPerSecond: 64_000 });
      rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
      rec.start(1000);
      slots.current[i] = { rec, chunks, startedAt: Date.now() };
    };
    startSlot(0);
    const t0 = setInterval(() => startSlot(0), CYCLE_MS);
    let t1: ReturnType<typeof setInterval> | undefined;
    const delay = setTimeout(() => { startSlot(1); t1 = setInterval(() => startSlot(1), CYCLE_MS); }, CYCLE_MS / 2);

    const allSlots = slots.current;
    return () => {
      clearInterval(draw); clearInterval(t0); clearTimeout(delay); if (t1) clearInterval(t1);
      for (const s of allSlots) { try { if (s.rec && s.rec.state !== "inactive") s.rec.stop(); } catch { /* ignore */ } }
      stream.getTracks().forEach((t) => t.stop());
      actx.close();
    };
  }, [mime]);

  // Mix everyone's microphone into the recording.
  useEffect(() => {
    const a = audio.current;
    if (!a) return;
    const live = new Set<string>();
    for (const t of micTracks) {
      const mst = t.publication?.track?.mediaStreamTrack;
      const sid = t.publication?.trackSid;
      if (!mst || !sid) continue;
      live.add(sid);
      if (!a.nodes.has(sid)) {
        try {
          const node = a.ctx.createMediaStreamSource(new MediaStream([mst]));
          node.connect(a.dest);
          a.nodes.set(sid, node);
        } catch { /* track not ready */ }
      }
    }
    for (const [sid, node] of a.nodes) if (!live.has(sid)) { node.disconnect(); a.nodes.delete(sid); }
  }, [micTracks]);

  const take = async () => {
    // Use the recorder that has been running longest.
    const s = [...slots.current].filter((x) => x.rec && x.rec.state === "recording").sort((a, b) => a.startedAt - b.startedAt)[0];
    if (!s?.rec) return onNotice("Clips need a moment to warm up. Try again in a few seconds.");
    audio.current?.ctx.resume();
    await new Promise<void>((resolve) => {
      const rec = s.rec!;
      const done = () => { rec.removeEventListener("dataavailable", done); resolve(); };
      rec.addEventListener("dataavailable", done);
      rec.requestData();
      setTimeout(resolve, 1500);
    });
    const duration = (Date.now() - s.startedAt) / 1000;
    if (duration < 3) return onNotice("Clips need at least 3 seconds. Try again in a moment.");
    setClip({ blob: new Blob(s.chunks, { type: mime.split(";")[0] }), duration });
  };

  if (!mime) return null;
  return (
    <>
      <button type="button" className="sr-btn sr-clip" onClick={take} title="Save the last 15 seconds">✂️ Clip</button>
      {clip ? <ClipEditor room={room} me={me} clip={clip} mime={mime} onClose={() => setClip(null)} onNotice={onNotice} /> : null}
    </>
  );
}

function ClipEditor({ room, me, clip, mime, onClose, onNotice }: {
  room: RoomInfo;
  me: string;
  clip: { blob: Blob; duration: number };
  mime: string;
  onClose: () => void;
  onNotice: (s: string) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const url = useMemo(() => URL.createObjectURL(clip.blob), [clip.blob]);
  const dur = Math.round(clip.duration * 10) / 10;
  const [start, setStart] = useState(Math.max(0, Math.round((dur - 15) * 10) / 10));
  const [end, setEnd] = useState(dur);
  const [caption, setCaption] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const len = Math.round((end - start) * 10) / 10;

  useEffect(() => {
    const d = ref.current;
    d?.showModal();
    d?.addEventListener("close", onClose);
    return () => { d?.removeEventListener("close", onClose); URL.revokeObjectURL(url); };
  }, [onClose, url]);

  // Preview loops the trimmed part.
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    const onTime = () => { if (v.currentTime >= end || v.currentTime < start - 0.3) v.currentTime = start; };
    v.addEventListener("timeupdate", onTime);
    return () => v.removeEventListener("timeupdate", onTime);
  }, [start, end]);

  // Keep it 3 to 17 seconds: moving one handle too far drags the other along.
  const r1 = (n: number) => Math.round(n * 10) / 10;
  const setS = (v: number) => {
    const s = Math.min(Math.max(0, v), end - 3, dur);
    setStart(s);
    if (end - s > 17) setEnd(r1(s + 17));
  };
  const setE = (v: number) => {
    const e = Math.max(Math.min(dur, v), start + 3);
    setEnd(e);
    if (e - start > 17) setStart(r1(e - 17));
  };

  const save = async () => {
    setBusy(true);
    setErr("");
    const ext = mime.includes("mp4") ? "mp4" : "webm";
    const path = `${me}/${crypto.randomUUID()}.${ext}`;
    const supabase = createClient();
    const up = await supabase.storage.from("room-clips").upload(path, clip.blob, { contentType: mime.split(";")[0], upsert: false });
    if (up.error) { setBusy(false); return setErr(`We couldn't upload the clip. (${up.error.message})`); }
    const r = await submitClip(room.id, path, start, end, caption);
    setBusy(false);
    if ("error" in r) {
      await supabase.storage.from("room-clips").remove([path]);
      return setErr(r.error);
    }
    onNotice(me === room.hostId ? "Clip saved. Post it from ✂️ Clips on the Sesh Rooms page." : `Clip sent to ${room.hostUsername} to review.`);
    ref.current?.close();
  };

  return (
    <dialog ref={ref} className="sr-dialog sr-clip-dialog" aria-labelledby="clip-title">
      <div className="sr-dialog-body">
        <h2 id="clip-title">Trim your clip</h2>
        <video ref={videoRef} src={url} className="sr-clip-video" autoPlay loop playsInline controls={false}
          onLoadedMetadata={(e) => { e.currentTarget.currentTime = start; }} />
        <div className="sr-trim">
          <label>Start <span>{start.toFixed(1)}s</span>
            <input type="range" min={0} max={dur} step={0.1} value={start} onChange={(e) => setS(Number(e.target.value))} />
          </label>
          <label>End <span>{end.toFixed(1)}s</span>
            <input type="range" min={0} max={dur} step={0.1} value={end} onChange={(e) => setE(Number(e.target.value))} />
          </label>
          <p className="muted small">{len.toFixed(1)} seconds (3 to 17)</p>
        </div>
        <label className="room-field">
          <span className="room-field-label">Caption (optional)</span>
          <input value={caption} maxLength={120} onChange={(e) => setCaption(e.target.value)} />
        </label>
        <p className="muted small">
          {me === room.hostId ? "Clips go to your profile only when you post them." : `${room.hostUsername} reviews every clip before it's posted on their profile.`}
        </p>
        {err ? <p className="age-error" role="alert">{err}</p> : null}
        <div className="sr-dialog-actions">
          <button type="button" className="button-primary" disabled={busy || len < 3 || len > 17.05} onClick={save}>{busy ? "Saving…" : "Save clip"}</button>
          <button type="button" className="button-ghost" onClick={() => ref.current?.close()}>Toss it</button>
        </div>
      </div>
    </dialog>
  );
}
