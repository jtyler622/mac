"use client";

import { useEffect, useState, useTransition } from "react";
import { createClient } from "@/lib/supabase/client";
import Link from "next/link";
import StrainPicker, { type Strain } from "@/components/StrainPicker";
import DispensaryPicker from "@/components/DispensaryPicker";
import { terpeneColor } from "@/lib/colors";
import { deleteLog, saveLog, type LogInput } from "./actions";
import { activityLabel } from "@/lib/activities";

type Named = { id: number; name: string };
type Terpene = Named & { color: string | null; smells: string[]; effectIds: number[] };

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
  const [smells, setSmells] = useState<string[]>(initial.smells);
  const [smellText, setSmellText] = useState("");
  // Feelings filled in from terpenes (not picked by hand), so they can come off again with the terpene.
  const [autoEffects, setAutoEffects] = useState<number[]>([]);
  // Terpenes filled in from what others logged (and lab tests), until the person changes them.
  const [autoTerps, setAutoTerps] = useState<number[]>([]);
  const [terpBasis, setTerpBasis] = useState<string | null>(null);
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

  const pickedTerpenes = options.terpenes.filter((t) => terpeneIds.includes(t.id));
  const suggestedSmells = [...new Set(pickedTerpenes.flatMap((t) => t.smells))].filter(
    (sm) => !smells.some((x) => x.toLowerCase() === sm.toLowerCase()),
  );

  function addSmell(raw: string) {
    const sm = raw.trim().replace(/,$/, "").slice(0, 30);
    setSmellText("");
    if (!sm) return;
    setSmells((l) => (l.length >= 10 || l.some((x) => x.toLowerCase() === sm.toLowerCase()) ? l : [...l, sm]));
  }

  // Sets the terpenes and keeps the feelings in step: adds the feelings the new terpenes bring
  // and takes back ones that were only there because of terpenes that are gone.
  function applyTerpenes(next: number[], effects = effectIds, auto = autoEffects) {
    setTerpeneIds(next);
    const suggested = new Set(options.terpenes.filter((t) => next.includes(t.id)).flatMap((t) => t.effectIds));
    const drop = auto.filter((e) => !suggested.has(e));
    const kept = effects.filter((e) => !drop.includes(e));
    const added = [...suggested].filter((e) => !kept.includes(e)).slice(0, Math.max(0, 10 - kept.length));
    setEffectIds([...kept, ...added]);
    setAutoEffects([...auto.filter((e) => suggested.has(e)), ...added]);
  }

  // Once a strain is picked (and again when the brand or shop changes), fill in its terpenes
  // from the terpene log, unless the person has picked terpenes themselves.
  const sameSet = (a: number[], b: number[]) => a.length === b.length && a.every((x) => b.includes(x));
  const untouched = sameSet(terpeneIds, autoTerps);
  useEffect(() => {
    if (!strain || !untouched) return;
    let stale = false;
    const timer = setTimeout(async () => {
      const { data } = await createClient().rpc("suggest_terpenes", {
        strain: strain.id,
        brand_name: brand || null,
        shop_name: dispensary || null,
      });
      if (stale) return;
      const rows = (data ?? []) as { terpene_id: number; reports: number; basis: string; lab_tests: boolean }[];
      const ids = rows.map((r) => r.terpene_id);
      const reports = rows.reduce((n, r) => Math.max(n, r.reports), 0);
      setTerpBasis(rows.length ? `${rows[0].basis} (${reports} report${reports === 1 ? "" : "s"}${rows.some((r) => r.lab_tests) ? ", including lab tests from Cannlytics" : ""})` : null);
      setAutoTerps(ids);
      applyTerpenes(ids);
    }, 300);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
    // Only re-run when what's being logged changes, not on every terpene state change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [strain?.id, brand, dispensary]);

  // Picking a terpene fills in its feelings; removing it takes back the ones it filled in.
  function toggleTerpene(id: number) {
    const next = toggle(terpeneIds, id);
    if (next === terpeneIds) return;
    setTerpBasis(null);
    setTerpeneIds(next);
    const suggested = new Set(options.terpenes.filter((t) => next.includes(t.id)).flatMap((t) => t.effectIds));
    if (next.includes(id)) {
      const add = (options.terpenes.find((t) => t.id === id)?.effectIds ?? []).filter((e) => !effectIds.includes(e));
      const room = Math.max(0, 10 - effectIds.length);
      const added = add.slice(0, room);
      setEffectIds([...effectIds, ...added]);
      setAutoEffects([...autoEffects, ...added]);
    } else {
      const drop = autoEffects.filter((e) => !suggested.has(e));
      setEffectIds(effectIds.filter((e) => !drop.includes(e)));
      setAutoEffects(autoEffects.filter((e) => suggested.has(e)));
    }
  }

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
        smells,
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
        <h2>Terpenes</h2>
        <p className="muted small">
          {terpBasis && untouched ? `Filled in from ${terpBasis}. Tap to change. Up to 5.` : "From the label, if it lists them. Up to 5."}
        </p>
        <div className="chips">
          {options.terpenes.map((t) => (
            <button
              key={t.id}
              type="button"
              className={`chip terpene-chip ${terpeneIds.includes(t.id) ? "selected" : ""}`}
              style={{ "--dot": terpeneColor(t.color) } as React.CSSProperties}
              aria-pressed={terpeneIds.includes(t.id)}
              onClick={() => toggleTerpene(t.id)}
            >
              {t.name}
            </button>
          ))}
        </div>
      </section>

      <section className="log-section">
        <h2>Choose how it made you feel</h2>
        <p className="muted small">Filled in from the terpenes you picked. Tap to change. Up to 10.</p>
        <div className="chips">
          {options.effects.map((x) => (
            <button
              key={x.id}
              type="button"
              className={`chip ${effectIds.includes(x.id) ? "selected" : ""}`}
              aria-pressed={effectIds.includes(x.id)}
              onClick={() => {
                setAutoEffects((a) => a.filter((id) => id !== x.id));
                setEffectIds((l) => toggle(l, x.id, 10));
              }}
            >
              {x.name}
            </button>
          ))}
        </div>
        <p className="count">{effectIds.length} of 10 picked</p>
      </section>

      <section className="log-section">
        <h2>Smells</h2>
        <p className="muted small">Grey ones come from your terpenes. Tap one (or press Tab) to add it, or type your own.</p>
        <div className="chips">
          {smells.map((sm) => (
            <button key={`s-${sm}`} type="button" className="chip selected" onClick={() => setSmells((l) => l.filter((x) => x !== sm))} aria-label={`Remove ${sm}`}>
              {sm} ×
            </button>
          ))}
          {smells.length < 10 &&
            suggestedSmells.map((sm) => (
              <button key={`g-${sm}`} type="button" className="chip ghost" onClick={() => addSmell(sm)} aria-label={`Add ${sm}`}>
                + {sm}
              </button>
            ))}
        </div>
        {smells.length < 10 && (
          <input
            className="smell-input"
            value={smellText}
            onChange={(e) => setSmellText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Tab" && !e.shiftKey && !smellText.trim() && suggestedSmells.length > 0) {
                e.preventDefault();
                addSmell(suggestedSmells[0]);
              } else if (e.key === "Enter" || e.key === ",") {
                e.preventDefault();
                addSmell(smellText);
              }
            }}
            onBlur={() => smellText.trim() && addSmell(smellText)}
            maxLength={30}
            placeholder={suggestedSmells.length > 0 ? `${suggestedSmells[0]} (press Tab to add)` : "Type a smell and press Enter"}
            aria-label="Add a smell"
          />
        )}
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
