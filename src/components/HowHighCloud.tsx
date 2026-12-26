"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { HIGH_LEVELS } from "@/lib/high";
import FluffyCloud from "./FluffyCloud";
import Joint from "./Joint";

/**
 * "How High Are You?" (420 Hub doc, JT 2026-12-26): a small oval cloud on the page people
 * land on after signing in. Pick 1 to 4 joints; they light up and your level shows next to
 * your username for 24 hours. Tap again to change it, or tap the same one to clear it.
 */
export default function HowHighCloud() {
  const [level, setLevel] = useState<number | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    const supabase = createClient();
    void (async () => {
      const { data: auth } = await supabase.auth.getClaims();
      const me = auth?.claims?.sub as string | undefined;
      if (!me) return;
      const { data } = await supabase.rpc("high_level_of", { uid: me });
      if (!live) return;
      setLevel(typeof data === "number" ? data : null);
      setLoaded(true);
    })();
    return () => {
      live = false;
    };
  }, []);

  async function pick(next: number) {
    const value = next === level ? null : next;
    const before = level;
    setLevel(value);
    setBusy(true);
    setError(null);
    const { error: err } = await createClient().rpc("set_my_high", { new_level: value });
    setBusy(false);
    if (err) {
      setLevel(before);
      setError(`Couldn't save that. (${err.message})`);
    }
  }

  const current = HIGH_LEVELS.find((h) => h.level === level);

  return (
    <section className="how-high" aria-labelledby="how-high-title">
      <FluffyCloud className="how-high-shape" width={420} height={160} />
      <div className="how-high-body">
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
                disabled={busy || !loaded}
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
          {error ?? (current ? `Showing "${current.label}" next to your name for 24 hours. Tap to change.` : "Optional. Shows next to your name for 24 hours.")}
        </p>
      </div>
    </section>
  );
}
