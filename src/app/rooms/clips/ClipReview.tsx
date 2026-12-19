"use client";

import { useState } from "react";
import Link from "next/link";
import ClipPlayer from "@/components/ClipPlayer";
import { deleteClip, reviewClip } from "../actions";

export type ReviewClip = {
  id: string; host_id: string; clipper_id: string; storage_path: string; room_title: string; caption: string | null;
  trim_start: number; trim_end: number; status: "pending" | "posted" | "tossed"; created_at: string; clipper: string; url: string | null;
};

/** Hosts post or toss every clip from their rooms (nothing posts by itself). Anyone can delete clips they made. */
export default function ClipReview({ me, clips: initial }: { me: string; clips: ReviewClip[] }) {
  const [clips, setClips] = useState(initial);
  const [err, setErr] = useState("");
  const pending = clips.filter((c) => c.host_id === me && c.status === "pending");
  const posted = clips.filter((c) => c.host_id === me && c.status === "posted");
  const mine = clips.filter((c) => c.clipper_id === me && c.host_id !== me);

  const review = async (c: ReviewClip, how: "post" | "toss") => {
    const r = await reviewClip(c.id, how);
    if ("error" in r) return setErr(r.error);
    setClips((l) => (how === "toss" ? l.filter((x) => x.id !== c.id) : l.map((x) => (x.id === c.id ? { ...x, status: "posted" } : x))));
  };
  const remove = async (c: ReviewClip) => {
    const r = await deleteClip(c.id);
    if ("error" in r) return setErr(r.error);
    setClips((l) => l.filter((x) => x.id !== c.id));
  };

  const card = (c: ReviewClip, buttons: React.ReactNode) => (
    <li key={c.id} className="clip-card card">
      {c.url ? <ClipPlayer src={c.url} start={c.trim_start} end={c.trim_end} label={`Clip from ${c.room_title}`} /> : <p className="muted">Video missing</p>}
      <p className="small"><strong>{c.room_title}</strong>{c.caption ? ` · ${c.caption}` : ""}</p>
      <p className="muted small">Clipped by {c.clipper_id === me ? "you" : `@${c.clipper}`} · {(c.trim_end - c.trim_start).toFixed(1)}s</p>
      <div className="sr-dialog-actions">{buttons}</div>
    </li>
  );

  return (
    <div className="clips-page" style={{ display: "grid", gap: 24 }}>
      <div>
        <h1>Sesh Room Clips</h1>
        <p className="muted">Clips from your rooms wait here until you post them to your profile or toss them. <Link href="/rooms">Back to Sesh Rooms</Link></p>
      </div>
      {err ? <p className="age-error" role="alert">{err}</p> : null}
      <section>
        <h2>Waiting for your OK ({pending.length})</h2>
        {pending.length === 0 ? <p className="muted small">Nothing waiting.</p> : (
          <ul className="clips-list">
            {pending.map((c) => card(c, <>
              <button type="button" className="button-primary small" onClick={() => review(c, "post")}>Post to my profile</button>
              <button type="button" className="button-ghost small" onClick={() => review(c, "toss")}>Toss</button>
            </>))}
          </ul>
        )}
      </section>
      <section>
        <h2>On your profile ({posted.length})</h2>
        {posted.length === 0 ? <p className="muted small">No posted clips yet.</p> : (
          <ul className="clips-list">
            {posted.map((c) => card(c, <button type="button" className="button-ghost small danger" onClick={() => remove(c)}>Delete</button>))}
          </ul>
        )}
      </section>
      {mine.length ? (
        <section>
          <h2>Clips you made in other rooms</h2>
          <ul className="clips-list">
            {mine.map((c) => card(c, <>
              <span className="muted small">{c.status === "posted" ? "Posted by the host" : "Waiting for the host"}</span>
              <button type="button" className="button-ghost small danger" onClick={() => remove(c)}>Delete</button>
            </>))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
