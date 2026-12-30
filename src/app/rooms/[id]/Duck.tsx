"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import Sparkles from "@/components/Sparkles";

// The flight is the CSS animation sr-duck-fly in rooms.css: 12 s across in little 8-bit steps, slow
// enough to read the sign (JT 2026-12-30). Fast bonus ducks (4.3 s) show up at random times after
// 5 minutes in the sesh and pay 1 Joint Point.
const SLOW_MS = 12_000;
const FAST_MS = 4_300;
const WELCOME_MS = 12_000;
const BONUS_AFTER_MS = 5 * 60_000;
const bonusGap = () => (4 + Math.random() * 5) * 60_000; // every 4 to 9 minutes
// The wing swings down for a moment at these points (share of the flight), JT:
// slow ducks flap 4 times, the 4th as they leave the room; the fast one flaps twice.
const SLOW_FLAPS = [0.2, 0.4, 0.6]; // + a 4th worked out from the room's width (see exitShare)
const FAST_FLAPS = [0.29, 0.65];
const FLAP_MS = 320;
// JT: a welcome duck 10 seconds in, then ducks at 3, 10, 15, 25 and 35 minutes.
type Speed = "slow" | "fast" | "welcome";
const DUCKS: { which: number; sec: number; points: number; speed: Speed }[] = [
  { which: 0, sec: 10, points: 5, speed: "welcome" },
  { which: 1, sec: 3 * 60, points: 5, speed: "slow" },
  { which: 2, sec: 10 * 60, points: 5, speed: "slow" },
  { which: 3, sec: 15 * 60, points: 12, speed: "slow" },
  { which: 4, sec: 25 * 60, points: 15, speed: "slow" },
  { which: 5, sec: 35 * 60, points: 15, speed: "slow" },
];
const FLIGHT_MS: Record<Speed, number> = { slow: SLOW_MS, fast: FAST_MS, welcome: WELCOME_MS };

/**
 * When (as a share of the flight) the duck's body reaches the far edge of the room, so the last
 * flap happens right as it leaves. The flight runs from 320px outside one edge to 20px past the other.
 */
function exitShare(btn: HTMLButtonElement | null, rtl: boolean) {
  const stage = btn?.offsetParent as HTMLElement | null;
  const bird = btn?.querySelector("img");
  if (!btn || !stage || !bird) return 0.8;
  const w = stage.clientWidth;
  const fromLeft = bird.offsetLeft + bird.offsetWidth / 2;
  const lead = rtl ? fromLeft : btn.offsetWidth - fromLeft; // body's distance from the button's front
  const share = (w - (btn.offsetWidth - lead) + 320) / (w + 340);
  return Math.min(0.95, Math.max(0.65, share));
}

type Flight = { which: number; points: number; top: number; rtl: boolean; speed: Speed; bonus?: boolean };

/**
 * JT's Joint Points ducks: a tiny pixel duck flies across the room with a "N Joint Points!!!" banner
 * 10 seconds in (the welcome duck) and at 3, 10, 15, 25 and 35 minutes. Click it (it waits while you hover) for sparkles and the points.
 * It flies through the middle of the room at a different height and direction each time, never
 * along the very top or bottom.
 */
export default function Duck({ roomId, startedAt, onNotice }: {
  roomId: string;
  startedAt: string;
  onNotice: (s: string) => void;
}) {
  const supabase = useMemo(() => createClient(), []);
  const [flight, setFlight] = useState<Flight | null>(null);
  const [caught, setCaught] = useState<null | { x: number; y: number; rtl: boolean; key: number }>(null);
  const [flap, setFlap] = useState(false);
  const duckRef = useRef<HTMLButtonElement>(null);

  // Line up the ducks still to come (skipping ones already caught or already flown by).
  useEffect(() => {
    let cancelled = false;
    const timers: ReturnType<typeof setTimeout>[] = [];
    supabase.rpc("my_room_ducks", { room: roomId }).then(({ data }) => {
      if (cancelled) return;
      const got = new Set((data as number[] | null) ?? []);
      const start = new Date(startedAt).getTime();
      for (const d of DUCKS) {
        const wait = start + d.sec * 1000 - Date.now();
        if (got.has(d.which) || wait < -5_000) continue;
        timers.push(setTimeout(() => setFlight({
          which: d.which,
          points: d.points,
          top: 24 + Math.floor(Math.random() * 38), // 24-62% down: never the very top or bottom
          rtl: Math.random() < 0.5,
          speed: d.speed,
        }), Math.max(0, wait)));
      }
    });
    return () => { cancelled = true; timers.forEach(clearTimeout); };
  }, [supabase, roomId, startedAt]);

  // Fast bonus ducks: random times, starting 5 minutes after you came in (JT 2026-12-30).
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const next = (wait: number) => {
      t = setTimeout(() => {
        // Never on top of a regular duck: try again in a bit.
        setFlight((cur) => cur ?? {
          which: -1, points: 1, top: 24 + Math.floor(Math.random() * 38), rtl: Math.random() < 0.5, speed: "fast", bonus: true,
        });
        next(bonusGap());
      }, wait);
    };
    next(BONUS_AFTER_MS + Math.random() * 3 * 60_000);
    return () => clearTimeout(t);
  }, [roomId]);

  // Two flaps on the way across; it's gone once it crosses the screen.
  useEffect(() => {
    if (!flight) return;
    const ms = FLIGHT_MS[flight.speed];
    const flaps = flight.speed === "fast" ? FAST_FLAPS : [...SLOW_FLAPS, exitShare(duckRef.current, flight.rtl)];
    const timers = flaps.flatMap((share) => [
      setTimeout(() => setFlap(true), share * ms),
      setTimeout(() => setFlap(false), share * ms + FLAP_MS),
    ]);
    // Safety net (and the reduced-motion version, which doesn't fly): gone after 20 seconds.
    timers.push(setTimeout(() => setFlight(null), 20_000));
    return () => timers.forEach(clearTimeout);
  }, [flight]);

  const catchIt = async () => {
    if (!flight) return;
    const f = flight;
    const bird = duckRef.current?.querySelector("img");
    const stage = duckRef.current?.offsetParent as HTMLElement | null;
    if (bird && stage) {
      // Sparkles burst right where the duck's body is, and keep drifting its way for a moment.
      const a = bird.getBoundingClientRect();
      const s = stage.getBoundingClientRect();
      setCaught({ x: a.left - s.left + a.width / 2, y: a.top - s.top + a.height / 2, rtl: f.rtl, key: Date.now() });
    }
    setFlight(null);
    setFlap(false);
    setTimeout(() => setCaught(null), 1300);
    const { data, error } = f.bonus
      ? await supabase.rpc("catch_bonus_duck", { room: roomId })
      : await supabase.rpc("catch_room_duck", { room: roomId, which: f.which });
    if (error) return onNotice("The duck got away. Catch the next one!");
    const msg: Record<string, string> = {
      caught: f.bonus ? "🦆 Speedy duck! +1 Joint Point!" : `🦆 +${f.points} Joint Points!!!`,
      wait: "Nice catch! Speedy ducks pay once every 3 minutes.",
      already: "You already caught this duck.",
      alone: "Ducks pay out when at least 2 people are in the sesh. Invite a friend!",
      daily_limit: f.bonus ? "Nice catch! That's today's 10 speedy ducks." : "Nice catch! You've hit today's limit of 15 ducks, so no points this time.",
      welcome_used: "Nice catch! The welcome duck pays once a day. More ducks are on the way.",
      too_soon: "The duck got away. Catch the next one!",
      gone: "This sesh is over.",
    };
    onNotice(msg[String(data)] ?? "Nice catch!");
  };

  return (
    <>
      {flight ? (
        <button
          key={flight.bonus ? `bonus-${flight.top}-${flight.rtl}` : flight.which}
          ref={duckRef}
          type="button"
          className={`sr-duck${flight.rtl ? " rtl" : ""}${flight.speed !== "slow" ? ` ${flight.speed}` : ""}`}
          style={{ top: `${flight.top}%` }}
          onClick={catchIt}
          onAnimationEnd={(e) => { if (e.animationName === "sr-duck-fly" || e.animationName === "sr-duck-fly-rtl") setFlight(null); }}
          aria-label={`Catch the duck for ${flight.points} Joint Point${flight.points === 1 ? "" : "s"}`}
        >
          <span className="sr-duck-banner" aria-hidden="true">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/rooms/joint.svg" alt="" width={44} height={18} className="sr-duck-joint" />
            {flight.points === 1 ? "1 Joint Point!" : `${flight.points} Joint Points!!!`}
          </span>
          <span className="sr-duck-rope" aria-hidden="true" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={flap ? "/rooms/duck-down.svg" : "/rooms/duck-up.svg"} alt="" width={66} height={57} />
        </button>
      ) : null}
      {caught ? <Sparkles key={caught.key} x={caught.x} y={caught.y} drift={caught.rtl ? -70 : 70} /> : null}
    </>
  );
}
