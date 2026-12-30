"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import InviteLink from "@/components/InviteLink";
import { startRoom } from "../actions";

export type CirclePerson = { user_id: string; username: string; display_name: string; avatar_path: string | null; relation: string };

/**
 * JT's start pop-up: title, topic, Private/Public, then "Start Live Chatting!" once everything is filled in.
 * Rooms are private at launch, so the host also picks who to invite from their circle.
 */
export default function StartRoomForm({ username, topics, circle, lockedOut, initialTopic = null, initialTitle = "", initialPrivate = false }: {
  username: string;
  topics: { id: number; name: string }[];
  initialTopic?: number | null;
  initialTitle?: string;
  initialPrivate?: boolean;
  circle: CirclePerson[];
  lockedOut: boolean;
}) {
  const router = useRouter();
  const [title, setTitle] = useState(initialTitle);
  const [topic, setTopic] = useState(initialTopic ? String(initialTopic) : "");
  const [privacy, setPrivacy] = useState<"private" | "open">(initialPrivate ? "private" : "open");
  const [invited, setInvited] = useState<Set<string>>(new Set());
  const [filter, setFilter] = useState("");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  const ready = title.trim().length >= 3 && topic !== "";
  const shown = useMemo(() => {
    const f = filter.trim().toLowerCase();
    return f ? circle.filter((p) => `${p.username} ${p.display_name}`.toLowerCase().includes(f)) : circle;
  }, [circle, filter]);

  const toggle = (id: string) => setInvited((s) => {
    const n = new Set(s);
    if (n.has(id)) n.delete(id); else n.add(id);
    return n;
  });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ready || pending) return;
    setError("");
    start(async () => {
      const res = await startRoom(title, Number(topic), [...invited], privacy === "private");
      if ("error" in res) setError(res.error);
      else router.push(`/rooms/${res.id}`);
    });
  };

  return (
    <div className="room-start">
      {/* The room behind the pop-up, waiting to be filled in. */}
      <div className="room-start-backdrop" aria-hidden="true">
        <p className="room-heading">{username}&apos;s Sesh Room</p>
        <div className="room-start-ghost-stage" />
      </div>

      <div className="room-start-dialog card" role="dialog" aria-modal="true" aria-labelledby="start-title">
        {lockedOut ? (
          <>
            <h1 id="start-title">You can&apos;t start Sesh Rooms right now</h1>
            <p className="muted">This is because of recent bans. If you think it&apos;s a mistake, <Link href="/contact?reason=room_ban">send us a message</Link>.</p>
          </>
        ) : (
          <form onSubmit={submit} className="room-start-form">
            <h1 id="start-title">Start a Sesh</h1>
            <div className="room-start-scroll">
              <label className="room-field">
                <span className="room-field-label">Title</span>
                <span className="room-field-help">Say what you&apos;re up to.</span>
                <input value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} placeholder="Late night philosophy" required />
              </label>

              <label className="room-field">
                <span className="room-field-label">Topic</span>
                <span className="room-field-help">What are you chatting about?</span>
                <select value={topic} onChange={(e) => setTopic(e.target.value)} required>
                  <option value="" disabled>Pick a topic</option>
                  {topics.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
              </label>

              <fieldset className="room-field">
                <legend className="room-field-label">Open or Private</legend>
                <div className="room-privacy-pick">
                  <label className={`chip${privacy === "open" ? " selected" : ""}`}>
                    <input type="radio" name="privacy" value="open" checked={privacy === "open"} onChange={() => setPrivacy("open")} />
                    🌐 Open
                  </label>
                  <label className={`chip${privacy === "private" ? " selected" : ""}`}>
                    <input type="radio" name="privacy" value="private" checked={privacy === "private"} onChange={() => setPrivacy("private")} />
                    🔒 Private
                  </label>
                </div>
                <span className="room-field-help">
                  {privacy === "open" ? "Anyone can watch and chat. Only people you invite go on camera." : "Only people you invite can come in."}
                </span>
              </fieldset>

              <fieldset className="room-field">
                <legend className="room-field-label">Invite friends <span className="room-field-count">{invited.size} picked</span></legend>
                {circle.length === 0 ? (
                  <p className="muted small">No friends to invite yet. Add some with the cloud button in the corner.</p>
                ) : (
                  <>
                    <span className="room-field-help">You can invite more once you&apos;re live.</span>
                    {circle.length > 8 ? (
                      <input className="room-invite-filter" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Find a friend" aria-label="Find a friend" />
                    ) : null}
                    <ul className="room-invite-list">
                      {shown.map((p) => (
                        <li key={p.user_id}>
                          <label className={`room-invite${invited.has(p.user_id) ? " picked" : ""}`}>
                            <input type="checkbox" checked={invited.has(p.user_id)} onChange={() => toggle(p.user_id)} />
                            {p.avatar_path ? <img src={p.avatar_path} alt="" width={32} height={32} /> : <span className="room-invite-dot" aria-hidden="true" />}
                            <span>
                              <strong>{p.display_name}</strong> <span className="muted small">@{p.username}</span>
                              {p.relation !== "friend" ? <span className="room-invite-fof">friend of a friend</span> : null}
                            </span>
                          </label>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
                <InviteLink />
              </fieldset>

              <p className="room-clip-note small">✂️ Anyone in the room can clip the last 15 seconds. You choose what gets posted.</p>
            </div>

            <div className="room-start-actions">
              {error ? <p className="age-error" role="alert">{error}</p> : null}
              <button type="submit" className="button-primary room-go" disabled={!ready || pending}>
                {pending ? "Starting…" : "Start Live Chatting!"}
              </button>
              {!ready ? <p className="muted small room-go-hint">Add a title and a topic.</p> : null}
              <Link href="/rooms" className="muted small">Cancel</Link>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
