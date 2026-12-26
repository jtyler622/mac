"use client";

import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { HIGH_LEVELS, highLabel } from "@/lib/high";
import FluffyCloud from "./FluffyCloud";
import Joint from "./Joint";

type Mode = "pick" | "share" | "done";

/**
 * "How High Are You?" (420 Hub doc, JT 2026-12-26), on the signed-in Feed.
 * Pick 1 to 4 joints, then choose whether to Share it. Shared = it shows next to your
 * username (feed, posts, comments, Sesh Rooms) for 24 hours; not shared = only you see it.
 * Once picked, the cloud shrinks to "So High, I'm: <pick>". Tap it to change.
 */
export default function HowHighCloud() {
  const [level, setLevel] = useState<number | null>(null);
  const [shared, setShared] = useState(false);
  const [mode, setMode] = useState<Mode>("pick");
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const focusAfter = useRef<string | null>(null);
  const box = useRef<HTMLElement>(null);

  useEffect(() => {
    let live = true;
    void (async () => {
      const { data } = await createClient().rpc("my_high");
      if (!live) return;
      const row = ((data ?? []) as { level: number; shared: boolean }[])[0];
      if (row) {
        setLevel(row.level);
        setShared(row.shared);
        setMode("done");
      }
      setLoaded(true);
    })();
    return () => {
      live = false;
    };
  }, []);

  // Keep keyboard focus inside the cloud when it changes shape.
  useEffect(() => {
    const sel = focusAfter.current;
    if (!sel) return;
    focusAfter.current = null;
    box.current?.querySelector<HTMLElement>(sel)?.focus();
  }, [mode]);

  async function save(next: number | null, share: boolean | null) {
    setBusy(true);
    setError(null);
    const { error: err } = await createClient().rpc("set_my_high", { new_level: next, share });
    setBusy(false);
    if (err) setError(`Couldn't save that. (${err.message})`);
    return !err;
  }

  async function pick(next: number) {
    if (next === level) {
      // Tapping your current pick again clears it.
      if (await save(null, null)) {
        setLevel(null);
        setShared(false);
      }
      return;
    }
    if (await save(next, null)) {
      setLevel(next);
      focusAfter.current = ".how-high-share-yes";
      setMode("share");
    }
  }

  async function share(yes: boolean) {
    if (level === null) return;
    if (await save(level, yes)) {
      setShared(yes);
      focusAfter.current = ".how-high-done";
      setMode("done");
    }
  }

  function edit() {
    focusAfter.current = ".how-high-pick.picked, .how-high-pick";
    setMode("pick");
  }

  if (!loaded) return null;
  const label = highLabel(level);

  if (mode === "done" && level !== null) {
    return (
      <section ref={box} className="how-high how-high-small" aria-label="How High Are You?">
        <FluffyCloud className="how-high-shape" width={360} height={110} seed={3} />
        <button type="button" className="how-high-done how-high-body" onClick={edit} aria-label={`So high, I'm: ${label}. ${shared ? "Shared next to your name" : "Only you can see this"}. Change`}>
          <span className="how-high-so">So High, I&apos;m: <strong>{label}</strong></span>
          <span className="how-high-note">{shared ? "Shared next to your name" : "Only you can see this"} · tap to change</span>
        </button>
      </section>
    );
  }

  return (
    <section ref={box} className="how-high" aria-labelledby="how-high-title">
      <FluffyCloud className="how-high-shape" width={420} height={160} />
      <div className="how-high-body">
        {mode === "share" && level !== null ? (
          <>
            <h2 id="how-high-title" className="how-high-title">Share &quot;{label}&quot; next to your username?</h2>
            <div className="how-high-share">
              <button type="button" className="how-high-share-yes button-primary" disabled={busy} onClick={() => share(true)}>Share</button>
              <button type="button" className="how-high-share-no" disabled={busy} onClick={() => share(false)}>No, just me</button>
            </div>
            <p className="how-high-note" aria-live="polite">{error ?? "Shows on your posts, comments and live seshes."}</p>
          </>
        ) : (
          <>
            <h2 id="how-high-title" className="how-high-title">How High Are You?</h2>
            <div className="how-high-joints" role="radiogroup" aria-labelledby="how-high-title">
              {HIGH_LEVELS.map((h) => {
                const on = level !== null && h.level <= level;
                const picked = level === h.level;
                return (
                  <button
                    key={h.level}
                    type="button"
                    role="radio"
                    aria-checked={picked}
                    className={`how-high-pick${on ? " on" : ""}${picked ? " picked" : ""}`}
                    disabled={busy}
                    onClick={() => pick(h.level)}
                    title={picked ? "Tap again to clear" : undefined}
                  >
                    <span className="how-high-icons" aria-hidden="true">
                      {Array.from({ length: h.level }, (_, i) => <Joint key={i} lit={on} size={h.level > 2 ? 24 : 30} />)}
                    </span>
                    <span className="how-high-label">{h.label}</span>
                  </button>
                );
              })}
            </div>
            <p className="how-high-note" aria-live="polite">
              {error ?? (level !== null ? "Tap your pick again to clear it." : "Optional. Resets every 24 hours.")}
            </p>
          </>
        )}
      </div>
    </section>
  );
}
