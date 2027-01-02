"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import SideDrawer from "@/components/SideDrawer";
import InviteLink from "@/components/InviteLink";
import { inviteToRoom } from "../actions";

type Friend = { user_id: string; username: string; display_name: string; avatar_path: string | null; relation: string; online: boolean };

/** Sesh Rooms side bar (JT): opens to show which friends are online. Starts closed, because open it covers the top comments. Hosts can invite them in one tap. */
export default function OnlineFriends({ roomId, isHost }: { roomId: string; isHost: boolean }) {
  const supabase = useMemo(() => createClient(), []);
  const [friends, setFriends] = useState<Friend[] | null>(null);
  const [sent, setSent] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    const { data } = await supabase.rpc("my_friends");
    setFriends(((data as Friend[] | null) ?? []).filter((f) => f.relation === "friend" && f.online));
  }, [supabase]);

  useEffect(() => {
    const first = setTimeout(load, 0);
    const t = setInterval(load, 60_000);
    return () => { clearTimeout(first); clearInterval(t); };
  }, [load]);

  const invite = async (f: Friend) => {
    setSent((s) => ({ ...s, [f.user_id]: "…" }));
    const r = await inviteToRoom(roomId, f.user_id);
    const label: Record<string, string> = { invited: "Invited ✓", already: "Invited ✓", banned: "Can't invite", locked_out: "Can't invite", not_in_circle: "Can't invite" };
    setSent((s) => ({ ...s, [f.user_id]: "error" in r ? "Try again" : (label[r.result] ?? "Invited ✓") }));
  };

  return (
    <SideDrawer title="Friends online" tabLabel="Friends" storageKey="sesh-friends" badge={friends?.length ?? null}>
      {friends === null ? (
        <p className="muted small">Checking who&apos;s around…</p>
      ) : friends.length === 0 ? (
        <p className="muted small">None of your friends are online right now. <Link href="/friends">Find friends</Link></p>
      ) : (
        <ul className="online-friends">
          {friends.map((f) => (
            <li key={f.user_id}>
              <Link href={`/u/${f.username}`} className="online-friend">
                <span className="friend-avatar online" style={{ width: 36, height: 36 }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {f.avatar_path ? <img src={f.avatar_path} alt="" /> : <span aria-hidden="true">{f.display_name.slice(0, 1)}</span>}
                </span>
                <span className="online-friend-name">
                  <strong>{f.display_name}</strong>
                  <span className="muted small">@{f.username}</span>
                </span>
              </Link>
              {isHost ? (
                <button
                  type="button"
                  className="online-friend-invite"
                  disabled={Boolean(sent[f.user_id]) && sent[f.user_id] !== "Try again"}
                  onClick={() => invite(f)}
                  aria-label={`Invite ${f.display_name} to this Sesh Room`}
                >
                  {sent[f.user_id] ?? "Invite"}
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      <InviteLink />
    </SideDrawer>
  );
}
