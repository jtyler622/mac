"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname } from "next/navigation";
import AddFriendButton from "@/components/AddFriendButton";
import { announcePopup, onOtherPopup } from "@/components/popups";
import { addToTry } from "@/app/try/actions";
import { createClient } from "@/lib/supabase/client";
import { announceGift, type GiftKind } from "./DougyLike";
import { Walker } from "./motion";
import { setBuddyHidden, useBuddyHidden } from "./settings";
import { loadTips, type Tip } from "./tips";
import "./buddy.css";

/** Pages where people are filling something in or are on camera. */
const AWAY = /^\/(journal\/(new|\d+)|rooms\/(?!clips)[^/]+|posts\/new|onboarding|reports)/;
const FIRST_TIP_MS = 8000;
const NEXT_TIP_MS = 60_000;
const FIRST_GIFT_MS = 20_000;
const NEXT_GIFT_MS = 4 * 60_000;
const SEEN = "sesh-buddy-seen-";

// Loaded once per visit, not on every page.
let tips: { userId: string; load: Promise<Tip[]> } | null = null;
let nextTipAt = 0;
let nextGiftAt = 0; // Infinity once the database says it can't

const seenBefore = (userId: string): string[] => {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(SEEN + userId) ?? "[]");
    return Array.isArray(saved) ? saved.map(String) : [];
  } catch {
    return [];
  }
};
const markSeen = (userId: string, key: string) => {
  try {
    localStorage.setItem(SEEN + userId, JSON.stringify([...seenBefore(userId).filter((k) => k !== key), key].slice(-200)));
  } catch {}
};

/**
 * Dougy, the 8-bit orangutan (JT, 2026-12-30): he lives on the edges of the page, climbs them, and holds on to strain
 * clouds. When he has a tip he shows a "!" and waves; tapping him opens his speech bubble. When they
 * aren't giving Joint Points themselves, he likes a post or log on the page; the database decides if and which.
 */
export default function Buddy() {
  const pathname = usePathname();
  const hidden = useBuddyHidden();
  if (hidden !== false || AWAY.test(pathname)) return null;
  return createPortal(<Dougy pathname={pathname} />, document.body);
}

/** The like buttons on the screen right now. People's own logs and posts have none. */
function likeable() {
  return [...document.querySelectorAll<HTMLElement>("[data-jp-log], [data-jp-post]")].flatMap((button) => {
    const r = button.getBoundingClientRect();
    if (r.width === 0 || r.top < 80 || r.bottom > window.innerHeight) return [];
    const kind: GiftKind = button.dataset.jpLog ? "log" : "post";
    return [{ kind, id: Number(button.dataset.jpLog ?? button.dataset.jpPost), button }];
  });
}

function Dougy({ pathname }: { pathname: string }) {
  const layer = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const tap = useRef<HTMLButtonElement>(null);
  const walker = useRef<Walker | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [waiting, setWaiting] = useState<Tip | null>(null); // the tip behind the "!"
  const [open, setOpen] = useState<{ tip: Tip | null; left: number; below: boolean } | null>(null);
  const [stay, setStay] = useState(false);
  const isOpen = open !== null;

  useEffect(() => {
    const w = new Walker(layer.current!, body.current!, canvas.current!);
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const changed = () => w.setStill(motion.matches);
    walker.current = w;
    w.start(motion.matches);
    motion.addEventListener("change", changed);
    return () => {
      motion.removeEventListener("change", changed);
      w.stop();
    };
  }, []);

  useEffect(() => {
    createClient().auth.getSession().then(({ data }) => setUserId(data.session?.user.id ?? null), () => {});
  }, []);

  // Finds the next tip they haven't seen, a little after the page opens and a minute after the last one.
  useEffect(() => {
    if (!userId || waiting || isOpen) return;
    let live = true;
    const timer = setTimeout(async () => {
      if (tips?.userId !== userId) tips = { userId, load: loadTips(createClient(), userId).catch(() => []) };
      const all = await tips.load;
      const seen = seenBefore(userId);
      const next = all.find((t) => !seen.includes(t.key));
      if (!live || !next) return;
      setWaiting(next);
      walker.current?.wave();
    }, Math.max(FIRST_TIP_MS, nextTipAt - Date.now()));
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [userId, waiting, isOpen]);

  // Likes something on the screen, if it's his turn. The point is saved before he sets off, so it counts either way.
  useEffect(() => {
    if (!userId || isOpen || stay) return;
    let live = true;
    let timer: ReturnType<typeof setTimeout>;
    const wait = (first: number) => {
      timer = setTimeout(go, Math.max(first, nextGiftAt - Date.now()));
    };
    const go = async () => {
      const seen = document.hidden ? [] : likeable();
      if (seen.length === 0) return wait(FIRST_GIFT_MS);
      nextGiftAt = Date.now() + NEXT_GIFT_MS;
      const ids = (kind: GiftKind) => seen.filter((s) => s.kind === kind).map((s) => s.id);
      const { data, error } = await createClient().rpc("buddy_give", { logs: ids("log"), posts: ids("post") });
      if (error) nextGiftAt = Infinity;
      const gift = (data as { kind: GiftKind; id: number }[] | null)?.[0];
      if (gift) {
        const show = () => announceGift(gift.kind, Number(gift.id));
        const button = seen.find((s) => s.kind === gift.kind && s.id === Number(gift.id))?.button;
        if (live && button && walker.current) walker.current.visit(button, show);
        else show();
      }
      if (live && !error) wait(FIRST_GIFT_MS);
    };
    if (nextGiftAt !== Infinity) wait(FIRST_GIFT_MS);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [userId, isOpen, stay, pathname]);

  const hold = (on: boolean) => walker.current?.hold(on || isOpen || stay);

  const close = useCallback((refocus: boolean) => {
    setOpen(null);
    nextTipAt = Date.now() + NEXT_TIP_MS;
    if (refocus) tap.current?.focus();
  }, []);
  useEffect(() => onOtherPopup("buddy", () => close(false)), [close]);
  useEffect(() => walker.current?.hold(isOpen || stay), [isOpen, stay]);

  function talk() {
    if (open) return close(true);
    announcePopup("buddy");
    // Keep the bubble inside the window: over his head, or under him when he's up high.
    const box = body.current!.getBoundingClientRect();
    const width = Math.min(300, window.innerWidth - 24);
    const x = Math.max(12, Math.min(document.documentElement.clientWidth - width - 12, box.left + box.width / 2 - width / 2));
    setOpen({ tip: waiting, left: x - box.left, below: box.top < 290 });
    if (waiting && userId) markSeen(userId, waiting.key);
    setWaiting(null);
    walker.current?.hold(true);
    walker.current?.wave();
  }

  return (
    <div ref={layer} className="buddy-layer" style={{ position: "fixed", bottom: 0 }}>
      <div ref={body} className="buddy-body">
        <canvas ref={canvas} width={80} height={80} aria-hidden="true" />
        <button
          ref={tap}
          type="button"
          className="buddy-tap"
          aria-label={waiting ? "Dougy the orangutan has something for you" : "Dougy the orangutan"}
          aria-expanded={isOpen}
          onClick={talk}
          onPointerEnter={(e) => e.pointerType === "mouse" && hold(true)}
          onPointerLeave={() => hold(false)}
          onFocus={(e) => e.currentTarget.matches(":focus-visible") && hold(true)}
          onBlur={() => hold(false)}
        />
        {waiting && !open && <span className="buddy-alert" aria-hidden="true">!</span>}
        {open && (
          <Bubble key={open.tip?.key ?? "hello"} tip={open.tip} member={userId !== null} left={open.left} below={open.below} stay={stay} onStay={() => setStay(!stay)} onClose={close} />
        )}
      </div>
      <p className="sr-only" role="status">{waiting ? "Dougy has something for you." : ""}</p>
    </div>
  );
}

function Bubble({ tip, member, left, below, stay, onStay, onClose }: {
  tip: Tip | null;
  member: boolean;
  left: number;
  below: boolean;
  stay: boolean;
  onStay: () => void;
  onClose: (refocus: boolean) => void;
}) {
  const box = useRef<HTMLElement>(null);
  const titleId = useId();
  const [adding, setAdding] = useState<"no" | "busy" | "done">("no");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => box.current?.focus({ preventScroll: true }), []);

  async function add(strainId: number) {
    setAdding("busy");
    setError(null);
    const r = await addToTry(strainId).catch(() => ({ error: "We couldn't add that strain. Please try again." }));
    if (r.error) setError(r.error);
    setAdding(r.error ? "no" : "done");
  }

  return (
    <section
      ref={box}
      tabIndex={-1}
      role="dialog"
      aria-labelledby={titleId}
      className={`buddy-bubble${below ? " below" : ""}`}
      style={{ left }}
      onKeyDown={(e) => e.key === "Escape" && onClose(true)}
    >
      <h2 id={titleId}>Dougy</h2>
      <button type="button" className="buddy-close" aria-label="Close Dougy's speech bubble" onClick={() => onClose(true)}>×</button>
      {tip ? (
        <p>{tip.text}</p>
      ) : member ? (
        <p>Hey! I look for strains and people that fit your Terpene Profile. When you see a <strong>!</strong> over my head, tap me.</p>
      ) : (
        <p>Hey! I&apos;m Dougy. Make an account and I&apos;ll look for strains that fit you.</p>
      )}
      <div className="buddy-actions">
        {tip?.kind === "strain" && (adding === "done" ? (
          <p role="status">Added! <Link href="/try">See your List To Try</Link></p>
        ) : (
          <button type="button" className="button-primary" disabled={adding === "busy"} onClick={() => void add(tip.strainId)}>
            {adding === "busy" ? "Adding…" : "Add to List To Try"}
          </button>
        ))}
        {tip?.kind === "member" && (
          <>
            <AddFriendButton username={tip.username} />
            <Link href={`/u/${tip.username}`}>See profile</Link>
          </>
        )}
        {tip?.kind === "gift" && tip.href && <Link href={tip.href}>See it</Link>}
        {!member && <Link href="/sign-up" className="button-primary">Sign up</Link>}
      </div>
      {error && <p className="buddy-error" role="alert">{error}</p>}
      <div className="buddy-foot">
        <button type="button" className="link-button" aria-pressed={stay} onClick={onStay}>{stay ? "Let him walk" : "Stay put"}</button>
        <button type="button" className="link-button" onClick={() => setBuddyHidden(true)}>Hide Dougy</button>
      </div>
      <p className="muted" style={{ fontSize: "0.78rem" }}>Bring him back any time at the bottom of the page.</p>
    </section>
  );
}
