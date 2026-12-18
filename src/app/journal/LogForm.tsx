"use client";

import { useEffect, useState, useTransition } from "react";
import { createClient } from "@/lib/supabase/client";
import Link from "next/link";
import StrainPicker, { type Strain } from "@/components/StrainPicker";
import DispensaryPicker from "@/components/DispensaryPicker";
import ChipBox, { type ChipOption } from "@/components/ChipBox";
import { terpeneColor } from "@/lib/colors";
import { deleteLog, saveLog, type LogInput } from "./actions";
import { addStrain } from "./strain-actions";
import { activityLabel } from "@/lib/activities";
import PackageScan from "@/components/PackageScan";
import MentionTextarea, { type FriendHandle } from "@/components/MentionTextarea";
import type { ScanResult } from "@/lib/scan/coa";

type Named = { id: number; name: string };
type Terpene = Named & { color: string | null; smells: string[]; effectIds: number[] };

export type LogFormOptions = { terpenes: Terpene[]; effects: Named[]; activities: Named[]; friends: FriendHandle[] };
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
  // A strain name typed but not picked from the list gets added automatically on save.
  const [typedStrain, setTypedStrain] = useState("");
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
  // What the package scan found: kept so the lab report link and test date are saved with the entry.
  const [scan, setScan] = useState<ScanResult | null>(null);
  const [scanNote, setScanNote] = useState<string | null>(null);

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

  // Brand guess: brands this strain likely came from, given the shop picked.
  const [brandGuesses, setBrandGuesses] = useState<{ brand: string; basis: string }[]>([]);
  const strainId = strain?.id ?? null;
  useEffect(() => {
    if (!strainId || brand) return;
    let stale = false;
    const timer = setTimeout(async () => {
      const { data } = await createClient().rpc("suggest_brands", { strain: strainId, shop_name: dispensary || null });
      if (!stale) setBrandGuesses(((data ?? []) as { brand: string; basis: string }[]) ?? []);
    }, 350);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [strainId, brand, dispensary]);

  function addTerpene(id: number) {
    if (terpeneIds.includes(id) || terpeneIds.length >= 6) return;
    setTerpBasis(null);
    applyTerpenes([...terpeneIds, id]);
  }
  function removeTerpene(id: number) {
    setTerpBasis(null);
    applyTerpenes(terpeneIds.filter((x) => x !== id));
  }

  async function applyScan(r: ScanResult) {
    setScan(r);
    const found: string[] = [];
    const byName = new Map(options.terpenes.map((t) => [t.name.toLowerCase(), t]));
    const terps = r.terpenes.flatMap((x) => {
      const t = byName.get(x.name.toLowerCase());
      return t ? [{ id: t.id, percent: x.percent }] : [];
    }).slice(0, 6);
    if (terps.length) {
      setAutoTerps([]);
      setTerpBasis(null);
      applyTerpenes(terps.map((t) => t.id));
      setTerpPercents(Object.fromEntries(terps.map((t) => [t.id, t.percent == null ? "" : String(t.percent)])));
      found.push(`${terps.length} terpene${terps.length === 1 ? "" : "s"}`);
    }
    if (r.brand && !brand) {
      setBrand(r.brand);
      found.push("brand");
    }
    if (r.strain && !strain) {
      const clean = r.strain.replace(/\b(\d+(\.\d+)?\s*(g|mg|oz)|flower|pre-?rolls?|vape|cart(ridge)?|whole|ground|smalls|eighth|half|ounce|indica|sativa|hybrid)\b/gi, " ").replace(/[|()[\]-]+/g, " ").replace(/\s+/g, " ").trim();
      const { data } = await createClient().rpc("search_strains", { query: clean, max_results: 8 });
      const hit = ((data ?? []) as Strain[])
        .filter((s) => clean.toLowerCase().includes(s.name.toLowerCase()))
        .sort((a, b) => b.name.length - a.name.length)[0];
      if (hit) {
        setStrain(hit);
        found.push("strain");
      } else found.push(`strain name "${r.strain}" (pick it above)`);
    }
    const tested = r.testedOn ? ` Lab tested ${r.testedOn.slice(5, 7)}/${r.testedOn.slice(8, 10)}/${r.testedOn.slice(2, 4)}.` : "";
    setScanNote(
      (found.length ? `Filled in from the package: ${found.join(", ")}.` : "The package scan didn't find anything to fill in.") +
        tested + (r.note ? ` ${r.note}` : ""),
    );
  }

  const terpOption = (t: Terpene): ChipOption => ({ key: String(t.id), label: t.name, color: terpeneColor(t.color) });
  const effectName = new Map(options.effects.map((e) => [e.id, e.name]));

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!strain && typedStrain.length < 2) {
      setError("Type or pick a strain first.");
      return;
    }
    setError(null);
    startSaving(async () => {
      let strainId = strain?.id;
      if (!strainId) {
        const added = await addStrain(typedStrain);
        if ("error" in added) {
          setError(added.error);
          return;
        }
        setStrain(added);
        strainId = added.id;
      }
      const result = await saveLog({
        entryId: initial.entryId,
        strainId,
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
        scan: scan?.coaUrl
          ? {
              coaUrl: scan.coaUrl,
              testedOn: scan.testedOn,
              batch: scan.batch,
              terpenes: terpeneIds.flatMap((id) => {
                const t = options.terpenes.find((x) => x.id === id);
                const hit = t && scan.terpenes.find((x) => x.name.toLowerCase() === t.name.toLowerCase());
                return hit ? [{ terpeneId: id, percent: hit.percent }] : [];
              }),
            }
          : null,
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

  const heartPicker = (
    <div className={`heart-picker ${hearts ? "rated" : "empty"}`} role="radiogroup" aria-label="Rating">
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
  );

  return (
    <form className="log-form" onSubmit={submit}>
      <PackageScan onResult={applyScan} />
      {scanNote && (
        <p className="log-hint scan-note" role="status">
          {scanNote}{" "}
          {scan?.coaUrl && <a href={scan.coaUrl} target="_blank" rel="noopener noreferrer nofollow">See the lab report</a>}
        </p>
      )}
      <div className="strain-cloud log-cloud">
        <span className="sc-shape" aria-hidden="true" />
        <div className="sc-corners">
          <div className="sc-where log-where">
            <DispensaryPicker
              value={dispensary}
              onChange={setDispensary}
              state={state}
              placeholder="where'd you get it?"
              onPick={(shop) => {
                setCity(shop.city);
                setState(shop.state);
              }}
            />
            <span className="log-citystate">
              <input value={city} onChange={(e) => setCity(e.target.value)} maxLength={60} placeholder="city?" aria-label="City" />
              <input value={state} onChange={(e) => setState(e.target.value)} maxLength={30} placeholder="ST" aria-label="State" className="log-state" />
            </span>
          </div>
          <input
            className="sc-date log-date"
            type="date"
            value={loggedOn}
            onChange={(e) => setLoggedOn(e.target.value)}
            required
            aria-label="Date"
          />
        </div>

        <div className="sc-head">
          {hearts ? heartPicker : null}
          <div className="log-strain">
            <StrainPicker value={strain} onChange={setStrain} onBrand={setBrand} onTyped={setTypedStrain} />
          </div>
          <input
            className="log-brand"
            value={brand}
            onChange={(e) => setBrand(e.target.value)}
            maxLength={80}
            placeholder="by brand?"
            aria-label="Brand"
          />
          {!brand && strain && brandGuesses.length > 0 && (
            <p className="brand-guess">
              <span className="muted small">maybe:</span>
              {brandGuesses.map((g) => (
                <button key={g.brand} type="button" className="chip cloud-chip" title={g.basis} onClick={() => setBrand(g.brand)}>
                  {g.brand}
                </button>
              ))}
            </p>
          )}
          <div className="chips tight log-types">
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

        <div className="log-part">
          {terpBasis && untouched && <p className="log-hint">Top terpenes filled in from {terpBasis}. Add others from the label (up to 6, % optional).</p>}
          <ChipBox
            label="Terpenes"
            max={6}
            placeholder="terpenes?"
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
        </div>

        <div className="log-part">
          <ChipBox
            label="Feelings"
            max={10}
            placeholder="how did it make you feel?"
            selected={effectIds.map((id) => ({ key: String(id), label: effectName.get(id) ?? "" }))}
            options={options.effects.map((e) => ({ key: String(e.id), label: e.name }))}
            onAdd={(key) => setEffectIds((l) => (l.length >= 10 || l.includes(Number(key)) ? l : [...l, Number(key)]))}
            onRemove={(key) => {
              setAutoEffects((a) => a.filter((id) => id !== Number(key)));
              setEffectIds((l) => l.filter((id) => id !== Number(key)));
            }}
          />
        </div>

        <div className="log-part">
          <ChipBox
            label="Smells"
            max={12}
            allowFree
            placeholder="smells? (everyone's nose is different)"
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
        </div>

        <div className="log-part">
          <ChipBox
            label="Activities"
            max={5}
            placeholder="activity?"
            selected={activityIds.map((id) => {
              const x = options.activities.find((a) => a.id === id);
              return { key: String(id), label: x ? activityLabel(x.name) : "" };
            })}
            options={options.activities.map((x) => ({ key: String(x.id), label: activityLabel(x.name) }))}
            onAdd={(key) => setActivityIds((l) => toggle(l.filter((id) => id !== Number(key)), Number(key)))}
            onRemove={(key) => setActivityIds((l) => l.filter((id) => id !== Number(key)))}
          />
        </div>

        <MentionTextarea
          className="log-quote"
          value={notes}
          onChange={setNotes}
          friends={options.friends}
          maxLength={2000}
          rows={2}
          placeholder={options.friends.length ? "“How did this strain feel?” Type @ to tag a friend" : "“How did this strain feel?”"}
          aria-label="Your notes (optional). Type @ to tag a friend."
        />

        {!hearts && heartPicker}
      </div>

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
