"use client";

import { useEffect, useState } from "react";
import { needAccount } from "@/components/popups";
import JointIcon from "@/components/JointIcon";
import DougyLike, { useDougyGift } from "@/components/buddy/DougyLike";
import { createClient } from "@/lib/supabase/client";

// Whether the signed-in person is an admin or moderator; asked once per page.
let staffCheck: Promise<boolean> | null = null;
const amStaff = () => (staffCheck ??= Promise.resolve(createClient().rpc("is_staff")).then(({ data }) => data === true, () => false));

/** Give (or take back) a Joint Point on someone else's log. Admins and moderators can on their own too. dougy: the viewer's own buddy liked it, which only they can see. */
export default function JointPointButton({ logId, count, given, own, dougy = false }: { logId: number; count: number; given: boolean; own: boolean; dougy?: boolean }) {
  const [state, setState] = useState({ count, given });
  const fresh = useDougyGift("log", logId);
  const [counted] = useState(dougy); // whether the count we started from has his in it
  const total = state.count + (fresh && !counted ? 1 : 0);
  const his = (dougy || fresh) && <DougyLike fresh={fresh} />;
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
      <span data-jp-log={logId} className="jp jp-own" title="Joint Points on your log">
        <JointIcon /> {total} {his}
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
      setBusy(false);
      needAccount();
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

  const from = his ? ", one from Dougy" : "";
  return (
    <button
      type="button"
      data-jp-log={logId}
      className={`jp ${state.given ? "given" : ""}`}
      onClick={toggle}
      disabled={busy}
      aria-pressed={state.given}
      title={state.given ? "Take back your Joint Point" : "Give a Joint Point"}
      aria-label={state.given ? `Joint Point given (${total}${from})` : `Give a Joint Point (${total}${from})`}
    >
      <JointIcon lit={state.given} /> <span className="jp-count">{total}</span> {his}
    </button>
  );
}
