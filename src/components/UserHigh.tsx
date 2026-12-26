"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import HighBadge from "./HighBadge";

/*
 * Shows someone's shared "How High Are You?" pick next to their username, by username.
 * Every <UserHigh> on a page is gathered into one database call (high_levels_for).
 * Use it on posts, comments and Sesh Rooms: <UserHigh username="coolguy420" />.
 */
const cache = new Map<string, Promise<number | null>>();
let waiting: { name: string; done: (level: number | null) => void }[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;

function flush() {
  const batch = waiting;
  waiting = [];
  timer = null;
  void (async () => {
    const names = [...new Set(batch.map((b) => b.name))];
    const { data } = await createClient().rpc("high_levels_for", { names });
    const found = new Map(((data ?? []) as { username: string; level: number }[]).map((r) => [r.username.toLowerCase(), r.level]));
    for (const b of batch) b.done(found.get(b.name) ?? null);
  })();
}

function levelFor(username: string) {
  const name = username.toLowerCase();
  let p = cache.get(name);
  if (!p) {
    p = new Promise((done) => {
      waiting.push({ name, done });
      timer ??= setTimeout(flush, 30);
    });
    cache.set(name, p);
    // Picks change and expire, so forget them after a minute.
    setTimeout(() => cache.delete(name), 60_000);
  }
  return p;
}

export default function UserHigh({ username }: { username: string }) {
  const [level, setLevel] = useState<number | null>(null);
  useEffect(() => {
    let live = true;
    void levelFor(username).then((l) => live && setLevel(l));
    return () => {
      live = false;
    };
  }, [username]);
  return <HighBadge level={level} />;
}
