"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import StrainPicker, { type Strain } from "@/components/StrainPicker";
import DispensaryPicker from "@/components/DispensaryPicker";
import { terpeneColor } from "@/lib/colors";
import { deleteLog, saveLog, type LogInput } from "./actions";
import { activityLabel } from "@/lib/activities";

type Named = { id: number; name: string };
type Terpene = Named & { color: string | null };

export type LogFormOptions = { terpenes: Terpene[]; effects: Named[]; activities: Named[] };
export type LogFormInitial = Omit<LogInput, "strainId"> & { strain: Strain | null };

const TYPES = [
  { value: "indica", label: "Indica" },
  { value: "sativa", label: "Sativa" },
  { value: "hybrid", label: "Hybrid" },
] as const;

function toggle(list: number[], id: number, max = 5) {
  if (list.includes(id)) return list.filter((x) => x !== id);
  return list.length >= max ? list : [...list, id];
}

export default function LogForm({ options, initial }: { options: LogFormOptions; initial: LogFormInitial }) {
  const [strain, setStrain] = useState<Strain | null>(initial.strain);
  const [loggedOn, setLoggedOn] = useState(initial.loggedOn);
  const [type, setType] = useState<LogInput["type"]>(initial.type);
  const [hearts, setHearts] = useState<number | null>(initial.hearts);
  const [brand, setBrand] = useState(initial.brand);
  const [dispensary, setDispensary] = useState(initial.dispensary);
  const [city, setCity] = useState(initial.city);
  const [state, setState] = useState(initial.state);
  const [terpeneIds, setTerpeneIds] = useState(initial.terpeneIds);
  const [effectIds, setEffectIds] = useState(initial.effectIds);
  const [activityIds, setActivityIds] = useState(initial.activityIds);
  const [notes, setNotes] = useState(initial.notes);
  const [error, setError] = useState<string | null>(null);
  const [saving, startSaving] = useTransition();
  const editing = initial.entryId !== null;

  // New entries default to today in the visitor's own time zone.
  useEffect(() => {
    if (loggedOn) return;
    const now = new Date();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the browser's date isn't known during server render
    setLoggedOn(new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10));
  }, [loggedOn]);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!strain) {
      setError("Pick a strain first.");
      return;
    }
    setError(null);
    startSaving(async () => {
      const result = await saveLog({
        entryId: initial.entryId,
        strainId: strain.id,
        loggedOn,
        type,
        brand,
        dispensary,
        city,
        state,
        hearts,
        notes,
        terpeneIds,
        effectIds,
        activityIds,
      });
      if (result?.error) setError(result.error);
    });
  }

  function remove() {
    if (initial.entryId === null || !window.confirm("Delete this entry? This can't be undone.")) return;
    startSaving(async () => {
      const result = await deleteLog(initial.entryId as number);
      if (result?.error) setError(result.error);
    });
  }

  return (
    <form className="log-form" onSubmit={submit}>
      <section className="log-section">
        <h2>Strain</h2>
        <StrainPicker value={strain} onChange={setStrain} />
      </section>

      <section className="log-section">
        <h2>How was it?</h2>
        <div className="heart-picker" role="radiogroup" aria-label="Rating">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={hearts === n}
              aria-label={`${n} heart${n > 1 ? "s" : ""}`}
              className={hearts !== null && n <= hearts ? "on" : "off"}
              onClick={() => setHearts(hearts === n ? null : n)}
            >
              {hearts !== null && n <= hearts ? "♥" : "♡"}
            </button>
          ))}
        </div>
        <div className="row-2">
          <label className="field">
            <span>Date</span>
            <input type="date" value={loggedOn} onChange={(e) => setLoggedOn(e.target.value)} required />
          </label>
          <div className="field">
            <span>Type</span>
            <div className="chips tight">
              {TYPES.map((t) => (
                <button
                  key={t.value}
                  type="button"
                  className={`chip ${type === t.value ? "selected" : ""}`}
                  aria-pressed={type === t.value}
                  onClick={() => setType(type === t.value ? null : t.value)}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="log-section">
        <h2>Terpenes</h2>
        <p className="muted small">From the label, if it lists them. Up to 5.</p>
        <div className="chips">
          {options.terpenes.map((t) => (
            <button
              key={t.id}
              type="button"
              className={`chip terpene-chip ${terpeneIds.includes(t.id) ? "selected" : ""}`}
              style={{ "--dot": terpeneColor(t.color) } as React.CSSProperties}
              aria-pressed={terpeneIds.includes(t.id)}
              onClick={() => setTerpeneIds((l) => toggle(l, t.id))}
            >
              {t.name}
            </button>
          ))}
        </div>
      </section>

      <section className="log-section">
        <h2>How it made you feel</h2>
        <div className="chips">
          {options.effects.map((x) => (
            <button
              key={x.id}
              type="button"
              className={`chip ${effectIds.includes(x.id) ? "selected" : ""}`}
              aria-pressed={effectIds.includes(x.id)}
              onClick={() => setEffectIds((l) => toggle(l, x.id))}
            >
              {x.name}
            </button>
          ))}
        </div>
      </section>

      <section className="log-section">
        <h2>What you did</h2>
        <div className="chips">
          {options.activities.map((x) => (
            <button
              key={x.id}
              type="button"
              className={`chip ${activityIds.includes(x.id) ? "selected" : ""}`}
              aria-pressed={activityIds.includes(x.id)}
              onClick={() => setActivityIds((l) => toggle(l, x.id))}
            >
              {activityLabel(x.name)}
            </button>
          ))}
        </div>
      </section>

      <section className="log-section">
        <h2>Where it&apos;s from</h2>
        <div className="row-2">
          <label className="field">
            <span>Brand</span>
            <input value={brand} onChange={(e) => setBrand(e.target.value)} maxLength={80} placeholder="e.g. Cookies" />
          </label>
          <div className="field">
            <span>Dispensary</span>
            <DispensaryPicker
              value={dispensary}
              onChange={setDispensary}
              state={state}
              onPick={(shop) => {
                setCity(shop.city);
                setState(shop.state);
              }}
            />
          </div>
          <label className="field">
            <span>City</span>
            <input value={city} onChange={(e) => setCity(e.target.value)} maxLength={60} />
          </label>
          <label className="field">
            <span>State</span>
            <input value={state} onChange={(e) => setState(e.target.value)} maxLength={30} />
          </label>
        </div>
      </section>

      <section className="log-section">
        <h2>Notes</h2>
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          maxLength={2000}
          rows={4}
          placeholder="Taste, smell, the vibe, who you were with…"
        />
      </section>

      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="form-actions">
        {editing ? (
          <button type="button" className="button-ghost danger" onClick={remove} disabled={saving}>Delete</button>
        ) : (
          <Link href="/journal" className="button-ghost">Cancel</Link>
        )}
        <button type="submit" className="button-primary" disabled={saving}>
          {saving ? "Saving…" : editing ? "Save changes" : "Save to journal"}
        </button>
      </div>
    </form>
  );
}
