"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import Sparkles from "./Sparkles";

// The flight is the CSS animation sr-duck-fly in rooms.css: 7.8 s across in little 8-bit steps,
// except the 35-minute duck, which is fast (4.3 s) (JT).
const SLOW_MS = 7_800;
const FAST_MS = 4_300;
// The wing swings down just twice per crossing (JT), for a moment each time.
const FLAPS = [0.29, 0.65]; // as a share of the flight
const FLAP_MS = 320;
// JT: ducks at 5, 10, 15, 25 and 35 minutes, worth 5, 5, 12, 15 and 15 Joint Points.
const DUCKS = [
  { which: 1, min: 5, points: 5 },
  { which: 2, min: 10, points: 5 },
  { which: 3, min: 15, points: 12 },
  { which: 4, min: 25, points: 15 },
  { which: 5, min: 35, points: 15, fast: true },
];

type Flight = { which: number; points: number; top: number; rtl: boolean; fast: boolean };

/**
 * JT's Joint Points ducks: a tiny pixel duck flies across the room with a "N Joint Points!!!" banner
 * at 5, 10, 15, 25 and 35 minutes. Click it (it waits while you hover) for sparkles and the points.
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
        const wait = start + d.min * 60_000 - Date.now();
        if (got.has(d.which) || wait < -20_000) continue;
        timers.push(setTimeout(() => setFlight({
          which: d.which,
          points: d.points,
          top: 24 + Math.floor(Math.random() * 38), // 24-62% down: never the very top or bottom
          rtl: Math.random() < 0.5,
          fast: Boolean(d.fast),
        }), Math.max(0, wait)));
      }
    });
    return () => { cancelled = true; timers.forEach(clearTimeout); };
  }, [supabase, roomId, startedAt]);

  // Two flaps on the way across; it's gone once it crosses the screen.
  useEffect(() => {
    if (!flight) return;
    const ms = flight.fast ? FAST_MS : SLOW_MS;
    const timers = FLAPS.flatMap((share) => [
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
    const { data, error } = await supabase.rpc("catch_room_duck", { room: roomId, which: f.which });
    if (error) return onNotice("The duck got away. Catch the next one!");
    const msg: Record<string, string> = {
      caught: `🦆 +${f.points} Joint Points!!!`,
      already: "You already caught this duck.",
      alone: "Ducks pay out when at least 2 people are in the sesh. Invite a friend!",
      daily_limit: "Nice catch! You've hit today's limit of 15 ducks, so no points this time.",
      too_soon: "The duck got away. Catch the next one!",
      gone: "This sesh is over.",
    };
    onNotice(msg[String(data)] ?? "Nice catch!");
  };

  return (
    <>
      {flight ? (
        <button
          key={flight.which}
          ref={duckRef}
          type="button"
          className={`sr-duck${flight.rtl ? " rtl" : ""}${flight.fast ? " fast" : ""}`}
          style={{ top: `${flight.top}%` }}
          onClick={catchIt}
          onAnimationEnd={(e) => { if (e.animationName === "sr-duck-fly" || e.animationName === "sr-duck-fly-rtl") setFlight(null); }}
          aria-label={`Catch the duck for ${flight.points} Joint Points`}
        >
          <span className="sr-duck-banner" aria-hidden="true">{flight.points} Joint Points!!!</span>
          <span className="sr-duck-rope" aria-hidden="true" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={flap ? "/rooms/duck-down.svg" : "/rooms/duck-up.svg"} alt="" width={66} height={57} />
        </button>
      ) : null}
      {caught ? <Sparkles key={caught.key} x={caught.x} y={caught.y} drift={caught.rtl ? -70 : 70} /> : null}
    </>
  );
}
