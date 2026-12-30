"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import PackageScan from "@/components/PackageScan";
import StrainPicker, { type Strain } from "@/components/StrainPicker";
import { LOG_METHODS, type LogMethod } from "@/lib/check-in";
import { createClient } from "@/lib/supabase/client";
import type { ScanResult } from "@/lib/scan/coa";
import { cleanStrainName, testedText } from "@/lib/scan/strain-name";
import { quickLog } from "./actions";
import { addStrain } from "./strain-actions";
import "./quick-log.css";

/** Today in the visitor's own time zone. */
function localToday() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

/**
 * The quick way to log (JT, 2026-12-29): scan the package or type the strain's name, then one tap saves it.
 * New names are added on their own (JT, 2026-12-30), and we ask how it felt later.
 */
export default function QuickLog({ initial }: { initial: Strain | null }) {
  const [strain, setStrain] = useState<Strain | null>(initial);
  const [typed, setTyped] = useState("");
  const [brand, setBrand] = useState("");
  const [scan, setScan] = useState<ScanResult | null>(null);
  // Each scan starts the name box over with what it read; the count makes the same name twice work too.
  const [scanned, setScanned] = useState({ count: 0, name: "", picked: false });
  const [tapped, setTapped] = useState<LogMethod | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, startSaving] = useTransition();

  async function applyScan(r: ScanResult) {
    setError(null);
    setScan(r);
    // A strain picked by hand stays; one from an earlier scan makes way for this package's.
    if (strain && !scanned.picked) return;
    const name = r.strain ? cleanStrainName(r.strain) : "";
    if (name.length < 2) return;
    const { data } = await createClient().rpc("search_strains", { query: name, max_results: 8 });
    // Only the very same name counts: "Super Lemon Cherry Gelato" isn't "Cherry Gelato".
    const hit = ((data ?? []) as Strain[]).find((s) => s.name.toLowerCase() === name.toLowerCase()) ?? null;
    setStrain(hit);
    setTyped(hit ? "" : name);
    setScanned((s) => ({ count: s.count + 1, name: hit ? "" : name, picked: Boolean(hit) }));
  }

  function save(method: LogMethod) {
    if (!strain && typed.length < 2) {
      setError("Scan a package or type a strain first.");
      return;
    }
    setError(null);
    setTapped(method);
    startSaving(async () => {
      let picked = strain;
      let useBrand = scan?.brand || brand;
      if (!picked) {
        const added = await addStrain(typed);
        if ("error" in added) {
          setError(added.error);
          return;
        }
        picked = added;
        useBrand ||= added.brand ?? "";
        setStrain(added);
      }
      const result = await quickLog({
        strainId: picked.id, method, today: localToday(), brand: useBrand,
        scan: scan && { coaUrl: scan.coaUrl, testedOn: scan.testedOn, batch: scan.batch, terpenes: scan.terpenes },
      });
      if (result?.error) setError(result.error);
    });
  }

  const terpenes = scan?.terpenes.slice(0, 6).length ?? 0;
  const found = [scan?.brand, terpenes && `${terpenes} terpene${terpenes === 1 ? "" : "s"}`].filter(Boolean);
  const noName = !strain && typed.length < 2;

  return (
    <div className="quick-log">
      <div>
        <p className="muted">Scan the package, or type the name.</p>
        <PackageScan onResult={applyScan} onStart={() => setScan(null)} />
        {scan && (
          <p className="log-hint scan-note" role="status">
            {found.length ? `From the package: ${found.join(", ")}.` : "The package didn't tell us much."}
            {testedText(scan.testedOn)}{scan.note && ` ${scan.note}`}{noName && " Type the strain's name below."}{" "}
            {scan.coaUrl && <a href={scan.coaUrl} target="_blank" rel="noopener noreferrer nofollow">See the lab report</a>}
          </p>
        )}
      </div>
      <div className="legal-pad">
        <div className="pad-row">
          <span className="pad-label" id="quick-strain">Strain</span>
          <div className="pad-value log-strain" aria-labelledby="quick-strain" role="group">
            <StrainPicker
              key={scanned.count}
              startWith={scanned.name}
              focus={false}
              value={strain}
              onChange={(s) => { setStrain(s); setTyped(""); setScanned((x) => ({ ...x, picked: false })); }}
              onBrand={setBrand}
              onTyped={(t) => { setTyped(t); setBrand(""); }}
              newHint="New one! We'll add it for you."
            />
          </div>
        </div>
      </div>
      <div className="quick-methods" role="group" aria-label="Save as">
        {LOG_METHODS.map((m) => (
          <button key={m.key} type="button" className="quick-method" onClick={() => save(m.key)} disabled={saving}>
            <span aria-hidden="true">{m.icon}</span>
            {saving && tapped === m.key ? "Saving…" : m.label}
          </button>
        ))}
      </div>
      <p className="muted small">One tap saves it. We&apos;ll ask how you feel later.</p>
      {error && <p className="form-error" role="alert">{error}</p>}
      <p className="quick-links">
        <Link href={`/journal/new?full=1${strain ? `&strain=${strain.id}` : ""}`}>Add every detail</Link>
        <Link href="/journal">Cancel</Link>
      </p>
    </div>
  );
}
