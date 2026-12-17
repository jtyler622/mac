"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

// Whether the signed-in person is an admin or moderator; asked once per page.
let staffCheck: Promise<boolean> | null = null;
const amStaff = () => (staffCheck ??= Promise.resolve(createClient().rpc("is_staff")).then(({ data }) => data === true, () => false));

/** Give (or take back) a Joint Point on someone else's log. Admins and moderators can on their own too. */
export default function JointPointButton({ logId, count, given, own }: { logId: number; count: number; given: boolean; own: boolean }) {
  const [state, setState] = useState({ count, given });
  const [busy, setBusy] = useState(false);
  const [staff, setStaff] = useState(false);
  const router = useRouter();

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
      // Visitors make an account to give Joint Points.
      router.push(`/sign-up?next=${encodeURIComponent(window.location.pathname)}`);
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
      aria-label={state.given ? `Joint Point given (${state.count})` : `Give a Joint Point (${state.count})`}
    >
      <JointIcon /> <span className="jp-count">{state.count}</span>
    </button>
  );
}

/** Joint Point icon: a thumbs up for now (JT 2026-12-17). */
export function JointIcon() {
  return <span className="jp-icon" aria-hidden="true">👍</span>;
}
