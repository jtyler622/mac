"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import HighPicker from "@/components/HighPicker";
import HeartPicker from "@/components/HeartPicker";
import { MAX_FEELINGS } from "@/lib/check-in";
import { notYet, saveCheckIn, skipCheckIn } from "../../actions";
import type { CheckInEntry } from "../../entry";
import SmellBox from "../../SmellBox";
import "../../quick-log.css";

type Named = { id: number; name: string };

/** `high` is null when it's too late to ask how high they are. `fresh` = straight after tapping Smoked. */
export default function FeelForm({ entry, effects, askHit, high, fresh }: {
  entry: CheckInEntry;
  effects: Named[];
  askHit: boolean;
  high: { shared: boolean } | null;
  fresh: boolean;
}) {
  const [step, setStep] = useState<"hit" | "feel" | "later" | "stopped">(askHit ? "hit" : "feel");
  const [level, setLevel] = useState<number | null>(null);
  const [shareHigh, setShareHigh] = useState(high?.shared ?? false);
  const [picked, setPicked] = useState(entry.effectIds);
  // Only hearts tapped here are sent, so an automatic rating isn't mistaken for theirs.
  const [hearts, setHearts] = useState<number | null>(null);
  const [smells, setSmells] = useState(entry.smells);
  const [note, setNote] = useState(entry.notes);
  const [error, setError] = useState<string | null>(null);
  const [saving, startSaving] = useTransition();
  const shownHearts = hearts ?? entry.hearts;

  function save(more: boolean) {
    if (picked.length === 0) {
      setError("Pick at least one feeling.");
      return;
    }
    setError(null);
    startSaving(async () => {
      const result = await saveCheckIn(entry.id, {
        effectIds: picked, hearts, smells, note, more, fresh,
        high: level === null ? null : { level, share: shareHigh },
      });
      if (result?.error) setError(result.error);
    });
  }

  function skip() {
    setError(null);
    startSaving(async () => {
      const result = await skipCheckIn(entry.id);
      if (result?.error) setError(result.error);
    });
  }

  function wait() {
    setError(null);
    startSaving(async () => {
      const result = await notYet(entry.id);
      if ("error" in result) setError(result.error);
      else setStep(result.again ? "later" : "stopped");
    });
  }

  if (step === "later" || step === "stopped") {
    return (
      <div className="check-in-form" role="status">
        <h1>{step === "later" ? "No rush" : "All good"}</h1>
        <p className="muted">
          {step === "later" ? "We'll ask again in 30 minutes. Edibles can take a while, so give it time before having more." : "We'll stop asking. You can add your feelings from your journal any time."}
        </p>
        <div className="form-actions"><Link href="/journal" className="button-primary">Back to my journal</Link></div>
      </div>
    );
  }

  if (step === "hit") {
    return (
      <div className="check-in-form">
        <h1>Hit, or not yet?</h1>
        <p className="muted">{entry.strainName}</p>
        <div className="quick-methods two">
          <button type="button" className="quick-method" onClick={() => setStep("feel")} disabled={saving}><span aria-hidden="true">✨</span>Hit</button>
          <button type="button" className="quick-method" onClick={wait} disabled={saving}><span aria-hidden="true">⏳</span>Not yet</button>
        </div>
        {error && <p className="form-error" role="alert">{error}</p>}
      </div>
    );
  }

  return (
    <div className="check-in-form">
      <h1>How do you feel?</h1>
      <p className="muted">{fresh ? <><strong>{entry.strainName}</strong> is saved.</> : entry.strainName}</p>
      {high && (
        <div className="feel-high">
          <h2 id="feel-high">How high are you? <span className="muted small">(optional)</span></h2>
          <HighPicker level={level} onPick={(n) => setLevel(n === level ? null : n)} disabled={saving} labelledBy="feel-high" />
          {level !== null && (
            <label className="feel-share">
              <input type="checkbox" checked={shareHigh} onChange={(e) => setShareHigh(e.target.checked)} />
              Show it next to my username for 24 hours
            </label>
          )}
        </div>
      )}
      {high && <h2>Feelings</h2>}
      <div className="chips tight feel-chips" role="group" aria-label={`Feelings, up to ${MAX_FEELINGS}`}>
        {effects.map((e) => {
          const on = picked.includes(e.id);
          return (
            <button
              key={e.id}
              type="button"
              className={`chip${on ? " selected" : ""}`}
              aria-pressed={on}
              disabled={!on && picked.length >= MAX_FEELINGS}
              onClick={() => setPicked(on ? picked.filter((x) => x !== e.id) : [...picked, e.id])}
            >
              {e.name}
            </button>
          );
        })}
      </div>
      <h2>Rating <span className="muted small">(optional)</span></h2>
      <HeartPicker hearts={shownHearts} onPick={(n) => setHearts(hearts === n ? null : n)} />
      <h2>Smell/taste <span className="muted small">(optional)</span></h2>
      <SmellBox smells={smells} onChange={setSmells} likely={entry.likelySmells} all={entry.allSmells} />
      <h2><label htmlFor="feel-note">Note <span className="muted small">(optional)</span></label></h2>
      <textarea id="feel-note" className="feel-note" rows={2} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} />
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="form-actions">
        {fresh && <button type="button" className="button-ghost" onClick={skip} disabled={saving}>Skip</button>}
        <button type="button" className="button-ghost" onClick={() => save(true)} disabled={saving}>Save, then add brand and shop</button>
        <button type="button" className="button-primary" onClick={() => save(false)} disabled={saving}>{saving ? "Saving…" : "Save"}</button>
      </div>
    </div>
  );
}
