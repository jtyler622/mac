"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

// Whether the signed-in person is an admin or moderator; asked once per page.
let staffCheck: Promise<boolean> | null = null;
const amStaff = () => (staffCheck ??= Promise.resolve(createClient().rpc("is_staff")).then(({ data }) => data === true, () => false));

/** Give (or take back) a Joint Point on someone else's log. Admins and moderators can on their own too. */
export default function JointPointButton({ logId, count, given, own }: { logId: number; count: number; given: boolean; own: boolean }) {
  const [state, setState] = useState({ count, given });
  const [busy, setBusy] = useState(false);
  const [staff, setStaff] = useState(false);

  useEffect(() => {
    if (!own) return;
    let live = true;
    amStaff().then((yes) => live && setStaff(yes));
    return () => {
      live = false;
    };
  }, [own]);

  if (own && !staff) {
    return (
      <span className="jp jp-own" title="Joint Points on your log">
        <JointIcon /> {state.count}
      </span>
    );
  }

  async function toggle() {
    setBusy(true);
    const supabase = createClient();
    const { data } = await supabase.auth.getClaims();
    const me = data?.claims?.sub as string | undefined;
    if (!me) {
      setBusy(false);
      return;
    }
    const next = !state.given;
    setState((s) => ({ count: s.count + (next ? 1 : -1), given: next }));
    const { error } = next
      ? await supabase.from("joint_points").insert({ giver_id: me, log_id: logId })
      : await supabase.from("joint_points").delete().eq("giver_id", me).eq("log_id", logId);
    if (error) setState((s) => ({ count: s.count + (next ? -1 : 1), given: !next }));
    setBusy(false);
  }

  return (
    <button
      type="button"
      className={`jp ${state.given ? "given" : ""}`}
      onClick={toggle}
      disabled={busy}
      aria-pressed={state.given}
      title={state.given ? "Take back your Joint Point" : "Give a Joint Point"}
    >
      <JointIcon /> {state.count} {state.given ? "Joint Point given" : "Give a Joint Point"}
    </button>
  );
}

export function JointIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
      <path d="M3 17.5 17 6.5l2.5 2.5-14 11z" fill="#fff8ef" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
      <path d="M17 6.5l2.5 2.5 1.2-1.2-2.5-2.5z" fill="#db9553" />
      <path d="M19.5 3.5c.8 1 .2 1.8 1.2 2.6" stroke="#a9a28a" strokeWidth="1.2" fill="none" strokeLinecap="round" />
    </svg>
  );
}
