"use client";

import { useRef, useState, useTransition } from "react";
import Link from "next/link";
import { terpeneTheme } from "@/lib/colors";
import { terpeneHref } from "@/lib/terpenes";
import { feelWord, MAX_GOALS, type TerpeneMatch } from "@/lib/terpene-profile";
import { saveFeelings } from "./feeling-actions";
import "./terpene-profile.css";

type Effect = { id: number; name: string };
export type OtherTerpene = { id: number; name: string; color: string | null; effects: string[] };

/**
 * "My Terpene Profile" at the top of the Strain Journal, version 2 (JT, 2026-12-26): the
 * terpenes that fit someone's feelings side by side, each with its effects below in the same
 * color from JT's list. Their own picks are filled in and have a ✓, so color never stands
 * alone. It stays small; what their logs say opens on a tap.
 */
export default function TerpeneProfile({
  goals,
  fromLogs,
  matches,
  others,
  effects,
}: {
  goals: string[];
  /** true when the feelings come from their top-rated strains instead of their own picks. */
  fromLogs: boolean;
  matches: TerpeneMatch[];
  /** Terpenes on their profile that don't match these feelings. */
  others: OtherTerpene[];
  effects: Effect[];
}) {
  const [editing, setEditing] = useState(false);
  const [picked, setPicked] = useState<string[]>(goals);
  const [error, setError] = useState<string | null>(null);
  const [saving, startSaving] = useTransition();
  const title = useRef<HTMLHeadingElement>(null);
  const [details, setDetails] = useState(false);
  // With no feelings picked yet, show the terpenes already on their profile.
  const row = matches.length > 0
    ? matches
    : goals.length === 0 ? others.slice(0, 3).map((t) => ({ id: t.id, name: t.name, color: t.color, hits: [], others: t.effects })) : [];
  const rest = others.filter((t) => !row.some((r) => r.id === t.id));

  /** Swaps between the picker and the answer; the button just used disappears, so focus goes to the title. */
  function show(picker: boolean) {
    setEditing(picker);
    title.current?.focus({ preventScroll: true });
  }

  function open() {
    setPicked(goals);
    setError(null);
    show(true);
  }

  function toggle(name: string) {
    setPicked((p) => (p.includes(name) ? p.filter((x) => x !== name) : p.length < MAX_GOALS ? [...p, name] : p));
  }

  function save() {
    setError(null);
    startSaving(async () => {
      const ids = picked.flatMap((name) => effects.find((e) => e.name === name)?.id ?? []);
      const result = await saveFeelings(ids).catch(() => ({ error: "We couldn't save your feelings. Please try again." }));
      if (result.error) setError(result.error);
      else show(false);
    });
  }

  return (
    <section className="my-terps" aria-labelledby="my-terps-title">
      <h2 id="my-terps-title" ref={title} tabIndex={-1}>My Terpene Profile</h2>

      {editing ? (
        <div className="my-terps-pick">
          <p id="my-terps-ask">How do you want to feel? Pick up to {MAX_GOALS}.</p>
          <div className="chips" role="group" aria-labelledby="my-terps-ask">
            {effects.map((e) => {
              const on = picked.includes(e.name);
              return (
                <button
                  key={e.id}
                  type="button"
                  className={`chip cloud-chip ${on ? "selected" : ""}`}
                  aria-pressed={on}
                  disabled={saving || (!on && picked.length >= MAX_GOALS)}
                  onClick={() => toggle(e.name)}
                >
                  {on && <span aria-hidden="true">✓ </span>}
                  {e.name}
                </button>
              );
            })}
          </div>
          {error && <p className="form-error" role="alert">{error}</p>}
          <div className="my-terps-buttons">
            <button type="button" className="button-primary" disabled={saving || picked.length === 0} onClick={save}>
              {saving ? "Saving…" : "Show my terpenes"}
            </button>
            <button type="button" className="link-button" disabled={saving} onClick={() => show(false)}>Cancel</button>
          </div>
        </div>
      ) : (
        <>
          {row.length > 0 ? (
            <>
              <p className="my-terps-answer">What each terpene may help you feel</p>
              <ul className="my-terps-row">
                {row.map((t) => (
                  <li key={t.id} style={terpeneTheme(t.color) as React.CSSProperties}>
                    <h3><Link href={terpeneHref(t.name)}>{t.name}</Link></h3>
                    <ul>
                      {t.hits.map((h) => (
                        <li key={h.feeling} className="hit">
                          <span aria-hidden="true">✓ </span>{h.feeling}{!h.known && " (your logs)"}
                          <span className="sr-only"> (one of your picks)</span>
                        </li>
                      ))}
                      {t.others.map((o) => <li key={o}>{o}</li>)}
                    </ul>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="my-terps-answer">
              {goals.length === 0
                ? "Find the terpenes that fit how you like to feel."
                : `No terpene is known for feeling ${goals.map(feelWord).join(" or ")} yet. Keep logging and your journal will find it.`}
            </p>
          )}
          <p className="my-terps-links">
            <button type="button" className="link-button" onClick={open}>{goals.length === 0 ? "Pick my feelings" : "Change feelings"}</button>
            {(row.length > 0 || rest.length > 0) && (
              <button type="button" className="link-button" aria-expanded={details} aria-controls="my-terps-details" onClick={() => setDetails(!details)}>
                {details ? "Less" : "More"} <span aria-hidden="true">{details ? "▴" : "▾"}</span>
              </button>
            )}
          </p>

          <div id="my-terps-details" className="my-terps-details" hidden={!details}>
            {fromLogs && goals.length > 0 && <p>Based on your top-rated strains.</p>}
            {matches.length > 0 && (
              <>
                <h3>In your journal</h3>
                <ul>
                  {matches.map((m) => (
                    <li key={m.id}>
                      <strong>{m.name}:</strong>{" "}
                      {m.logs === 0
                        ? "not logged yet"
                        : `${m.felt.length > 0 ? m.felt.map((f) => `${feelWord(f.feeling)} ${f.count}×`).join(", ") : "not these feelings yet"} in ${m.logs} ${m.logs === 1 ? "log" : "logs"}`}
                    </li>
                  ))}
                </ul>
              </>
            )}
            {rest.length > 0 && (
              <>
                <h3>Also on your profile</h3>
                <ul>
                  {rest.map((t) => (
                    <li key={t.id}><Link href={terpeneHref(t.name)}>{t.name}</Link>: {t.effects.join(", ")}</li>
                  ))}
                </ul>
              </>
            )}
            <p className="muted">
              Everyone&apos;s body is different, and this isn&apos;t medical advice. <Link href="/terpenes">See all terpenes</Link>
            </p>
          </div>
        </>
      )}
    </section>
  );
}
