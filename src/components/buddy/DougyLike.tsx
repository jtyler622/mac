"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import "./dougy-like.css";

export type GiftKind = "log" | "post" | "comment";
const GIFT = "dougy-gift";
export const COME = "dougy-come";

/** Tells the like button of a log or post that Dougy just liked it. */
export const announceGift = (kind: GiftKind, id: number) => window.dispatchEvent(new CustomEvent(GIFT, { detail: `${kind}${id}` }));

/** True once Dougy has liked this log or post while the page is open. */
export function useDougyGift(kind: GiftKind, id: number) {
  const [fresh, setFresh] = useState(false);
  useEffect(() => {
    const heard = (e: Event) => (e as CustomEvent<string>).detail === `${kind}${id}` && setFresh(true);
    window.addEventListener(GIFT, heard);
    return () => window.removeEventListener(GIFT, heard);
  }, [kind, id]);
  return fresh;
}

/** His face beside the count, only for the member he's with; to everyone else it's an ordinary Joint Point (JT, 2027-01-01). fresh: he left it just now. */
export default function DougyLike({ fresh }: { fresh: boolean }) {
  return (
    <span className="dougy-like" title="Dougy gave this a Joint Point">
      <span className="dougy-face" aria-hidden="true" />
      <span className="sr-only">One is from Dougy. </span>
      {fresh && <span className="dougy-plus" aria-hidden="true">+1</span>}
    </span>
  );
}

/** Which of these comments the viewer's own buddy liked. Needs supabase-m24-dougy-likes-more.sql. */
export function useLikedComments(ids: number[]) {
  const [liked, setLiked] = useState<number[]>([]);
  const all = ids.join();
  const look = useCallback(async (list: string) => {
    if (!list) return [];
    const { data } = await createClient().from("buddy_gifts").select("comment_id").in("comment_id", list.split(","));
    return ((data ?? []) as { comment_id: number }[]).map((g) => Number(g.comment_id));
  }, []);
  useEffect(() => {
    let live = true;
    look(all).then((found) => live && setLiked(found), () => {});
    return () => {
      live = false;
    };
  }, [all, look]);
  return liked;
}

/** Dougy's face on a comment, once he likes it. calls: he liked it as soon as it was posted, so he comes over to it if he's on the page. */
export function CommentLike({ id, liked, calls }: { id: number; liked: boolean; calls: boolean }) {
  const fresh = useDougyGift("comment", id);
  const [late, setLate] = useState(false);
  useEffect(() => {
    if (!calls) return;
    const come = new CustomEvent(COME, { detail: id, cancelable: true });
    if (window.dispatchEvent(come)) announceGift("comment", id); // nobody came
    const timer = setTimeout(() => setLate(true), 30_000);
    return () => clearTimeout(timer);
  }, [calls, id]);
  return (
    <span className="dougy-spot" data-dougy-comment={id}>
      {(fresh || (liked && (!calls || late))) && <DougyLike fresh={fresh} />}
    </span>
  );
}
