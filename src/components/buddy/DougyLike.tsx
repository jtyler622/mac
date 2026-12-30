"use client";

import { useEffect, useState } from "react";
import "./dougy-like.css";

export type GiftKind = "log" | "post";
const GIFT = "dougy-gift";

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

/** His face beside the count, so nobody mistakes his Joint Point for a member's. fresh: he left it just now. */
export default function DougyLike({ fresh }: { fresh: boolean }) {
  return (
    <span className="dougy-like" title="Dougy gave this a Joint Point">
      <span className="dougy-face" aria-hidden="true" />
      <span className="sr-only">One is from Dougy. </span>
      {fresh && <span className="dougy-plus" aria-hidden="true">+1</span>}
    </span>
  );
}
