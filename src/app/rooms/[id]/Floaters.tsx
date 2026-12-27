"use client";

import JointIcon from "@/components/JointIcon";
import UserHigh from "@/components/UserHigh";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { pinComment, unpinPin } from "../actions";
import type { PinRow } from "./SeshRoom";

/**
 * JT's floating comments: a comment with 2+ likes squeezes out of the comments bar on the left or right,
 * floats up to the top of the screen and lives there for the rest of the sesh (newest 4 show), or longer if pinned.
 * At most 4 at a time, 2 per side. They have a little physics: they rise like bubbles, bump each other
 * (longer comments are heavier and push shorter ones) and settle stacked against the top.
 */
const FLOAT_MINUTES = 180; // "Lives at the top" for the whole sesh (JT 2026-12-27); only the newest 4 show.
const MAX_FLOATERS = 4;

type Floater = { key: string; commentId: number | null; pinId: number | null; username: string; body: string; likes: number; pinned: "sesh" | "forever" | null; since: number };
type Body = { x: number; y: number; vx: number; vy: number; w: number; h: number; side: 0 | 1; born: number };

export default function Floaters({ roomId, hostId, isHost, initialPins }: {
  roomId: string;
  hostId: string;
  isHost: boolean;
  initialPins: PinRow[];
}) {
  const supabase = useMemo(() => createClient(), []);
  const [pins, setPins] = useState<PinRow[]>(initialPins);
  const [floated, setFloated] = useState<{ id: number; username: string; body: string; likes: number; floated_at: string }[]>([]);
  const [now, setNow] = useState(() => Date.now());

  // Load comments that are already floating, then follow changes live.
  useEffect(() => {
    const since = new Date(Date.now() - FLOAT_MINUTES * 60_000).toISOString();
    supabase.from("room_comments").select("id, username, body, likes, floated_at")
      .eq("room_id", roomId).eq("hidden", false).gte("floated_at", since)
      .then(({ data }) => setFloated((data ?? []) as typeof floated));
    const refetchPins = () => supabase.from("room_pins").select("id, comment_id, room_id, username, body, likes, scope, created_at")
      .eq("host_id", hostId).then(({ data }) => setPins((data ?? []) as PinRow[]));
    const ch = supabase
      .channel(`floaters-${roomId}`)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "room_comments", filter: `room_id=eq.${roomId}` }, (p) => {
        const c = p.new as { id: number; username: string; body: string; likes: number; floated_at: string | null; hidden: boolean };
        setFloated((list) => {
          const rest = list.filter((x) => x.id !== c.id);
          return c.floated_at && !c.hidden ? [...rest, { id: c.id, username: c.username, body: c.body, likes: c.likes, floated_at: c.floated_at }] : rest;
        });
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "room_pins" }, () => { refetchPins(); })
      .subscribe();
    const t = setInterval(() => setNow(Date.now()), 15_000);
    return () => { supabase.removeChannel(ch); clearInterval(t); };
  }, [supabase, roomId, hostId]);

  // Pins this room shows: "For the Sesh" pins from this room, and every "Indefinitely" pin.
  const items: Floater[] = useMemo(() => {
    const shownPins = pins.filter((p) => p.scope === "forever" || p.room_id === roomId);
    const pinnedIds = new Set(shownPins.map((p) => p.comment_id));
    const fromPins: Floater[] = shownPins.map((p) => ({
      key: `p${p.id}`, commentId: p.comment_id, pinId: p.id, username: p.username, body: p.body, likes: p.likes,
      pinned: p.scope, since: new Date(p.created_at).getTime(),
    }));
    const fresh: Floater[] = floated
      .filter((c) => !pinnedIds.has(c.id) && now - new Date(c.floated_at).getTime() < FLOAT_MINUTES * 60_000)
      .map((c) => ({ key: `c${c.id}`, commentId: c.id, pinId: null, username: c.username, body: c.body, likes: c.likes, pinned: null, since: new Date(c.floated_at).getTime() }));
    // Pins first, then the newest floaters, 4 in all.
    return [...fromPins.sort((a, b) => a.since - b.since), ...fresh.sort((a, b) => b.since - a.since)].slice(0, MAX_FLOATERS);
  }, [pins, floated, roomId, now]);

  const areaRef = useRef<HTMLDivElement>(null);
  const els = useRef(new Map<string, HTMLDivElement>());
  const bodies = useRef(new Map<string, Body>());
  const raf = useRef(0);

  // Physics loop. Runs only while something is still moving.
  useLayoutEffect(() => {
    const area = areaRef.current;
    if (!area) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const W = () => area.clientWidth;
    const H = () => area.clientHeight;

    // Give each item a side: 2 on the left, 2 on the right.
    const sides = new Map<string, 0 | 1>();
    const count = [0, 0];
    for (const it of items) {
      const old = bodies.current.get(it.key);
      if (old) { sides.set(it.key, old.side); count[old.side]++; }
    }
    for (const it of items) {
      if (sides.has(it.key)) continue;
      const side: 0 | 1 = count[0] <= count[1] ? 0 : 1;
      sides.set(it.key, side);
      count[side]++;
    }
    for (const key of [...bodies.current.keys()]) if (!items.some((i) => i.key === key)) bodies.current.delete(key);
    for (const it of items) {
      const el = els.current.get(it.key);
      if (!el) continue;
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      const side = sides.get(it.key)!;
      const b = bodies.current.get(it.key);
      if (b) { b.w = w; b.h = h; continue; }
      // New: squeeze out of the bottom corner on its side.
      bodies.current.set(it.key, {
        x: side === 0 ? 4 : Math.max(4, W() - w - 4),
        y: reduced ? 0 : H() - h,
        vx: side === 0 ? 40 : -40,
        vy: reduced ? 0 : -60,
        w, h, side, born: performance.now(),
      });
    }

    const place = () => {
      for (const [key, b] of bodies.current) {
        const el = els.current.get(key);
        if (el) el.style.transform = `translate(${b.x.toFixed(1)}px, ${b.y.toFixed(1)}px)`;
      }
    };

    if (reduced) {
      // No motion: stack each side from the top.
      const y = [0, 0];
      for (const it of items) {
        const b = bodies.current.get(it.key);
        if (!b) continue;
        b.x = b.side === 0 ? 4 : Math.max(4, W() - b.w - 4);
        b.y = y[b.side];
        y[b.side] += b.h + 6;
      }
      place();
      return;
    }

    let last = performance.now();
    const step = (t: number) => {
      const dt = Math.min(0.033, (t - last) / 1000);
      last = t;
      const list = [...bodies.current.values()];
      const width = W();
      const height = H();
      let moving = false;
      for (const b of list) {
        const lane = b.side === 0 ? width * 0.22 : width * 0.78;
        const mass = Math.max(1, (b.w * b.h) / 4000);
        // Rise like a bubble, drift toward its side's lane, and slow down (air).
        b.vy += -900 * dt;
        b.vx += ((lane - (b.x + b.w / 2)) * 2.2 * dt) / Math.sqrt(mass);
        b.vx *= 1 - 2.5 * dt;
        b.vy *= 1 - 2.2 * dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        // Walls and the ceiling (just under the title).
        if (b.y + b.h > height) { b.y = height - b.h; b.vy = Math.min(0, b.vy); }
        if (b.y < 0) { b.y = 0; b.vy = -b.vy * 0.25; }
        if (b.x < 2) { b.x = 2; b.vx = Math.abs(b.vx) * 0.3; }
        if (b.x + b.w > width - 2) { b.x = width - 2 - b.w; b.vx = -Math.abs(b.vx) * 0.3; }
      }
      // Bumping: push overlapping clouds apart; heavier (longer) ones move less.
      for (let i = 0; i < list.length; i++) {
        for (let j = i + 1; j < list.length; j++) {
          const a = list[i];
          const c = list[j];
          const ox = Math.min(a.x + a.w, c.x + c.w) - Math.max(a.x, c.x);
          const oy = Math.min(a.y + a.h, c.y + c.h) - Math.max(a.y, c.y);
          if (ox <= 0 || oy <= 0) continue;
          const ma = a.w * a.h;
          const mc = c.w * c.h;
          const fa = mc / (ma + mc);
          const fc = ma / (ma + mc);
          if (oy < ox) {
            // Stack: whoever is lower gets pushed down (they settle "balancing" under each other).
            const dir = a.y < c.y ? -1 : 1;
            a.y += dir * oy * fa;
            c.y -= dir * oy * fc;
            const v = (a.vy * ma + c.vy * mc) / (ma + mc);
            a.vy = v; c.vy = v;
          } else {
            const dir = a.x < c.x ? -1 : 1;
            a.x += dir * ox * fa;
            c.x -= dir * ox * fc;
            const v = (a.vx * ma + c.vx * mc) / (ma + mc);
            a.vx = v * 0.6; c.vx = v * 0.6;
          }
        }
      }
      for (const b of list) {
        if (Math.abs(b.vx) > 2 || Math.abs(b.vy) > 2 || t - b.born < 800) moving = true;
      }
      place();
      if (moving) raf.current = requestAnimationFrame(step);
    };
    cancelAnimationFrame(raf.current);
    raf.current = requestAnimationFrame(step);
    const onResize = () => { cancelAnimationFrame(raf.current); last = performance.now(); raf.current = requestAnimationFrame(step); };
    window.addEventListener("resize", onResize);
    return () => { cancelAnimationFrame(raf.current); window.removeEventListener("resize", onResize); };
  }, [items]);

  if (items.length === 0) return <div ref={areaRef} className="sr-floaters" aria-hidden="true" />;

  return (
    <div ref={areaRef} className="sr-floaters">
      <h3 className="sr-only">Top comments</h3>
      {items.map((it) => (
        <div
          key={it.key}
          ref={(el) => { if (el) els.current.set(it.key, el); else els.current.delete(it.key); }}
          className={`sr-floater${it.pinned ? " pinned" : ""}${it.body.length > 80 ? " long" : ""}`}
        >
          <span className="sr-floater-text">
            {it.pinned ? <span aria-label="pinned">📌 </span> : null}
            <strong>{it.username}<UserHigh username={it.username} />:</strong> {it.body}
          </span>
          <span className="sr-floater-likes" role="img" aria-label={`${it.likes} ${it.likes === 1 ? "like" : "likes"}`}>{it.likes}<JointIcon /></span>
          {isHost ? <PinMenu item={it} /> : null}
        </div>
      ))}
    </div>
  );
}

/** Host's dropdown on a floated comment: Pin to page > For the Sesh / Indefinitely, and Unpin. */
function PinMenu({ item }: { item: Floater }) {
  const [open, setOpen] = useState(false);
  const [err, setErr] = useState("");
  const run = async (how: "sesh" | "forever" | "unpin") => {
    setOpen(false);
    const r = how === "unpin" && item.pinId ? await unpinPin(item.pinId)
      : item.commentId ? await pinComment(item.commentId, how)
      : { error: "This pin can't be changed." };
    if ("error" in r) setErr(r.error);
  };
  return (
    <span className="sr-pin-menu">
      <button type="button" className="sr-pin-arrow" aria-expanded={open} aria-label="Pin options" onClick={() => setOpen(!open)}>▾</button>
      {open ? (
        <ul role="menu" className="sr-menu">
          <li className="sr-menu-label" role="presentation">Pin to page</li>
          <li><button role="menuitem" type="button" onClick={() => run("sesh")}>For the Sesh{item.pinned === "sesh" ? " ✓" : ""}</button></li>
          <li><button role="menuitem" type="button" onClick={() => run("forever")}>Indefinitely{item.pinned === "forever" ? " ✓" : ""}</button></li>
          {item.pinned ? <li><button role="menuitem" type="button" onClick={() => run("unpin")}>Unpin</button></li> : null}
        </ul>
      ) : null}
      {err ? <span className="age-error small" role="alert">{err}</span> : null}
    </span>
  );
}
