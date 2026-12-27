"use client";

import { Fragment, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { terpeneTheme } from "@/lib/colors";
import { terpeneHref } from "@/lib/terpenes";
import { feelWord, MAX_GOALS, type TerpeneMatch } from "@/lib/terpene-profile";
import { saveFeelings } from "./feeling-actions";
import "./terpene-profile.css";

type Effect = { id: number; name: string };
export type OtherTerpene = { id: number; name: string; color: string | null; effects: string[] };

/** "a", "a and b", "a, b and c", with each part drawn by `render`. */
function Sentence<T>({ items, render }: { items: T[]; render: (item: T) => React.ReactNode }) {
  return items.map((item, i) => (
    <Fragment key={i}>
      {i > 0 && (i === items.length - 1 ? " and " : ", ")}
      {render(item)}
    </Fragment>
  ));
}

/**
 * "My Terpene Profile" at the top of the Strain Journal (JT, 2026-12-26): the feelings
 * someone is after, and the terpenes that may get them there. Each terpene keeps its color
 * from JT's list everywhere here; matching feelings also have a ✓, so color never stands alone.
 * It stays small (JT, 2026-12-26): one line to read, and the reasons open on a tap.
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
          <p className="my-terps-answer">
            {goals.length === 0 ? (
              "Find the terpenes that fit how you like to feel."
            ) : (
              <>
                To feel <Sentence items={goals} render={(g) => <strong>{feelWord(g)}</strong>} />
                {matches.length > 0 ? (
                  <>, look for <Sentence items={matches} render={(m) => <strong className="my-terps-name" style={terpeneTheme(m.color) as React.CSSProperties}>{m.name}</strong>} /></>
                ) : (
                  <>, keep logging. No terpene is known for that yet, so your journal will find it.</>
                )}
              </>
            )}
          </p>
          <p className="my-terps-links">
            {(matches.length > 0 || others.length > 0) && (
              <button type="button" className="link-button" aria-expanded={details} aria-controls="my-terps-details" onClick={() => setDetails(!details)}>
                {details ? "Hide effects" : "See effects"} <span aria-hidden="true">{details ? "▴" : "▾"}</span>
              </button>
            )}
            <button type="button" className="link-button" onClick={open}>{goals.length === 0 ? "Pick my feelings" : "Change feelings"}</button>
          </p>

          <div id="my-terps-details" hidden={!details}>
            {fromLogs && goals.length > 0 && <p className="small">Based on your top-rated strains.</p>}
            {matches.length > 0 && (
              <ul className="my-terps-cards">
                {matches.map((m) => (
                  <li key={m.id} style={terpeneTheme(m.color) as React.CSSProperties}>
                    <h3>
                      <span className="my-terps-dot" aria-hidden="true" />
                      <Link href={terpeneHref(m.name)}>{m.name}</Link>
                    </h3>
                    <p className="my-terps-may">May help you feel</p>
                    <ul className="my-terps-effects">
                      {m.hits.map((h) => (
                        <li key={h.feeling} className="hit"><span aria-hidden="true">✓ </span>{h.feeling}{!h.known && " (your logs)"}<span className="sr-only"> (one of your picks)</span></li>
                      ))}
                      {m.others.map((o) => <li key={o}>{o}</li>)}
                    </ul>
                    <p className="my-terps-you">
                      {m.logs > 0 ? (
                        <>
                          <strong>In your {m.logs} {m.logs === 1 ? "log" : "logs"}:</strong>{" "}
                          {m.felt.length > 0 ? m.felt.map((f) => `${feelWord(f.feeling)} ${f.count}×`).join(", ") : "not these feelings yet"}
                        </>
                      ) : (
                        "Not in your journal yet"
                      )}
                    </p>
                  </li>
                ))}
              </ul>
            )}

            {others.length > 0 && (
              <div className="my-terps-others">
                <p>Also on your profile:</p>
                <ul>
                  {others.map((t) => (
                    <li key={t.id} style={terpeneTheme(t.color) as React.CSSProperties}>
                      <span className="my-terps-dot" aria-hidden="true" />
                      <span><Link href={terpeneHref(t.name)}>{t.name}</Link>: {t.effects.join(", ")}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <p className="small muted my-terps-note">
              Everyone&apos;s body is different, and this isn&apos;t medical advice. <Link href="/terpenes">See all terpenes</Link>
            </p>
          </div>
        </>
      )}
    </section>
  );
}
