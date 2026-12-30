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
import HeartPicker from "@/components/HeartPicker";
import PackageScan from "@/components/PackageScan";
import MentionTextarea, { type FriendHandle } from "@/components/MentionTextarea";
import type { ScanResult } from "@/lib/scan/coa";
import { MAX_SMELLS } from "@/lib/check-in";
import { LOOSE_DATE_EXAMPLES, LOOSE_DATE_MAX, parseLooseDate, shortDay } from "@/lib/loose-date";

type Named = { id: number; name: string };
type Terpene = Named & { color: string | null; smells: string[]; effectIds: number[] };

export type LogFormOptions = { terpenes: Terpene[]; effects: Named[]; activities: Named[]; friends: FriendHandle[] };
export type LogFormInitial = Omit<LogInput, "strainId" | "heartsByHand"> & { strain: Strain | null; heartsAuto?: boolean };

const TYPES = [
  { value: "indica", label: "Indica" },
  { value: "sativa", label: "Sativa" },
  { value: "hybrid", label: "Hybrid" },
] as const;

const sameSmell = (a: string, b: string) => a.toLowerCase().replace(/s$/, "") === b.toLowerCase().replace(/s$/, "");

function toggle(list: number[], id: number, max = 5) {
  if (list.includes(id)) return list.filter((x) => x !== id);
  return list.length >= max ? list : [...list, id];
}

export default function LogForm({ options, initial }: { options: LogFormOptions; initial: LogFormInitial }) {
  const [strain, setStrain] = useState<Strain | null>(initial.strain);
  // A strain name typed but not picked from the list gets added automatically on save.
  const [typedStrain, setTypedStrain] = useState("");
  // A scanned name that isn't on the list goes into the search box, ready to save or fix.
  const [scannedStrain, setScannedStrain] = useState("");
  // The Date line takes a day, a month and year, or "summer '97" (JT); blank means today.
  const [dateText, setDateText] = useState(initial.loggedWhen || (initial.loggedOn ? shortDay(initial.loggedOn) : ""));
  const [type, setType] = useState<LogInput["type"]>(initial.type);
  const [hearts, setHearts] = useState<number | null>(initial.hearts);
  // Hearts that came from "Which Do You Like More?" picks, until they tap their own.
  const [heartsAuto, setHeartsAuto] = useState(Boolean(initial.heartsAuto && initial.hearts));
  const [brand, setBrand] = useState(initial.brand);
  const [dispensary, setDispensary] = useState(initial.dispensary);
  const [city, setCity] = useState(initial.city);
  const [state, setState] = useState(initial.state);
  const [terpeneIds, setTerpeneIds] = useState(initial.terpeneIds);
  const [effectIds, setEffectIds] = useState(initial.effectIds);
  const [activityIds, setActivityIds] = useState(initial.activityIds);
  const [smells, setSmells] = useState<string[]>(initial.smells);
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

  // Today in the visitor's own time zone (new entries default to it, and dates can't be later).
  const [today, setToday] = useState("");
  useEffect(() => {
    const now = new Date();
    const day = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the browser's date isn't known during server render
    setToday(day);
    setDateText((t) => t || shortDay(day));
  }, []);
  const when = today ? parseLooseDate(dateText || "today", today) : null;

  // Sets the terpenes and keeps feelings in step: adds what the new terpenes bring
  // and takes back what was only there because of terpenes that are gone. Hand-picked ones stay.
  // Smells are only suggested (see-through until tapped, JT 2026-12-29), never added for them.
  function applyTerpenes(next: number[]) {
    setTerpeneIds(next);
    // Feelings already on the entry are how they really felt, so terpenes don't add guesses to them.
    const guessFeelings = !(editing && initial.effectIds.length > 0);
    const picked = next.flatMap((id) => options.terpenes.filter((t) => t.id === id));

    const wantEffects = new Set(picked.flatMap((t) => t.effectIds));
    const keptEffects = effectIds.filter((e) => !autoEffects.includes(e) || wantEffects.has(e));
    const addEffects = (guessFeelings ? [...wantEffects] : []).filter((e) => !keptEffects.includes(e)).slice(0, Math.max(0, 10 - keptEffects.length));
    setEffectIds([...keptEffects, ...addEffects]);
    setAutoEffects([...autoEffects.filter((e) => wantEffects.has(e)), ...addEffects]);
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

  // Smells the picked terpenes are known for, strongest terpene first, minus the ones already added.
  const suggestedSmells = [...new Set(terpeneIds.flatMap((id) => options.terpenes.find((t) => t.id === id)?.smells ?? []))]
    // "Clove" and "Cloves" are the same smell here.
    .filter((x, i, all) => ![...smells, ...all.slice(0, i)].some((y) => sameSmell(x, y)));
  function addSmell(raw: string) {
    const x = raw.trim().slice(0, 30);
    if (x) setSmells((l) => (l.length >= MAX_SMELLS || l.some((y) => y.toLowerCase() === x.toLowerCase()) ? l : [...l, x]));
  }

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
      // Only the very same name counts as a match: "Super Lemon Cherry Gelato" isn't "Cherry Gelato".
      const clean = r.strain.replace(/\b(\d+(\.\d+)?\s*(g|mg|oz)|flower|pre-?rolls?|vape|cart(ridge)?|whole|ground|smalls|eighth|half|ounce|indica|sativa|hybrid)\b/gi, " ").replace(/[|()[\]-]+/g, " ").replace(/\s+/g, " ").trim();
      const { data } = await createClient().rpc("search_strains", { query: clean, max_results: 8 });
      const hit = ((data ?? []) as Strain[])
        .find((s) => s.name.toLowerCase() === clean.toLowerCase());
      if (hit) {
        setStrain(hit);
        found.push("strain");
      } else if (clean.length >= 2) {
        setScannedStrain(clean);
        setTypedStrain(clean);
        found.push("strain (check the name)");
      }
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
    if (!when) {
      setError(`Check the date: try ${LOOSE_DATE_EXAMPLES}.`);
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
        loggedOn: when.date,
        loggedWhen: when.label,
        type,
        brand,
        dispensary,
        city,
        state,
        hearts,
        heartsByHand: !heartsAuto,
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
    <HeartPicker
      hearts={hearts}
      onPick={(n) => {
        setHearts(hearts === n && !heartsAuto ? null : n);
        setHeartsAuto(false);
      }}
    />
  );

  return (
    <form className="log-form" onSubmit={submit}>
      <PackageScan onResult={applyScan} onStart={() => setScanNote(null)} />
      {scanNote && (
        <p className="log-hint scan-note" role="status">
          {scanNote}{" "}
          {scan?.coaUrl && <a href={scan.coaUrl} target="_blank" rel="noopener noreferrer nofollow">See the lab report</a>}
        </p>
      )}
      {/* Entering a strain looks like writing on a yellow legal pad (JT); it's saved as a cloud. */}
      <div className="legal-pad">
        <p className="pad-title">{editing ? "Edit strain" : "New strain"}</p>

        <div className="pad-row">
          <label className="pad-label" htmlFor="log-date">Date</label>
          <div className="pad-value pad-when">
            <input
              id="log-date"
              className="pad-input pad-date"
              value={dateText}
              onChange={(e) => setDateText(e.target.value)}
              maxLength={LOOSE_DATE_MAX}
              placeholder="today"
              aria-describedby="log-date-hint"
              aria-invalid={Boolean(dateText.trim() && today && !when)}
            />
            {/* A very small calendar: opens on click, closes itself when a day is picked or you click away. */}
            <span className="pad-cal">
              <span aria-hidden="true">📅</span>
              <input
                type="date"
                className="pad-cal-input"
                aria-label="Pick a day from a calendar"
                max={today || undefined}
                value={when && !when.label ? when.date : ""}
                onChange={(e) => e.target.value && setDateText(shortDay(e.target.value))}
                onClick={(e) => {
                  try {
                    e.currentTarget.showPicker?.();
                  } catch {
                    // Not allowed in every browser; the calendar still opens from its own icon there.
                  }
                }}
              />
            </span>
            <p id="log-date-hint" className="pad-hint" aria-live="polite">
              {dateText.trim() && today && !when
                ? `Hmm, can't read that date. Try ${LOOSE_DATE_EXAMPLES}.`
                : "A day, a month and year, or something like summer '97."}
            </p>
          </div>
        </div>

        <div className="pad-row">
          <span className="pad-label" id="pad-strain">Strain</span>
          <div className="pad-value log-strain" aria-labelledby="pad-strain">
            <StrainPicker key={scannedStrain} startWith={scannedStrain} value={strain} onChange={setStrain} onBrand={setBrand} onTyped={setTypedStrain} />
            {!strain && typedStrain.length >= 2 && (
              <p className="pad-hint">Not on the list? It&apos;s added when you save.</p>
            )}
          </div>
        </div>

        <div className="pad-row">
          <label className="pad-label" htmlFor="log-brand">Brand</label>
          <div className="pad-value">
            <input id="log-brand" className="pad-input" value={brand} onChange={(e) => setBrand(e.target.value)} maxLength={80} placeholder="who made it?" />
            {!brand && strain && brandGuesses.length > 0 && (
              <p className="brand-guess">
                <span className="pad-hint">maybe:</span>
                {brandGuesses.map((g) => (
                  <button key={g.brand} type="button" className="chip cloud-chip" title={g.basis} onClick={() => setBrand(g.brand)}>
                    {g.brand}
                  </button>
                ))}
              </p>
            )}
          </div>
        </div>

        <div className="pad-row">
          <span className="pad-label" id="pad-type">Type</span>
          <div className="pad-value chips tight log-types" role="group" aria-labelledby="pad-type">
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

        <div className="pad-row">
          <span className="pad-label">Got it at</span>
          <div className="pad-value log-where">
            <DispensaryPicker
              value={dispensary}
              onChange={setDispensary}
              state={state}
              placeholder="dispensary?"
              onPick={(shop) => {
                setCity(shop.city);
                setState(shop.state);
              }}
            />
            <span className="log-citystate">
              <input className="pad-input" value={city} onChange={(e) => setCity(e.target.value)} maxLength={60} placeholder="city" aria-label="City" />
              <input className="pad-input log-state" value={state} onChange={(e) => setState(e.target.value)} maxLength={30} placeholder="ST" aria-label="State" />
            </span>
          </div>
        </div>

        <div className="pad-row">
          <span className="pad-label">Rating</span>
          <div className="pad-value">
            {heartPicker}
            {heartsAuto && <p className="pad-hint">Set from your picks. Tap a heart to rate it yourself.</p>}
          </div>
        </div>

        <div className="pad-row">
          <span className="pad-label">Terpenes</span>
          <div className="pad-value">
            <ChipBox
              label="Terpenes"
              max={6}
              placeholder="add terpenes (up to 6)"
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
            {terpBasis && untouched && <p className="pad-hint">Filled in from {terpBasis}.</p>}
          </div>
        </div>

        <div className="pad-row">
          <span className="pad-label">Feelings</span>
          <div className="pad-value">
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
        </div>

        <div className="pad-row">
          <span className="pad-label">Smells</span>
          <div className="pad-value">
            <ChipBox
              label="Smells"
              max={MAX_SMELLS}
              allowFree
              placeholder="smells? (up to 6)"
              selected={smells.map((x) => ({ key: x, label: x }))}
              options={[...new Set(options.terpenes.flatMap((t) => t.smells))].sort().map((x) => ({ key: x, label: x }))}
              onAdd={addSmell}
              onRemove={(x) => setSmells((l) => l.filter((y) => y !== x))}
            />
            {suggestedSmells.length > 0 && smells.length < MAX_SMELLS && (
              <div className="smell-ideas" role="group" aria-label="Smells from your terpenes. Tap to add.">
                <span className="pad-hint">From your terpenes, tap to add:</span>
                {suggestedSmells.map((x) => (
                  <button key={x} type="button" className="smell-idea" onClick={() => addSmell(x)} aria-label={`Add ${x}`}>
                    <span aria-hidden="true">+</span> {x}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="pad-row">
          <span className="pad-label">Activities</span>
          <div className="pad-value">
            <ChipBox
              label="Activities"
              max={5}
              placeholder="what were you doing?"
              selected={activityIds.map((id) => {
                const x = options.activities.find((a) => a.id === id);
                return { key: String(id), label: x ? activityLabel(x.name) : "" };
              })}
              options={options.activities.map((x) => ({ key: String(x.id), label: activityLabel(x.name) }))}
              onAdd={(key) => setActivityIds((l) => toggle(l.filter((id) => id !== Number(key)), Number(key)))}
              onRemove={(key) => setActivityIds((l) => l.filter((id) => id !== Number(key)))}
            />
          </div>
        </div>

        <div className="pad-row pad-notes">
          <label className="pad-label" htmlFor="log-notes">Notes</label>
          <div className="pad-value">
            <MentionTextarea
              id="log-notes"
              className="pad-input pad-textarea"
              value={notes}
              onChange={setNotes}
              friends={options.friends}
              maxLength={2000}
              rows={3}
              placeholder={options.friends.length ? "How did this strain feel? Type @ to tag a friend" : "How did this strain feel?"}
            />
          </div>
        </div>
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
