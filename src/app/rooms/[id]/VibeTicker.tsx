"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

/**
 * JT's good-vibes messages (2026-12-19): every 10 minutes one scrolls across the top of the room,
 * under the title and topic, then leaves. Shuffled so they don't repeat until all have shown.
 */
const MESSAGES: { text: string; href?: string; linkText?: string }[] = [
  { text: "Remember to drink water!" },
  { text: "If you feel anxious or too high, ", linkText: "click here to try a guided breathing break", href: "/breathe" },
  { text: "Remember: you are loved, friend" },
  { text: "Try taking some big, deep breaths before and after you smoke, to help your mental, or just to practice breathwork!" },
  { text: "We are where we're meant to be" },
  { text: "You have the ability to make the rest of your day a good one" },
  { text: "Your perception is your reality. Why not make it positive?" },
  { text: "Humans are 60% water. Be sure to hydrate, we are literally made for it" },
  { text: "Have a great day!" },
  { text: "You look amazing" },
  { text: "When it comes to a sesh, we say: the more the merrier!" },
  { text: "Peace and love" },
  { text: "Thanks for being you" },
  { text: "You pass the vibe check" },
  { text: "Drink more water" },
  { text: "How'd you get so rad?" },
  { text: "New smoker? Try out an indica!" },
];
const EVERY_MS = 10 * 60_000;
const FIRST_MS = 60_000; // the first one shows a minute after you arrive
const SHOW_MS = 18_000;  // how long one takes to scroll across

const shuffled = () => {
  const order = MESSAGES.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
};

export default function VibeTicker() {
  const [current, setCurrent] = useState<number | null>(null);

  useEffect(() => {
    let order = shuffled();
    let hide: ReturnType<typeof setTimeout> | undefined;
    const show = () => {
      if (order.length === 0) order = shuffled();
      setCurrent(order.shift()!);
      hide = setTimeout(() => setCurrent(null), SHOW_MS);
    };
    const first = setTimeout(show, FIRST_MS);
    const every = setInterval(show, EVERY_MS);
    return () => { clearTimeout(first); clearInterval(every); if (hide) clearTimeout(hide); };
  }, []);

  if (current === null) return <div className="sr-vibes" aria-hidden="true" />;
  const m = MESSAGES[current];
  return (
    <div className="sr-vibes" role="status">
      <p key={current} className="sr-vibe">
        <span aria-hidden="true">☁️ </span>
        {m.text}
        {m.href ? <Link href={m.href} target="_blank">{m.linkText}</Link> : null}
        <span aria-hidden="true"> ☁️</span>
      </p>
    </div>
  );
}
