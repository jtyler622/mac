"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import Hearts from "@/components/Hearts";
import InviteLink from "./InviteLink";
import AddFriendButton from "./AddFriendButton";
import { announcePopup, onOtherPopup } from "./popups";
import { acceptFriend, removeFriendship, requestMessage, sendFriendRequest } from "./FriendButtons";

type Person = {
  user_id: string;
  username: string;
  display_name: string;
  avatar_path: string | null;
  relation: "friend" | "incoming" | "outgoing";
  online: boolean;
  last_seen_at: string | null;
};
type Suggestion = {
  user_id: string;
  username: string;
  display_name: string;
  avatar_path: string | null;
  mutual_friend: string | null;
  mutual_count: number;
  shared_terpenes: string[];
};
type RecentLog = { id: number; logged_on: string; hearts: number | null; notes: string | null; strains: { name: string } | null };

const CHECK_IN_MS = 2 * 60 * 1000;

function Avatar({ person, size = 44 }: { person: Pick<Person, "avatar_path" | "display_name" | "online">; size?: number }) {
  return (
    <span className={`friend-avatar ${person.online ? "online" : "offline"}`} style={{ width: size, height: size }}>
      {person.avatar_path ? (
        // eslint-disable-next-line @next/next/no-img-element -- small local SVGs
        <img src={person.avatar_path} alt="" width={size} height={size} />
      ) : (
        <span aria-hidden="true">{person.display_name.slice(0, 1).toUpperCase()}</span>
      )}
    </span>
  );
}

/** Two cloud friends, the smaller one peeking from behind. */
function CloudFriendsIcon() {
  const cloud = "M30 84a16 16 0 0 1 2-32 22 22 0 0 1 40-10 18 18 0 0 1 26 16 14 14 0 0 1-4 26z";
  return (
    <svg viewBox="8 18 104 92" width="46" height="46" aria-hidden="true">
      <g transform="translate(-6 -12) scale(0.78)">
        <path d={cloud} fill="#f3d9c2" />
        <circle cx="45" cy="61" r="3.5" fill="#2f2b18" />
        <circle cx="75" cy="61" r="3.5" fill="#2f2b18" />
        <path d="M50 71q10 8 20 0" stroke="#2f2b18" strokeWidth="3" fill="none" strokeLinecap="round" />
      </g>
      <g transform="translate(26 22) scale(0.8)">
        <path d={cloud} fill="#fff8ef" />
        <circle cx="45" cy="61" r="3.8" fill="#2f2b18" />
        <circle cx="75" cy="61" r="3.8" fill="#2f2b18" />
        <path d="M49 71q11 10 22 0" stroke="#2f2b18" strokeWidth="3.4" fill="none" strokeLinecap="round" />
      </g>
    </svg>
  );
}

/** The cloud-friends button in the bottom-right corner of every signed-in page, and the friends list it opens. */
export default function FriendsPopup() {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"friends" | "requests" | "suggested" | "add">("friends");
  const [suggestions, setSuggestions] = useState<Suggestion[] | null>(null);
  const [people, setPeople] = useState<Person[]>([]);
  const [myId, setMyId] = useState<string | null>(null);
  const [picked, setPicked] = useState<Person | null>(null);
  const [recent, setRecent] = useState<RecentLog[] | null>(null);
  const [username, setUsername] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const supabase = createClient();
    const [{ data: claims }, { data }] = await Promise.all([supabase.auth.getClaims(), supabase.rpc("my_friends")]);
    setMyId((claims?.claims?.sub as string | undefined) ?? null);
    setPeople((data ?? []) as Person[]);
  }, []);

  // Check in now and every 2 minutes while the page is open, so friends see you online.
  useEffect(() => {
    const supabase = createClient();
    const checkIn = () => {
      if (document.visibilityState === "visible") void supabase.rpc("touch_presence");
    };
    checkIn();
    const timer = setInterval(checkIn, CHECK_IN_MS);
    document.addEventListener("visibilitychange", checkIn);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads the request count for the badge once
    void load();
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", checkIn);
    };
  }, [load]);

  // Only one of the chat and friends popups is open at a time.
  useEffect(() => onOtherPopup("friends", () => setOpen(false)), []);

  // Keep the list fresh while the popup is open (it also reloads each time it opens).
  useEffect(() => {
    if (!open) return;
    const timer = setInterval(load, 60 * 1000);
    return () => clearInterval(timer);
  }, [open, load]);

  useEffect(() => {
    if (!picked) return;
    let live = true;
    void createClient()
      .from("strain_logs")
      .select("id, logged_on, hearts, notes, strains (name)")
      .eq("user_id", picked.user_id)
      .order("logged_on", { ascending: false })
      .order("id", { ascending: false })
      .limit(3)
      .then(({ data }) => live && setRecent((data ?? []) as unknown as RecentLog[]));
    return () => {
      live = false;
    };
  }, [picked]);

  async function loadSuggestions() {
    const { data } = await createClient().rpc("suggested_friends", { max_results: 15 });
    setSuggestions((data ?? []) as Suggestion[]);
  }

  const friends = people.filter((p) => p.relation === "friend");
  const incoming = people.filter((p) => p.relation === "incoming");
  const outgoing = people.filter((p) => p.relation === "outgoing");

  // Accept / decline / cancel. Shows the database's reason if it fails, so it's easy to report.
  async function act(fn: () => PromiseLike<{ error: { message: string } | null }>) {
    setBusy(true);
    setNote(null);
    const { error } = await fn();
    if (error) {
      console.error("friendship change failed", error);
      setNote(`Something went wrong. Please try again. (${error.message})`);
    }
    await load();
    setBusy(false);
  }

  async function add(e: React.FormEvent) {
    e.preventDefault();
    const name = username.trim().replace(/^@/, "");
    if (!name) return;
    setBusy(true);
    const result = await sendFriendRequest(name);
    setNote(requestMessage(result));
    if (result === "sent" || result === "accepted") setUsername("");
    await load();
    setBusy(false);
  }

  return (
    <>
      <button
        type="button"
        className="friends-fab"
        aria-label={open ? "Close friends" : `Open friends${incoming.length ? ` (${incoming.length} requests)` : ""}`}
        aria-expanded={open}
        onClick={() => {
          if (!open) {
            announcePopup("friends");
            void load();
          }
          setOpen(!open);
          setPicked(null);
          setNote(null);
        }}
      >
        <CloudFriendsIcon />
        {incoming.length > 0 && <span className="fab-badge">{incoming.length}</span>}
      </button>

      {open && (
        <div className="friends-popup" role="dialog" aria-label="Friends">
          {picked ? (
            <div className="friend-detail">
              <button type="button" className="link-button" onClick={() => { setPicked(null); setRecent(null); }}>← Friends</button>
              <div className="friend-detail-top">
                <Avatar person={picked} size={64} />
                <div>
                  <strong>{picked.display_name}</strong>
                  <p className="muted small">@{picked.username} · {picked.online ? "Online" : "Offline"}</p>
                </div>
              </div>
              <h3>Latest logs</h3>
              {recent === null ? (
                <p className="muted small">Loading…</p>
              ) : recent.length === 0 ? (
                <p className="muted small">No logs yet.</p>
              ) : (
                <ul className="friend-logs">
                  {recent.map((l) => (
                    <li key={l.id}>
                      <strong>{l.strains?.name}</strong> <Hearts value={l.hearts} />
                      {l.notes && <p className="small">“{l.notes}”</p>}
                    </li>
                  ))}
                </ul>
              )}
              <Link className="button-ghost" href={`/u/${picked.username}`} onClick={() => setOpen(false)}>See profile</Link>
              <p className="muted small">Messages are coming soon.</p>
            </div>
          ) : (
            <>
              <div className="popup-head">
                <strong>Friends In My Circle</strong>
              </div>
              <InviteLink />
              <div className="popup-tabs" role="tablist">
                {(["friends", "requests", "suggested", "add"] as const).map((t) => (
                  <button key={t} type="button" role="tab" aria-selected={tab === t} className={tab === t ? "on" : ""} onClick={() => { setTab(t); setNote(null); if (t === "suggested") void loadSuggestions(); }}>
                    {t === "friends" ? `Friends (${friends.length})` : t === "requests" ? `Requests${incoming.length ? ` (${incoming.length})` : ""}` : t === "suggested" ? "Suggested" : "Add"}
                  </button>
                ))}
              </div>

              {tab === "friends" && (
                friends.length === 0 ? (
                  <p className="muted small popup-empty">No friends yet. Invite one, add one by username, or see the Suggested tab.</p>
                ) : (
                  <ul className="friend-list">
                    {friends.map((p) => (
                      <li key={p.user_id}>
                        <button type="button" onClick={() => setPicked(p)}>
                          <Avatar person={p} />
                          <span>
                            <strong>{p.display_name}</strong>
                            <span className={`status ${p.online ? "on" : "off"}`}>{p.online ? "Online" : "Offline"}</span>
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )
              )}

              {tab === "requests" && (
                <>
                  {incoming.length === 0 && outgoing.length === 0 && <p className="muted small popup-empty">No friend requests right now.</p>}
                  {note && <p className="small form-error" role="alert">{note}</p>}
                  <ul className="friend-list">
                    {incoming.map((p) => (
                      <li key={p.user_id} className="request">
                        <Avatar person={{ ...p, online: false }} />
                        <span><strong>{p.display_name}</strong><span className="muted small">@{p.username} wants to be friends</span></span>
                        <span className="request-actions">
                          <button type="button" className="chip selected" disabled={busy || !myId} onClick={() => act(() => acceptFriend(p.user_id, myId!))}>Accept</button>
                          <button type="button" className="chip" disabled={busy || !myId} onClick={() => act(() => removeFriendship(p.user_id, myId!))}>Decline</button>
                        </span>
                      </li>
                    ))}
                    {outgoing.map((p) => (
                      <li key={p.user_id} className="request">
                        <Avatar person={{ ...p, online: false }} />
                        <span><strong>{p.display_name}</strong><span className="muted small">Request sent</span></span>
                        <span className="request-actions">
                          <button type="button" className="chip" disabled={busy || !myId} onClick={() => act(() => removeFriendship(p.user_id, myId!))}>Cancel</button>
                        </span>
                      </li>
                    ))}
                  </ul>
                </>
              )}

              {tab === "suggested" && (
                suggestions === null ? (
                  <p className="muted small popup-empty">Loading…</p>
                ) : suggestions.length === 0 ? (
                  <p className="muted small popup-empty">No suggestions yet. They show up as more people log strains.</p>
                ) : (
                  <ul className="friend-list">
                    {suggestions.map((sg) => (
                      <li key={sg.user_id} className="request suggestion">
                        <Link href={`/u/${sg.username}`} onClick={() => setOpen(false)} aria-label={`See ${sg.display_name}'s profile`}>
                          <Avatar person={{ ...sg, online: false }} />
                        </Link>
                        <span>
                          <strong>{sg.display_name}</strong>
                          {sg.mutual_friend && (
                            <span className="muted small">
                              Mutual friend of {sg.mutual_friend}
                              {sg.mutual_count > 1 ? ` +${sg.mutual_count - 1}` : ""}
                            </span>
                          )}
                          {sg.shared_terpenes.length > 0 && (
                            <span className="tags">{sg.shared_terpenes.map((t) => <span key={t} className="tag small glow">{t}</span>)}</span>
                          )}
                        </span>
                        <AddFriendButton username={sg.username} compact />
                      </li>
                    ))}
                  </ul>
                )
              )}

              {tab === "add" && (
                <form className="add-friend" onSubmit={add}>
                  <label className="field">
                    <span>Their username</span>
                    <input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="@username" maxLength={25} autoFocus />
                  </label>
                  <button type="submit" className="button-primary" disabled={busy || !username.trim()}>Send request</button>
                  {note && <p className="small" role="status">{note}</p>}
                </form>
              )}
            </>
          )}
        </div>
      )}
    </>
  );
}
