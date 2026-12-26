"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { postsHref } from "@/lib/posts";

/** Follow a topic, or one sub-topic, brand or shop: it moves up to "Your Topics" and its posts join "My feed". */
export default function FollowButton({ topicId, name, slug, about, following, signedIn }: { topicId: number; name: string; slug: string; about: string | null; following: boolean; signedIn: boolean }) {
  const [on, setOn] = useState(following);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const router = useRouter();

  async function toggle() {
    if (!signedIn) return router.push(`/sign-up?next=${encodeURIComponent(postsHref({ topic: slug, about }))}`);
    setBusy(true);
    setFailed(false);
    const supabase = createClient();
    const { data } = await supabase.auth.getClaims();
    const me = data?.claims?.sub;
    const what = (about ?? "").toLowerCase(); // blank means the whole topic
    const { error } = on
      ? await supabase.from("topic_follows").delete().eq("user_id", me ?? "").eq("topic_id", topicId).eq("about", what)
      : await supabase.from("topic_follows").insert({ user_id: me, topic_id: topicId, about: what });
    if (error) setFailed(true);
    else {
      setOn(!on);
      router.refresh(); // moves it in the Topics bar
    }
    setBusy(false);
  }

  return (
    <>
      <button type="button" className="button-ghost" aria-pressed={on} aria-label={`Follow ${name}`} onClick={toggle} disabled={busy}><span aria-hidden="true">{on ? "♥" : "♡"}</span> {on ? "Following" : "Follow"}</button>
      {failed ? <span className="form-error" role="alert">That didn&apos;t save. Try again.</span> : null}
    </>
  );
}
