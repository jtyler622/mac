"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { inviteToRoom, uninvite } from "../actions";

type Option = { user_id: string; username: string; display_name: string; avatar_path: string | null; relation: string; invited: boolean };

const RESULT: Record<string, string> = {
  not_in_circle: "Only friends and friends of friends can be invited.",
  banned: "You banned them from your rooms. Lift the ban in Settings first.",
  locked_out: "They can't join Sesh Rooms right now.",
};

/** The host invites friends and friends of friends, or takes an invite back. */
export default function InviteDialog({ roomId, onClose }: { roomId: string; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const supabase = useMemo(() => createClient(), []);
  const [options, setOptions] = useState<Option[] | null>(null);
  const [filter, setFilter] = useState("");
  const [msg, setMsg] = useState("");

  useEffect(() => {
    const d = ref.current;
    d?.showModal();
    d?.addEventListener("close", onClose);
    supabase.rpc("room_invite_options", { room: roomId }).then(({ data }) => setOptions((data ?? []) as Option[]));
    return () => d?.removeEventListener("close", onClose);
  }, [supabase, roomId, onClose]);

  const f = filter.trim().toLowerCase();
  const shown = (options ?? []).filter((o) => !f || `${o.username} ${o.display_name}`.toLowerCase().includes(f));

  const flip = async (o: Option) => {
    setMsg("");
    if (o.invited) {
      const r = await uninvite(roomId, o.user_id);
      if ("error" in r) return setMsg(r.error);
    } else {
      const r = await inviteToRoom(roomId, o.user_id);
      if ("error" in r) return setMsg(r.error);
      if (r.result !== "invited" && r.result !== "already") return setMsg(RESULT[r.result] ?? "We couldn't invite them.");
    }
    setOptions((list) => (list ?? []).map((x) => (x.user_id === o.user_id ? { ...x, invited: !o.invited } : x)));
  };

  return (
    <dialog ref={ref} className="sr-dialog" aria-labelledby="invite-title">
      <div className="sr-dialog-body">
        <h2 id="invite-title">Invite to your Sesh Room</h2>
        <p className="muted small">Friends in your circle, and their friends. Invited people see your room on their Sesh Rooms page.</p>
        <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Find a friend" aria-label="Find a friend" className="room-invite-filter" />
        {options === null ? <p className="muted">Loading your circle…</p> : shown.length === 0 ? (
          <p className="muted small">Nobody to invite yet. Add friends with the cloud button in the corner.</p>
        ) : (
          <ul className="room-invite-list">
            {shown.map((o) => (
              <li key={o.user_id} className="room-invite">
                {o.avatar_path ? <img src={o.avatar_path} alt="" width={32} height={32} /> : <span className="room-invite-dot" aria-hidden="true" />}
                <span>
                  <strong>{o.display_name}</strong> <span className="muted small">@{o.username}</span>
                  {o.relation !== "friend" ? <span className="room-invite-fof">friend of a friend</span> : null}
                </span>
                <button type="button" className={o.invited ? "button-ghost small" : "button-primary small"} onClick={() => flip(o)}>
                  {o.invited ? "Take back" : "Invite"}
                </button>
              </li>
            ))}
          </ul>
        )}
        {msg ? <p className="age-error" role="alert">{msg}</p> : null}
        <button type="button" className="button-ghost" onClick={() => ref.current?.close()}>Done</button>
      </div>
    </dialog>
  );
}
