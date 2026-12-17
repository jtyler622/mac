"use client";

import { useEffect, useState, useTransition } from "react";
import { createClient } from "@/lib/supabase/client";
import Link from "next/link";
import StrainPicker, { type Strain } from "@/components/StrainPicker";
import DispensaryPicker from "@/components/DispensaryPicker";
import ChipBox, { type ChipOption } from "@/components/ChipBox";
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
  // Smells filled in from terpenes (not typed), so they can come off again with the terpene.
  const [autoSmells, setAutoSmells] = useState<string[]>([]);
  const [terpPercents, setTerpPercents] = useState<Record<number, string>>(() =>
    Object.fromEntries(initial.terpeneIds.map((id, i) => [id, initial.terpenePercents[i] == null ? "" : String(initial.terpenePercents[i])])),
  );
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

  // Sets the terpenes and keeps feelings and smells in step: adds what the new terpenes bring
  // and takes back what was only there because of terpenes that are gone. Hand-picked ones stay.
  function applyTerpenes(next: number[]) {
    setTerpeneIds(next);
    const picked = options.terpenes.filter((t) => next.includes(t.id));

    const wantEffects = new Set(picked.flatMap((t) => t.effectIds));
    const keptEffects = effectIds.filter((e) => !autoEffects.includes(e) || wantEffects.has(e));
    const addEffects = [...wantEffects].filter((e) => !keptEffects.includes(e)).slice(0, Math.max(0, 10 - keptEffects.length));
    setEffectIds([...keptEffects, ...addEffects]);
    setAutoEffects([...autoEffects.filter((e) => wantEffects.has(e)), ...addEffects]);

    const lower = (x: string) => x.toLowerCase();
    const wantSmells = [...new Set(picked.flatMap((t) => t.smells))];
    const wantLower = new Set(wantSmells.map(lower));
    const autoLower = new Set(autoSmells.map(lower));
    const keptSmells = smells.filter((x) => !autoLower.has(lower(x)) || wantLower.has(lower(x)));
    const addSmells = wantSmells.filter((x) => !keptSmells.some((k) => lower(k) === lower(x))).slice(0, Math.max(0, 12 - keptSmells.length));
    setSmells([...keptSmells, ...addSmells]);
    setAutoSmells([...autoSmells.filter((x) => wantLower.has(lower(x))), ...addSmells]);
  }

  // Once a strain is picked (and again when the brand or shop changes), fill in its top 4 terpenes
  // from the terpene log, unless the person has changed the terpenes themselves.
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
      const rows = ((data ?? []) as { terpene_id: number; reports: number; basis: string; lab_tests: boolean }[]).slice(0, 4);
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

  function addTerpene(id: number) {
    if (terpeneIds.includes(id) || terpeneIds.length >= 6) return;
    setTerpBasis(null);
    applyTerpenes([...terpeneIds, id]);
  }
  function removeTerpene(id: number) {
    setTerpBasis(null);
    applyTerpenes(terpeneIds.filter((x) => x !== id));
  }

  const terpOption = (t: Terpene): ChipOption => ({ key: String(t.id), label: t.name, color: terpeneColor(t.color) });
  const effectName = new Map(options.effects.map((e) => [e.id, e.name]));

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
        terpenePercents: terpeneIds.map((id) => {
          const v = parseFloat(terpPercents[id] ?? "");
          return Number.isFinite(v) && v > 0 && v <= 100 ? v : null;
        }),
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
        <StrainPicker value={strain} onChange={setStrain} onBrand={setBrand} />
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
          {terpBasis && untouched
            ? `Top terpenes filled in from ${terpBasis}. Add others from the label, up to 6.`
            : "From the label, if it lists them. Up to 6. Percentages are optional."}
        </p>
        <ChipBox
          label="Terpenes"
          max={6}
          placeholder="Search terpenes"
          selected={terpeneIds.flatMap((id) => {
            const t = options.terpenes.find((x) => x.id === id);
            return t ? [terpOption(t)] : [];
          })}
          options={options.terpenes.map(terpOption)}
          onAdd={(key) => addTerpene(Number(key))}
          onRemove={(key) => removeTerpene(Number(key))}
          renderExtra={(key) => (
            <input
              className="chip-percent"
              inputMode="decimal"
              value={terpPercents[Number(key)] ?? ""}
              onChange={(e) => setTerpPercents((p) => ({ ...p, [Number(key)]: e.target.value.replace(/[^0-9.]/g, "").slice(0, 5) }))}
              placeholder="%"
              aria-label="Percentage (optional)"
            />
          )}
        />
      </section>

      <section className="log-section">
        <h2>Choose how it made you feel</h2>
        <p className="muted small">Filled in from your terpenes. Remove any that don&apos;t fit, or add more. Up to 10.</p>
        <ChipBox
          label="Feelings"
          max={10}
          placeholder="Search feelings"
          selected={effectIds.map((id) => ({ key: String(id), label: effectName.get(id) ?? "" }))}
          options={options.effects.map((e) => ({ key: String(e.id), label: e.name }))}
          onAdd={(key) => setEffectIds((l) => (l.length >= 10 || l.includes(Number(key)) ? l : [...l, Number(key)]))}
          onRemove={(key) => {
            setAutoEffects((a) => a.filter((id) => id !== Number(key)));
            setEffectIds((l) => l.filter((id) => id !== Number(key)));
          }}
        />
      </section>

      <section className="log-section">
        <h2>Smells</h2>
        <p className="muted small">Filled in from your terpenes. Remove any, or type your own and press Enter. Up to 12.</p>
        <ChipBox
          label="Smells"
          max={12}
          allowFree
          placeholder="Type a smell"
          selected={smells.map((x) => ({ key: x, label: x }))}
          options={[...new Set(options.terpenes.flatMap((t) => t.smells))].sort().map((x) => ({ key: x, label: x }))}
          onAdd={(raw) => {
            const x = raw.trim().slice(0, 30);
            if (x) setSmells((l) => (l.length >= 12 || l.some((y) => y.toLowerCase() === x.toLowerCase()) ? l : [...l, x]));
          }}
          onRemove={(x) => {
            setAutoSmells((a) => a.filter((y) => y !== x));
            setSmells((l) => l.filter((y) => y !== x));
          }}
        />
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
