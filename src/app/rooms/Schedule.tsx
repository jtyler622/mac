"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { needAccount } from "@/components/popups";
import { createClient } from "@/lib/supabase/client";

export type Upcoming = {
  id: string; title: string; topic_id: number; topic: string; host_username: string; host_avatar: string | null;
  starts_at: string; is_mine: boolean; is_friend: boolean; interested: number; im_in: boolean; is_private?: boolean;
};

const pad = (n: number) => String(n).padStart(2, "0");

/** "2d 4h 10m", "3h 05m 12s", or "Live now?" once it's time. */
function countdown(ms: number) {
  if (ms <= 0) return null;
  const s = Math.floor(ms / 1000);
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  if (d > 0) return `${d}d ${h}h ${pad(m)}m`;
  if (h > 0) return `${h}h ${pad(m)}m ${pad(sec)}s`;
  return `${m}m ${pad(sec)}s`;
}

function useNow() {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const t = setInterval(tick, 1000);
    return () => { clearTimeout(first); clearInterval(t); };
  }, []);
  return now;
}

/** Live Sesh schedule (JT 2026-12-29): countdowns to upcoming live seshes, by topic. */
export default function Schedule({ items, topics, topicFilter, signedIn = true }: {
  items: Upcoming[]; topics: { id: number; name: string }[]; topicFilter: number | null; signedIn?: boolean;
}) {
  const router = useRouter();
  const now = useNow();
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const [open, setOpen] = useState(false);

  async function act(id: string, fn: "toggle_sesh_interest" | "cancel_scheduled_sesh") {
    if (!signedIn) return needAccount();
    setBusy(id);
    setErr("");
    const { error } = await createClient().rpc(fn, { sched: id });
    setBusy(null);
    if (error) setErr(error.message);
    else router.refresh();
  }

  return (
    <section className="rooms-schedule" aria-labelledby="rooms-schedule-h">
      <div className="rooms-schedule-head">
        <h2 id="rooms-schedule-h">Live Sesh schedule</h2>
        {!open ? <button type="button" className="rooms-schedule-add" onClick={() => (signedIn ? setOpen(true) : needAccount())}>+ Schedule a sesh</button> : null}
      </div>
      {open ? <ScheduleForm topics={topics} topicFilter={topicFilter} onDone={() => { setOpen(false); router.refresh(); }} onCancel={() => setOpen(false)} /> : null}
      {items.length === 0 ? (
        <p className="muted rooms-schedule-empty">Nothing on the schedule{topicFilter ? " for this topic" : ""} yet. Schedule one and your friends will see the countdown.</p>
      ) : (
        <ul className="rooms-schedule-list">
          {items.map((s) => {
            const left = now === null ? undefined : countdown(new Date(s.starts_at).getTime() - now);
            const when = new Date(s.starts_at);
            const startHref = `/rooms/start?topic=${s.topic_id}&title=${encodeURIComponent(s.title)}${s.is_private !== false ? "&private=1" : ""}`;
            return (
              <li key={s.id} className={`rooms-sched-card${s.is_friend ? " friend" : ""}`}>
                <p className="rooms-sched-count" aria-label={left ? `Starts in ${left}` : "Starting now"}>
                  {left === undefined ? "\u00a0" : left ? <>Starts in <strong>{left}</strong></> : <strong>Starting now</strong>}
                </p>
                <p className="rooms-sched-title">{s.title}</p>
                <p className="rooms-sched-meta">
                  &ldquo;{s.topic}&rdquo; · {s.is_mine ? "you" : s.host_username}{s.is_friend ? " (friend)" : ""} · {s.is_private !== false ? "🔒 Private" : "🌐 Open"}
                </p>
                <p className="rooms-sched-when" suppressHydrationWarning>
                  {when.toLocaleString([], { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
                </p>
                <div className="rooms-sched-actions">
                  {s.is_mine ? (
                    <>
                      <span className="rooms-sched-in">{s.interested} in</span>
                      <Link href={startHref} className="rooms-sched-btn primary">Start it</Link>
                      <button type="button" className="rooms-sched-btn" disabled={busy === s.id} onClick={() => act(s.id, "cancel_scheduled_sesh")}>Cancel</button>
                    </>
                  ) : (
                    <>
                      <button type="button" className={`rooms-sched-btn${s.im_in ? " on" : ""}`} aria-pressed={s.im_in} disabled={busy === s.id}
                        onClick={() => act(s.id, "toggle_sesh_interest")}>
                        {s.im_in ? "✓ I'm in" : "I'm in"}{s.interested ? ` · ${s.interested}` : ""}
                      </button>
                      {s.is_private !== false && !s.is_friend ? <span className="rooms-sched-ask">Ask {s.host_username} for an invite</span> : null}
                    </>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {err ? <p className="rooms-topic-msg bad" role="alert">{err}</p> : null}
    </section>
  );
}

function ScheduleForm({ topics, topicFilter, onDone, onCancel }: {
  topics: { id: number; name: string }[]; topicFilter: number | null; onDone: () => void; onCancel: () => void;
}) {
  const [title, setTitle] = useState("");
  const [topic, setTopic] = useState(topicFilter ? String(topicFilter) : "");
  const [when, setWhen] = useState("");
  const [priv, setPriv] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setErr("");
    const { error } = await createClient().rpc("schedule_sesh", { title, topic: Number(topic), starts: new Date(when).toISOString(), make_private: priv });
    setBusy(false);
    if (error) setErr(error.message);
    else onDone();
  }

  return (
    <form className="rooms-sched-form card" onSubmit={save}>
      <label htmlFor="sched-title">Name</label>
      <input id="sched-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} required placeholder="Friday night wind down" />
      <label htmlFor="sched-topic">Topic</label>
      <select id="sched-topic" value={topic} onChange={(e) => setTopic(e.target.value)} required>
        <option value="" disabled>Pick a topic</option>
        {topics.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
      </select>
      <label htmlFor="sched-when">Starts</label>
      <input id="sched-when" type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} required />
      <fieldset className="rooms-sched-privacy">
        <legend>Who can come</legend>
        <label><input type="radio" name="sched-privacy" checked={!priv} onChange={() => setPriv(false)} /> 🌐 Open: anyone can watch and chat</label>
        <label><input type="radio" name="sched-privacy" checked={priv} onChange={() => setPriv(true)} /> 🔒 Private: only people you invite</label>
      </fieldset>
      <div className="rooms-topic-form-row">
        <button type="submit" className="button-primary" disabled={busy || !title.trim() || !topic || !when}>{busy ? "Saving…" : "Put it on the schedule"}</button>
        <button type="button" className="rooms-topic-cancel" onClick={onCancel}>Cancel</button>
      </div>
      {err ? <p className="rooms-topic-msg bad" role="alert">{err}</p> : null}
    </form>
  );
}
