"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";

const FIVE_MIN = 5 * 60 * 1000;
const FLIGHT_MS = 4_300; // JT: about 4.3 seconds across
// The wing swings down just twice per crossing (JT), for a moment each time.
const FLAPS = [1_250, 2_800];
const FLAP_MS = 260;

/**
 * JT's Joint Points duck: 5 minutes into a sesh (or 5 minutes after you join, if you came late),
 * a tiny pixel duck flies across the room with a "5 Joint Points!!!" banner. Click it for sparkles
 * and 5 Joint Points. Once per sesh (the server also caps it at 3 a day).
 */
export default function Duck({ roomId, startedAt, onNotice }: {
  roomId: string;
  startedAt: string;
  onNotice: (s: string) => void;
}) {
  const supabase = useMemo(() => createClient(), []);
  const [flying, setFlying] = useState(false);
  const [caught, setCaught] = useState<null | { x: number; y: number }>(null);
  const [flap, setFlap] = useState(false);
  const duckRef = useRef<HTMLButtonElement>(null);
  const [top, setTop] = useState(30); // % from the top of the stage, picked when it takes off

  // When should it fly? 5 min after the sesh started, or 5 min after joining if that's later.
  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    supabase.rpc("my_room_duck", { room: roomId }).then(({ data }) => {
      if (cancelled || data === true) return;
      const fiveIn = new Date(startedAt).getTime() + FIVE_MIN;
      const due = Date.now() < fiveIn ? fiveIn : Date.now() + FIVE_MIN; // came late: 5 min after joining
      timer = setTimeout(() => {
        setTop(18 + Math.floor(Math.random() * 40));
        setFlying(true);
      }, Math.max(0, due - Date.now()));
    });
    return () => { cancelled = true; if (timer) clearTimeout(timer); };
  }, [supabase, roomId, startedAt]);

  // Two flaps on the way across; it's gone once it crosses the screen.
  useEffect(() => {
    if (!flying) return;
    const timers = FLAPS.flatMap((at) => [
      setTimeout(() => setFlap(true), at),
      setTimeout(() => setFlap(false), at + FLAP_MS),
    ]);
    timers.push(setTimeout(() => { setFlying(false); setFlap(false); }, FLIGHT_MS));
    return () => timers.forEach(clearTimeout);
  }, [flying]);

  const catchIt = async () => {
    const el = duckRef.current;
    const bird = el?.querySelector("img");
    const stage = el?.offsetParent as HTMLElement | null;
    if (bird && stage) {
      // Sparkles burst right where the duck's body is, and keep drifting its way for a moment.
      const a = bird.getBoundingClientRect();
      const s = stage.getBoundingClientRect();
      setCaught({ x: a.left - s.left + a.width / 2, y: a.top - s.top + a.height / 2 });
    }
    setFlying(false);
    setTimeout(() => setCaught(null), 1300);
    const { data, error } = await supabase.rpc("catch_room_duck", { room: roomId });
    if (error) return onNotice("The duck got away. Try again next sesh!");
    const msg: Record<string, string> = {
      caught: "🦆 +5 Joint Points!!!",
      already: "You already caught this sesh's duck.",
      daily_limit: "Nice catch! You've hit today's limit of 3 ducks, so no points this time.",
      too_soon: "The duck got away. Try again next sesh!",
      gone: "This sesh is over.",
    };
    onNotice(msg[String(data)] ?? "Nice catch!");
  };

  return (
    <>
      {flying ? (
        <button
          ref={duckRef}
          type="button"
          className="sr-duck"
          style={{ top: `${top}%` }}
          onClick={catchIt}
          aria-label="Catch the duck for 5 Joint Points"
        >
          <span className="sr-duck-banner" aria-hidden="true">5 Joint Points!!!</span>
          <span className="sr-duck-rope" aria-hidden="true" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={flap ? "/rooms/duck-down.svg" : "/rooms/duck-up.svg"} alt="" width={66} height={57} />
        </button>
      ) : null}
      {caught ? (
        <span className="sr-sparkles" style={{ left: caught.x, top: caught.y }} aria-hidden="true">
          {[0, 1, 2, 3, 4, 5, 6].map((i) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={i} src="/rooms/sparkle.svg" alt="" className={`sr-sparkle s${i}`} />
          ))}
        </span>
      ) : null}
    </>
  );
}
