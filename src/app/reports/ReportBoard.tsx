"use client";

import { useId, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { REPORT_REASONS, timeAgo } from "@/lib/posts";
import { TABS, type Tab } from "./tabs";
import { liftLockout, settleMessage, settlePost, settleSesh, type PostAction, type Result, type SeshAction } from "./actions";

type SeshReport = {
  report_ids: number[]; room_id: string | null; room_title: string | null; topic: string | null; host_username: string | null;
  room_live: boolean; room_private: boolean;
  person_id: string | null; username: string | null; display_name: string | null; avatar_path: string | null; is_host: boolean; is_team: boolean;
  reporters: number;
  items: { reason: string; details: string | null; kind: string; by: string | null; at: string }[];
  comments: { id: number; body: string; at: string }[];
  locked: boolean; locked_until: string | null; past_actions: number; host_bans: number; latest: string;
};
type PostReport = {
  post_id: number; comment_id: number | null; title: string; body: string | null; username: string;
  reasons: string[]; notes: string[]; reports: number; hidden: boolean;
};
type Message = { id: number; person_id: string | null; username: string | null; reason: string; subject: string; body: string; created_at: string; locked: boolean };
type Lockout = { person_id: string; username: string; ends_at: string | null; no_posts: boolean; started_at: string; set_by: string | null; note: string | null };
type Past = { id: number; moderator: string | null; username: string | null; area: string; action: string; about: string | null; note: string | null; created_at: string };
export type BoardData = { seshes: SeshReport[]; posts: PostReport[]; messages: Message[]; lockouts: Lockout[]; history: Past[] };


const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const reasonLabel = (r: string) => REPORT_REASONS.find((x) => x.value === r)?.label ?? r;
const until = (iso: string | null) =>
  iso ? `until ${new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/New_York" })} ET` : "until the team lets them back in";
const at = (name: string | null) => (name ? `@${name}` : "someone who left");
const DID: Record<string, string> = {
  dismiss: "No action needed for", warn: "Warned", remove: "Removed from the sesh:", end_room: "Ended the sesh after a report about", lockout: "Locked out",
  lift: "Let back in", keep: "Kept something by", delete: "Deleted something by", delete_warn: "Deleted something by, and warned,",
  delete_restrict: "Deleted something by, and restricted,", done: "Finished a message from",
};

type Settle = (work: () => Promise<Result>, done: string) => void;

export default function ReportBoard({ data, initialTab }: { data: BoardData; initialTab: Tab }) {
  const [tab, setTab] = useState<Tab>(initialTab);
  const [said, setSaid] = useState<{ text: string; bad: boolean } | null>(null);
  const [busy, start] = useTransition();
  const router = useRouter();
  const statusRef = useRef<HTMLParagraphElement>(null);

  const settle: Settle = (work, done) => {
    setSaid(null);
    start(async () => {
      let r: Result;
      try { r = await work(); } catch { r = { error: "That didn't go through. Check your connection and try again." }; }
      const text = "error" in r ? r.error : r.warning ?? done;
      setSaid({ text, bad: "error" in r || Boolean(r.warning) });
      // The card (and the button just pressed) is about to go away, so move focus to what happened.
      statusRef.current?.focus();
      router.refresh();
    });
  };
  const open = (t: Tab) => {
    setTab(t);
    setSaid(null);
    window.history.replaceState(null, "", `/reports?tab=${t}`);
  };
  const empty = data[tab].length === 0;

  return (
    <>
      <nav className="chips report-tabs" aria-label="Kinds of reports">
        {TABS.map((t) => (
          <button key={t.id} type="button" className={`chip${tab === t.id ? " selected" : ""}`} aria-current={tab === t.id ? "true" : undefined} onClick={() => open(t.id)}>
            {t.label}{t.id !== "history" && data[t.id].length ? ` (${data[t.id].length})` : ""}
          </button>
        ))}
        <button type="button" className="link-button report-refresh" disabled={busy} onClick={() => { setSaid(null); start(() => router.refresh()); }}>Check for new</button>
      </nav>
      <p ref={statusRef} tabIndex={-1} role="status" className={said ? `report-said${said.bad ? " bad" : ""}` : "sr-only"}>{said?.text}</p>
      {empty ? (
        <p className="card">{{
          seshes: "No reports from live seshes. Good vibes all around.", posts: "No reported posts or comments.", messages: "No messages waiting.",
          lockouts: "Nobody is locked out right now.", history: "Nothing handled yet. What the team does shows up here.",
        }[tab]}</p>
      ) : (
        <ul className="report-cards">
          {tab === "seshes" ? data.seshes.map((r) => <SeshCard key={r.report_ids.join()} r={r} busy={busy} settle={settle} />) : null}
          {tab === "posts" ? data.posts.map((r) => <PostCard key={`${r.post_id}-${r.comment_id}`} r={r} busy={busy} settle={settle} />) : null}
          {tab === "messages" ? data.messages.map((m) => (
            <li key={m.id} className="card report-card">
              <h2>{m.subject}</h2>
              <p className="muted small">{m.reason}. From {at(m.username)}, {timeAgo(m.created_at)}.{m.locked ? " They're locked out right now." : ""}</p>
              <p className="report-words">{m.body}</p>
              <div className="report-actions">
                <button type="button" className="button-ghost small-button" disabled={busy} onClick={() => settle(() => settleMessage(m.id), "Marked as done.")}>Mark as done</button>
                {m.locked && m.person_id ? <LetBackIn id={m.person_id} name={m.username} busy={busy} settle={settle} /> : null}
              </div>
            </li>
          )) : null}
          {tab === "lockouts" ? data.lockouts.map((l) => (
            <li key={l.person_id} className="card report-card">
              <h2>{at(l.username)}</h2>
              <p>No Sesh Rooms{l.no_posts ? " or Posts" : ""} {until(l.ends_at)}.</p>
              <p className="muted small">{l.set_by ? `Set by @${l.set_by}` : "Set automatically by host bans"}, {timeAgo(l.started_at)}.{l.note ? ` Note: ${l.note}` : ""}</p>
              <div className="report-actions"><LetBackIn id={l.person_id} name={l.username} busy={busy} settle={settle} /></div>
            </li>
          )) : null}
          {tab === "history" ? data.history.map((h) => (
            <li key={h.id} className="card report-card report-past">
              <p><strong>{DID[h.action] ?? h.action} {at(h.username)}</strong>{h.about ? ` · ${h.about}` : ""}</p>
              <p className="muted small">By {at(h.moderator)}, {timeAgo(h.created_at)}.{h.note ? ` Note: ${h.note}` : ""}</p>
            </li>
          )) : null}
        </ul>
      )}
    </>
  );
}

function LetBackIn({ id, name, busy, settle }: { id: string; name: string | null; busy: boolean; settle: Settle }) {
  return (
    <button type="button" className="button-ghost small-button" disabled={busy} onClick={() => settle(() => liftLockout(id), `${at(name)} can join again. We let them know.`)}>
      Let {at(name)} back in
    </button>
  );
}

function SeshCard({ r, busy, settle }: { r: SeshReport; busy: boolean; settle: Settle }) {
  const who = at(r.username);
  const act = (how: SeshAction, done: string) => (note: string, days: number | null) => settle(() => settleSesh(r.report_ids, how, days, note), done);
  const choices: Choice[] = [];
  if (r.person_id) choices.push({ label: "Warn", ask: `${who} gets a pop-up from the team asking them to be cool. It doesn't say who reported them.`, go: act("warn", `${who} got a warning.`) });
  if (r.room_live && r.person_id && !r.is_host) choices.push({ label: "Remove from this sesh", ask: `${who} leaves the sesh now and can't come back into it.`, go: act("remove", `${who} is out of that sesh.`) });
  if (r.room_live) choices.push({ label: "End this sesh", danger: true, ask: "The sesh closes right away for everyone in it.", go: act("end_room", "That sesh is over.") });
  if (r.person_id) choices.push({ label: "Lock out", danger: true, days: true, ask: `${who} can't join or host any Sesh Rooms, and any sesh they're hosting ends now. They get a pop-up saying so.`, go: act("lockout", `${who} is locked out.`) });

  return (
    <li className="card report-card">
      <div className="report-who">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {r.avatar_path ? <img src={r.avatar_path} alt="" width={52} height={52} /> : null}
        <div>
          <h2>{r.username ? <Link href={`/u/${r.username}`}>{who}</Link> : who}{r.is_team ? <span className="muted small"> · Let&apos;s Sesh team</span> : null}</h2>
          <p className="small">
            {r.room_live ? <strong className="report-live">Live now</strong> : null}
            {r.room_title ? <>{r.is_host ? "Hosting" : "In"} &ldquo;{r.room_title}&rdquo;{r.is_host ? "" : `, hosted by ${at(r.host_username)}`}{r.topic ? ` · ${r.topic}` : ""}{r.room_private ? " · Private" : ""}</> : "The sesh is gone"}
          </p>
        </div>
      </div>
      <ul className="report-items">
        {r.items.map((i, n) => (
          <li key={n}>
            <strong>{i.reason}</strong>
            {i.kind === "nudity_check" ? null : i.details ? <span className="report-words">&ldquo;{i.details}&rdquo;</span> : null}
            <span className="muted small">{i.kind === "nudity_check" ? "Automatic" : `Reported by ${at(i.by)}`}, {timeAgo(i.at)}</span>
          </li>
        ))}
      </ul>
      {r.comments.length ? (
        <details className="report-chat">
          <summary>What {who} said in the chat ({r.comments.length === 10 ? "last 10" : r.comments.length})</summary>
          <ul>{r.comments.map((c) => <li key={c.id}>{c.body}</li>)}</ul>
        </details>
      ) : null}
      <p className="muted small">
        {r.locked ? `Locked out ${until(r.locked_until)}. ` : ""}
        {r.past_actions || r.host_bans
          ? `Before this: ${[r.past_actions ? plural(r.past_actions, "team action") : "", r.host_bans ? `banned by ${plural(r.host_bans, "host")} in the last 30 days` : ""].filter(Boolean).join(", ")}.`
          : "No trouble before this."}
      </p>
      <Actions
        busy={busy}
        first={{ label: "No action needed", go: () => act("dismiss", "Cleared. Nobody was told.")("", null) }}
        choices={choices}
        extra={r.room_live && !r.room_private && r.room_id ? <Link href={`/rooms/${r.room_id}`} className="button-ghost small-button">Go look</Link> : null}
      />
    </li>
  );
}

function PostCard({ r, busy, settle }: { r: PostReport; busy: boolean; settle: Settle }) {
  const thing = r.comment_id ? "comment" : "post";
  const who = at(r.username);
  const act = (how: PostAction, done: string) => (note: string) => settle(() => settlePost(r.post_id, r.comment_id, how, note), done);
  return (
    <li className="card report-card">
      <h2><Link href={`/posts/${r.post_id}`}>{r.title}</Link></h2>
      <p className="muted small">
        {r.comment_id ? "Comment" : "Post"} by {who}. {plural(r.reports, "report")}: {r.reasons.map(reasonLabel).join(", ")}.{r.hidden ? " Hidden for now." : ""}
      </p>
      {r.notes.map((n, i) => <p key={i} className="small">They said: {n}</p>)}
      {r.body ? <p className="report-words">{r.body}</p> : null}
      <Actions
        busy={busy}
        first={{ label: "Keep it", go: () => act("keep", `The ${thing} stays up.`)("") }}
        choices={[
          { label: "Delete", danger: true, ask: `The ${thing} is deleted for good.`, go: act("delete", `The ${thing} is gone.`) },
          { label: "Delete and warn", danger: true, ask: `The ${thing} is deleted for good, and ${who} gets a pop-up asking them to be cool.`, go: act("delete_warn", `The ${thing} is gone and ${who} got a warning.`) },
          { label: "Delete and restrict", danger: true, ask: `The ${thing} is deleted for good, and ${who} can't use Posts or Sesh Rooms until the team lets them back in.`, go: act("delete_restrict", `The ${thing} is gone and ${who} is restricted.`) },
        ]}
      />
    </li>
  );
}

type Choice = { label: string; ask: string; danger?: boolean; days?: boolean; go: (note: string, days: number | null) => void };
const DAYS: { value: string; label: string }[] = [
  { value: "1", label: "24 hours" }, { value: "3", label: "3 days" }, { value: "7", label: "7 days" }, { value: "30", label: "30 days" },
  { value: "", label: "Until we let them back in (also blocks Posts)" },
];

/** Everything except the harmless first button says what will happen and asks again. */
function Actions({ first, choices, extra, busy }: { first: { label: string; go: () => void }; choices: Choice[]; extra?: React.ReactNode; busy: boolean }) {
  const [picked, setPicked] = useState<number | null>(null);
  const [note, setNote] = useState("");
  const [days, setDays] = useState("3");
  const id = useId();
  const choice = picked === null ? null : choices[picked];
  return (
    <>
      <div className="report-actions">
        <button type="button" className="button-ghost small-button" disabled={busy} onClick={first.go}>{first.label}</button>
        {choices.map((c, i) => (
          <button key={c.label} type="button" className={`button-ghost small-button${c.danger ? " danger" : ""}`} aria-expanded={picked === i} aria-controls={id} disabled={busy} onClick={() => setPicked(picked === i ? null : i)}>
            {c.label}
          </button>
        ))}
        {extra}
      </div>
      <div id={id} hidden={!choice}>
        {choice ? (
          <form className="report-confirm" onSubmit={(e) => { e.preventDefault(); choice.go(note.trim(), choice.days && days ? Number(days) : null); }}>
            <p>{choice.ask}</p>
            {choice.days ? (
              <label>For how long?
                <select value={days} onChange={(e) => setDays(e.target.value)}>{DAYS.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}</select>
              </label>
            ) : null}
            <label>Note for the team (optional, only moderators see it)
              <input value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} />
            </label>
            <div className="report-actions">
              <button type="submit" className="button-primary small-button" disabled={busy}>{busy ? "One sec…" : `Yes, ${choice.label.toLowerCase()}`}</button>
              <button type="button" className="button-ghost small-button" onClick={() => setPicked(null)}>Never mind</button>
            </div>
          </form>
        ) : null}
      </div>
    </>
  );
}
