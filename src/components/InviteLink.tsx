"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { inviteMessage } from "@/lib/invite-line";
import "./invite-link.css";

type Mine = {
  code: string | null; real_name: string; joined: number; points: number;
  /** Missing until the invite bonus SQL has run: then there's no tracker. */
  bonus_points?: number; bonus_friends?: number; bonus_earned?: boolean;
};

/** "Invite 3 friends": one spot fills in for each friend who joins, and the last one pays a bonus, once. */
function InviteTracker({ mine }: { mine: Mine }) {
  const { bonus_points: bonus, bonus_friends: goal, bonus_earned: earned } = mine;
  if (!bonus || !goal) return null;
  const done = earned ? goal : Math.min(mine.joined, goal);
  return (
    <div className="invite-tracker">
      <p className="invite-tracker-title">Invite {goal} {goal === 1 ? "friend" : "friends"}</p>
      <div className="invite-spots" aria-hidden="true">
        {Array.from({ length: goal }, (_, n) => <span key={n} className={n < done ? "invite-spot filled" : "invite-spot"}>{n < done ? "✓" : n + 1}</span>)}
      </div>
      <p className="small">
        {earned
          ? `All ${goal} joined! You earned ${bonus} bonus Joint Points.`
          : `${done} of ${goal} joined. Get ${bonus} bonus Joint Points when all ${goal} make an account.`}
      </p>
    </div>
  );
}

/**
 * Your personal invite for a friend who isn't on the site yet (JT, 2026-12-30): your real name and a link, with nothing
 * about cannabis in it. Pays Joint Points when someone makes an account with it.
 * `open` skips the "Invite a friend" button. Safe inside another form: nothing here submits it.
 */
export default function InviteLink({ open: startOpen = false }: { open?: boolean }) {
  const [open, setOpen] = useState(startOpen);
  const [mine, setMine] = useState<Mine | null>(null);
  const [name, setName] = useState("");
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open || mine) return;
    let live = true;
    void createClient().rpc("my_invite").then(({ data, error: e }) => {
      if (!live) return;
      const row = ((data ?? []) as Mine[])[0];
      if (e || !row) return setError("Your invite link isn't ready right now. Please try again later.");
      setMine(row);
      setName(row.real_name ?? "");
    });
    return () => { live = false; };
  }, [open, mine]);

  if (!open) {
    return <button type="button" className="invite-open" onClick={() => setOpen(true)}>💌 Invite a friend who isn&apos;t on here yet</button>;
  }
  if (!mine) return <p className={error ? "form-error small" : "muted small"} role={error ? "alert" : "status"}>{error || "Getting your invite…"}</p>;

  async function save() {
    if (busy || !mine) return;
    setBusy(true);
    setError("");
    const { data, error: e } = await createClient().rpc("save_my_invite", { name });
    setBusy(false);
    if (e) return setError(e.message);
    setMine({ ...mine, code: String(data), real_name: name.trim().replace(/\s+/g, " ") });
    setEditing(false);
  }

  if (!mine.code || editing) {
    return (
      <div className="invite-mine">
        <InviteTracker mine={mine} />
        <label className="invite-name">
          <span>Your real name, so your friend knows it&apos;s you</span>
          <input
            value={name}
            maxLength={40}
            autoComplete="name"
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void save(); } }}
          />
        </label>
        {error ? <p className="form-error small" role="alert">{error}</p> : null}
        <div className="invite-buttons">
          <button type="button" className="button-primary small" onClick={save} disabled={busy || name.trim().length < 2}>
            {busy ? "Saving…" : mine.code ? "Save name" : "Make my link"}
          </button>
          {editing ? <button type="button" className="button-ghost small" onClick={() => { setEditing(false); setError(""); setName(mine.real_name); }}>Cancel</button> : null}
        </div>
      </div>
    );
  }

  const url = `${window.location.origin}/join/${mine.code}`;
  const text = inviteMessage(mine.real_name);
  const canShare = typeof navigator.share === "function";

  async function copy() {
    setError("");
    try {
      await navigator.clipboard.writeText(`${text} ${url}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setError("Your browser didn't let us copy. Select the message above and copy it yourself.");
    }
  }

  return (
    <div className="invite-mine">
      <InviteTracker mine={mine} />
      <p className="invite-message"><span>{text}</span> <span className="invite-url">{url}</span></p>
      <div className="invite-buttons">
        {canShare ? <button type="button" className="button-primary small" onClick={() => void navigator.share({ text, url }).catch(() => {})}>Send invite</button> : null}
        <button type="button" className={`${canShare ? "button-ghost" : "button-primary"} small`} onClick={copy}>{copied ? "Copied!" : "Copy invite"}</button>
        <button type="button" className="link-button" onClick={() => setEditing(true)}>Change name</button>
      </div>
      <span className="sr-only" role="status">{copied ? "Invite copied" : ""}</span>
      {error ? <p className="form-error small" role="alert">{error}</p> : null}
      <p className="muted small">
        You get {mine.points} Joint Points each time a new friend makes an account with it.
        {mine.joined > 0 ? ` ${mine.joined} ${mine.joined === 1 ? "friend has" : "friends have"} joined so far.` : ""}
      </p>
    </div>
  );
}
