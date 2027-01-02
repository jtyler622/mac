"use client";

import { useEffect, useRef, useState } from "react";
import { useParticipants } from "@livekit/components-react";
import { Party, STEPS, TALL, WIDE } from "@/components/buddy/party";
import { buddyNamed, useBuddyHidden, useBuddyStay } from "@/components/buddy/settings";

const FIRST_MS = 6000; // after the second person comes in
const AGAIN_MS = 3 * 60_000;

/**
 * Two people in a sesh, and one has the mountain while the other has Dougy: their buddies play together (JT,
 * 2027-01-01). Hide and Stay put turn it off for the person who chose them.
 */
export default function SeshBuddies() {
  const people = useParticipants();
  const hidden = useBuddyHidden();
  const stay = useBuddyStay();
  const buddies = people.map((p) => {
    try {
      return buddyNamed((JSON.parse(p.metadata || "{}") as { buddy?: string | null }).buddy);
    } catch {
      return "dougy";
    }
  });
  const together = people.length === 2 && buddies.includes("mountain") && buddies.includes("dougy");
  return together && hidden === false && stay === false ? <BuddyShow /> : null;
}

/** The show itself: about 25 seconds, and again every few minutes. */
export function BuddyShow() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [on, setOn] = useState(false);

  useEffect(() => {
    if (on) return;
    const timer = setTimeout(() => setOn(true), canvas.current?.dataset.played ? AGAIN_MS : FIRST_MS);
    return () => clearTimeout(timer);
  }, [on]);

  useEffect(() => {
    const g = canvas.current?.getContext("2d");
    if (!on || !g) return;
    canvas.current!.dataset.played = "1";
    const party = new Party(g);
    const timer = setInterval(() => {
      if (!document.hidden && !party.step()) setOn(false);
    }, 1000 / STEPS);
    return () => clearInterval(timer);
  }, [on]);

  return <canvas ref={canvas} className="sr-buddies" width={WIDE} height={TALL} hidden={!on} aria-hidden="true" />;
}
