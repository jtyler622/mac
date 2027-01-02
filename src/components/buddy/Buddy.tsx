"use client";

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname } from "next/navigation";
import AddFriendButton from "@/components/AddFriendButton";
import Sparkles from "@/components/Sparkles";
import { announcePopup, onOtherPopup } from "@/components/popups";
import { addToTry } from "@/app/try/actions";
import { createClient } from "@/lib/supabase/client";
import { announceGift, COME, type GiftKind } from "./DougyLike";
import { controlAt, Walker } from "./motion";
import type { Mover } from "./mover";
import { BUDDIES, checkBuddy, setBuddyHidden, setBuddyStay, useBuddy, useBuddyHidden, useBuddyStay, type BuddyName } from "./settings";
import { Swimmer } from "./swim";
import { Mountain } from "./weather";
import { everyPageTip, loadGifts, loadTips, type Tip } from "./tips";
import "./buddy.css";

/** Pages where people are filling something in or are on camera. */
const AWAY = /^\/(journal\/(new|\d+)|rooms\/(?!clips)[^/]+|posts\/new|onboarding|reports)/;
const FIRST_TIP_MS = 8000;
const NEXT_TIP_MS = 60_000;
const PAGES = ["/feed", "/posts", "/journal", "/rooms", "/terpenes", "/friends", "/points", "/profile"];
const TOUR = "sesh-buddy-tour-";
const SEEN = "sesh-buddy-seen-";

// Loaded once per visit, not on every page.
let tips: { userId: string; load: Promise<Tip[]> } | null = null;
let nextTipAt = 0;
let nextAskAt = 0; // Infinity when the database has no buddy_visit yet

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
 * clouds. When he has a tip he shows a "!" and waves; tapping him opens his speech bubble. Every
 * few minutes he likes a post or log on the page; the database decides when and which.
 * Members who swapped points for Sheila the turtle can have her instead. She does the same things in her own way.
 * So does Indica Mountain, who stands at one side of the page.
 */
export default function Buddy() {
  const pathname = usePathname();
  const hidden = useBuddyHidden();
  const who = useBuddy();
  useEffect(() => void checkBuddy(), [pathname]);
  if (hidden !== false || who === null || AWAY.test(pathname)) return null;
  return createPortal(<OnPage key={who} who={who} pathname={pathname} />, document.body);
}

/** Notes the page they're on, and says whether that makes all of them today. Says so once a day. */
function sawLastPage(userId: string, pathname: string) {
  const page = PAGES.find((p) => pathname === p);
  if (!page) return false;
  const day = new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
  try {
    const saved = (localStorage.getItem(TOUR + userId) ?? "").split(" ");
    const seen = saved[0] === day ? saved.slice(1) : [];
    if (seen.includes(page)) return false;
    seen.push(page);
    localStorage.setItem(TOUR + userId, [day, ...seen].join(" "));
    return PAGES.every((p) => seen.includes(p));
  } catch {
    return false;
  }
}

const STARTED = "sesh-buddy-started-";
/** True for a member with no logs, posts or Joint Points given. */
async function isNew(userId: string) {
  try {
    if (localStorage.getItem(STARTED + userId)) return false;
  } catch {}
  const supabase = createClient();
  const found = await Promise.all([
    supabase.from("strain_logs").select("id").eq("user_id", userId).limit(1),
    supabase.from("joint_points").select("log_id").eq("giver_id", userId).limit(1),
    supabase.rpc("posts_page", { show: "mine", page_size: 1 }),
  ]);
  if (found.some((f) => f.error)) return false;
  if (found.every((f) => ((f.data as unknown[] | null) ?? []).length === 0)) return true;
  try {
    localStorage.setItem(STARTED + userId, "1");
  } catch {}
  return false;
}

const onScreen = (selector: string) =>
  [...document.querySelectorAll<HTMLElement>(selector)].filter((el) => {
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.top >= 80 && r.bottom <= window.innerHeight;
  });

/** The logs and posts on the screen right now, by their Joint Point count. */
const likeable = () =>
  onScreen("[data-jp-log], [data-jp-post]").map((button) => ({
    kind: (button.dataset.jpLog ? "log" : "post") as GiftKind,
    id: Number(button.dataset.jpLog ?? button.dataset.jpPost),
    button,
  }));

function OnPage({ who, pathname }: { who: BuddyName; pathname: string }) {
  const layer = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const ripples = useRef<HTMLCanvasElement>(null); // Sheila's water, or the mountain and his sky
  const behind = useRef<HTMLCanvasElement>(null); // what flies past the mountain, behind the page
  const tap = useRef<HTMLButtonElement>(null);
  const walker = useRef<Mover | null>(null);
  const { name, animal } = BUDDIES[who];
  const [userId, setUserId] = useState<string | null>(null);
  const [waiting, setWaiting] = useState<Tip | null>(null); // the tip behind the "!"
  const [open, setOpen] = useState<{ tip: Tip | null; left: number; below: boolean; beside: boolean; side: "left" | "right" | null; greet: boolean } | null>(null);
  const [news, setNews] = useState(0); // goes up when he has liked something of theirs
  const stay = useBuddyStay() === true;
  const isOpen = open !== null;
  const busy = useRef(false); // someone is reading his bubble, or told him to stay put

  // Before the page is painted, so he's never seen anywhere but where he was on the last one.
  useLayoutEffect(() => {
    const w = who === "mountain"
      ? new Mountain(layer.current!, body.current!, ripples.current!, behind.current!)
      : who === "sheila"
      ? new Swimmer(layer.current!, body.current!, canvas.current!, ripples.current!)
      : new Walker(layer.current!, body.current!, canvas.current!);
    walker.current = w;
    w.start();
    return () => w.stop();
  }, [who]);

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
      walker.current?.news(next.kind === "strain" && next.strong);
    }, Math.max(FIRST_TIP_MS, nextTipAt - Date.now()));
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [userId, waiting, isOpen, news]);

  /** Adds what he just liked of theirs to the things he has to tell. */
  const tellThem = useCallback((id: string) => {
    const before = tips?.userId === id ? tips.load : loadTips(createClient(), id).catch(() => []);
    const gifts = loadGifts(createClient(), id).catch(() => []);
    tips = { userId: id, load: Promise.all([gifts, before]).then(([g, t]) => [...g, ...t.filter((o) => !g.some((n) => n.key === o.key))]) };
    setNews((n) => n + 1);
  }, []);

  // Brand-new members find him sitting down; once they've logged, posted or liked something, it's not asked again.
  useEffect(() => {
    if (!userId) return;
    let live = true;
    void isNew(userId).then((yes) => live && walker.current?.setNew(yes), () => {});
    return () => {
      live = false;
    };
  }, [userId, pathname]);

  // Tells the database every minute or so that they're here and what's on the screen; now and then he likes
  // one of those, or something of their own.
  // The point is saved before he sets off, so it counts either way.
  useEffect(() => {
    if (!userId) return;
    let live = true;
    let timer: ReturnType<typeof setTimeout>;
    const wait = () => {
      if (nextAskAt !== Infinity) timer = setTimeout(ask, Math.max(4000, nextAskAt - Date.now()));
    };
    const ask = async () => {
      if (document.hidden) {
        nextAskAt = Date.now() + 10_000;
        return wait();
      }
      nextAskAt = Date.now() + 45_000 + Math.random() * 30_000;
      const seen = likeable();
      const ids = (kind: GiftKind) => seen.filter((s) => s.kind === kind).map((s) => s.id);
      const { data, error } = await createClient().rpc("buddy_visit", { logs: ids("log"), posts: ids("post") });
      if (error) nextAskAt = error.code === "PGRST202" ? Infinity : Date.now() + 5 * 60_000; // no such function yet, or a hiccup
      const gift = (data as { kind: GiftKind; id: number; yours: boolean }[] | null)?.[0];
      if (gift) {
        const show = () => announceGift(gift.kind, Number(gift.id));
        const button = seen.find((s) => s.kind === gift.kind && s.id === Number(gift.id))?.button ?? onScreen(`[data-dougy-comment="${gift.kind === "comment" ? gift.id : 0}"]`)[0];
        if (gift.yours && live) tellThem(userId);
        if (live && button && walker.current && !busy.current) walker.current.visit(button, show);
        else show();
      }
      if (live) wait();
    };
    wait();
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [userId, pathname, tellThem]);

  // Their first comment of the day: he comes over to it.
  useEffect(() => {
    const come = (e: Event) => {
      const id = (e as CustomEvent<number>).detail;
      if (userId) tellThem(userId);
      const spot = document.querySelector(`[data-dougy-comment="${id}"]`);
      if (!spot || !walker.current || busy.current) return;
      e.preventDefault();
      walker.current.visit(spot, () => announceGift("comment", id));
    };
    window.addEventListener(COME, come);
    return () => window.removeEventListener(COME, come);
  }, [userId, tellThem]);

  // A Joint Point for looking at every page in a day.
  useEffect(() => {
    if (!userId || !sawLastPage(userId, pathname)) return;
    let live = true;
    void createClient().rpc("buddy_every_page").then(({ data }) => {
      const gift = (data as { id: number; points: number }[] | null)?.[0];
      if (!gift || !live) return;
      setWaiting(everyPageTip(gift.id, gift.points));
      walker.current?.news(false);
    }, () => {});
    return () => {
      live = false;
    };
  }, [userId, pathname]);

  const hold = (on: boolean) => walker.current?.hold(on || isOpen || stay);

  const close = useCallback((refocus: boolean) => {
    setOpen(null);
    nextTipAt = Date.now() + NEXT_TIP_MS;
    if (refocus) tap.current?.focus();
  }, []);
  useEffect(() => onOtherPopup("buddy", () => close(false)), [close]);
  // The mountain's box doesn't close when he's tapped again, so a tap anywhere else does it.
  useEffect(() => {
    if (!isOpen || who !== "mountain") return;
    const away = (e: PointerEvent) => !layer.current?.contains(e.target as Node) && close(false);
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [isOpen, who, close]);
  useEffect(() => {
    busy.current = isOpen || stay;
    walker.current?.hold(isOpen || stay);
    // He moves for everyone, with Reduce Motion on too (JT, 2026-12-30). There, Stay put stops him completely.
    walker.current?.freeze(stay && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }, [isOpen, stay]);
  const gifting = open?.tip?.kind === "gift";
  useEffect(() => walker.current?.happy(gifting), [gifting]);
  useEffect(() => {
    if (waiting?.kind === "gift" && who === "dougy") Walker.loadHappy();
  }, [waiting, who]);

  function tapped(e: React.MouseEvent) {
    // A button or link of the site behind him comes first, so he's never in the way. (detail is 0 for the keyboard.)
    const behind = e.detail > 0 && !open ? controlAt(e.clientX, e.clientY, layer.current!) : null;
    if (!behind) return talk();
    behind.focus({ preventScroll: true });
    behind.click();
  }

  function talk() {
    // The mountain's box stays while he's being tapped: every tap counts towards his next weather.
    const first = walker.current?.tap?.();
    if (open && first === undefined) return close(true);
    if (open) return setOpen({ ...open, greet: false });
    announcePopup("buddy");
    // Keep the bubble inside the window: over his head, or under him when he's up high.
    const box = body.current!.getBoundingClientRect();
    const width = Math.min(250, window.innerWidth - 24);
    const x = Math.max(12, Math.min(document.documentElement.clientWidth - width - 12, box.left + box.width / 2 - width / 2));
    // The mountain is so big that it goes next to his peak instead, on the side with the most room.
    const wide = document.documentElement.clientWidth;
    const beside = who === "mountain" && wide >= 700;
    const next = box.left + box.width / 2 > wide / 2 ? box.width * 0.24 - width : box.width * 0.76;
    setOpen({ tip: waiting, left: beside ? next : x - box.left, below: who !== "mountain" && box.top < 290, beside, side: walker.current?.side?.() ?? null, greet: first !== false });
    if (waiting && userId) markSeen(userId, waiting.key);
    setWaiting(null);
    walker.current?.talk();
  }

  /** Sends the mountain to the other side, as slowly as a glacier. */
  function slide() {
    const to = walker.current?.side?.() === "left" ? "right" : "left";
    setBuddyStay(false);
    close(true);
    walker.current?.slide?.(to);
  }

  const called = animal ? `${name} the ${animal}` : name;
  return (
    <>
    {who === "mountain" && <canvas ref={behind} className="buddy-behind" aria-hidden="true" />}
    <div ref={layer} className="buddy-layer" style={{ position: "fixed", bottom: 0 }}>
      {who === "sheila" && <canvas ref={ripples} className="buddy-water" aria-hidden="true" />}
      {who === "mountain" && <canvas ref={ripples} className="buddy-sky" aria-hidden="true" />}
      <div ref={body} className={`buddy-body ${who}${stay ? " still" : ""}${isOpen ? " awake" : ""}`}>
        {who !== "mountain" && <canvas ref={canvas} width={80} height={80} aria-hidden="true" />}
        <button
          ref={tap}
          type="button"
          className="buddy-tap"
          aria-label={waiting ? `${called} has something for you` : called}
          aria-expanded={isOpen}
          onClick={tapped}
          onPointerEnter={(e) => e.pointerType === "mouse" && hold(true)}
          onPointerLeave={() => hold(false)}
          onFocus={(e) => e.currentTarget.matches(":focus-visible") && hold(true)}
          onBlur={() => hold(false)}
        />
        {waiting && !open && <span className="buddy-alert" aria-hidden="true">!</span>}
        {gifting && <Sparkles key={open?.tip?.key} x="50%" y="34%" />}
        {open && (
          <Bubble key={open.tip?.key ?? "hello"} who={who} tip={open.tip} member={userId !== null} left={open.left} place={open.beside ? " beside" : open.below ? " below" : ""} side={open.side} greet={open.greet} onSlide={slide} stay={stay} onStay={() => setBuddyStay(!stay)} onClose={close} />
        )}
      </div>
      <p className="sr-only" role="status">{waiting ? `${name} has something for you.` : ""}</p>
    </div>
    </>
  );
}

function Bubble({ who, tip, member, left, place, side, greet, onSlide, stay, onStay, onClose }: {
  who: BuddyName;
  tip: Tip | null;
  member: boolean;
  left: number;
  place: string;
  side: "left" | "right" | null; // where the mountain stands
  greet: boolean; // false: only the name and the buttons
  onSlide: () => void;
  stay: boolean;
  onStay: () => void;
  onClose: (refocus: boolean) => void;
}) {
  const box = useRef<HTMLElement>(null);
  const { name, them } = BUDDIES[who];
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
      className={`buddy-bubble${place}`}
      style={{ left }}
      onKeyDown={(e) => e.key === "Escape" && onClose(true)}
    >
      <h2 id={titleId}>{name}</h2>
      <button type="button" className="buddy-close" aria-label={`Close ${name}'s speech bubble`} onClick={() => onClose(true)}>×</button>
      {tip ? (
        <p>{tip.text}</p>
      ) : !greet ? null : member ? (
        <p>Hey! {side ? <>I&apos;m {name}. </> : null}I look for strains and people that fit your Terpene Profile. When you see a <strong>!</strong> over my head, tap me.</p>
      ) : (
        <p>Hey! I&apos;m {name}. Make an account and I&apos;ll look for strains that fit you.</p>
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
        {side && <button type="button" className="button-ghost" onClick={onSlide}>Slide to the {side === "left" ? "right" : "left"}</button>}
        {!member && <Link href="/sign-up" className="button-primary">Sign up</Link>}
      </div>
      {error && <p className="buddy-error" role="alert">{error}</p>}
      <div className="buddy-foot">
        <button type="button" className="link-button" aria-pressed={stay} onClick={onStay}>{stay ? `Let ${them} move` : "Stay put"}</button>
        <button type="button" className="link-button" onClick={() => setBuddyHidden(true)}>Hide {name}</button>
      </div>
      {greet && <p className="muted buddy-note">You can change this any time at the bottom of the page.</p>}
    </section>
  );
}
