"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { needAccount } from "@/components/popups";
import { createClient } from "@/lib/supabase/client";

export type TopicAsk = { name_key: string; name: string; asks: number; needed: number };

/** "Request a topic" at the bottom of the Live Sesh Topics list (JT 2026-12-27). */
export function RequestTopic({ signedIn = true }: { signedIn?: boolean }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setMsg(null);
    const { data, error } = await createClient().rpc("request_room_topic", { topic: name });
    setBusy(false);
    if (error) { setMsg({ text: error.message, bad: true }); return; }
    const r = String(data);
    if (r === "exists") setMsg({ text: "That's already a topic. Find it in the list above.", bad: true });
    else if (r === "already") setMsg({ text: "You already asked for that one. Thanks!" });
    else if (r === "declined") setMsg({ text: "That topic was looked at and won't be added for now.", bad: true });
    else {
      const [, asks, needed] = r.split(":").map(Number);
      setMsg({ text: asks >= needed ? "Thanks! It has enough asks, so a moderator will look at it." : `Thanks! ${asks} of ${needed} asks so far, then a moderator takes a look.` });
      setName("");
    }
  }

  if (!open) {
    return (
      <button type="button" className="rooms-topic-request" onClick={() => (signedIn ? setOpen(true) : needAccount())}>+ Request a topic</button>
    );
  }
  return (
    <form className="rooms-topic-form" onSubmit={send}>
      <label htmlFor="topic-request">Topic you&apos;d like to chat about</label>
      <input id="topic-request" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} required autoFocus />
      <div className="rooms-topic-form-row">
        <button type="submit" className="button-primary" disabled={busy || name.trim().length < 2}>{busy ? "Sending…" : "Send"}</button>
        <button type="button" className="rooms-topic-cancel" onClick={() => { setOpen(false); setMsg(null); }}>Cancel</button>
      </div>
      {msg ? <p className={`rooms-topic-msg${msg.bad ? " bad" : ""}`} role="status">{msg.text}</p> : null}
    </form>
  );
}

/** Moderators and admins: requested topics with Add / No buttons. */
export function TopicAsks({ asks, isAdmin }: { asks: TopicAsk[]; isAdmin: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function decide(key: string, approve: boolean) {
    setBusy(key);
    setErr(null);
    const { data, error } = await createClient().rpc("decide_room_topic", { key, approve });
    setBusy(null);
    if (error) setErr(error.message);
    else if (data === "needs_more") setErr("It needs more asks before a moderator can add it.");
    else router.refresh();
  }

  if (asks.length === 0) return null;
  return (
    <section className="rooms-topic-asks" aria-labelledby="topic-asks-h">
      <h3 id="topic-asks-h">Topic requests (mods only)</h3>
      <ul>
        {asks.map((a) => {
          const ready = a.asks >= a.needed || isAdmin;
          return (
            <li key={a.name_key}>
              <span className="rooms-topic-ask-name">{a.name}</span>
              <span className="rooms-topic-ask-count">{a.asks} of {a.needed} asks</span>
              <span className="rooms-topic-ask-btns">
                <button type="button" onClick={() => decide(a.name_key, true)} disabled={!ready || busy === a.name_key}
                  title={ready ? undefined : "Waiting for more asks"}>Add</button>
                <button type="button" onClick={() => decide(a.name_key, false)} disabled={busy === a.name_key}>No</button>
              </span>
            </li>
          );
        })}
      </ul>
      {err ? <p className="rooms-topic-msg bad" role="alert">{err}</p> : null}
    </section>
  );
}
