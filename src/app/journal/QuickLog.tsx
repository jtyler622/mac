"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import StrainPicker, { type Strain } from "@/components/StrainPicker";
import { LOG_METHODS, type LogMethod } from "@/lib/check-in";
import { quickLog } from "./actions";
import { addStrain } from "./strain-actions";
import "./quick-log.css";

/** Today in the visitor's own time zone. */
function localToday() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

/** The quick way to log (JT, 2026-12-29): the strain's name, then one tap saves it. We ask how it felt later. */
export default function QuickLog({ initial }: { initial: Strain | null }) {
  const [strain, setStrain] = useState<Strain | null>(initial);
  const [typed, setTyped] = useState("");
  const [tapped, setTapped] = useState<LogMethod | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, startSaving] = useTransition();

  function save(method: LogMethod) {
    if (!strain && typed.length < 2) {
      setError("Type or pick a strain first.");
      return;
    }
    setError(null);
    setTapped(method);
    startSaving(async () => {
      let picked = strain;
      if (!picked) {
        const added = await addStrain(typed);
        if ("error" in added) {
          setError(added.error);
          return;
        }
        picked = added;
        setStrain(added);
      }
      const result = await quickLog({ strainId: picked.id, method, today: localToday() });
      if (result?.error) setError(result.error);
    });
  }

  return (
    <div className="quick-log">
      <div className="legal-pad">
        <div className="pad-row">
          <span className="pad-label" id="quick-strain">Strain</span>
          <div className="pad-value log-strain" aria-labelledby="quick-strain" role="group">
            <StrainPicker value={strain} onChange={setStrain} onTyped={setTyped} />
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
        <Link href={`/journal/new?full=1${strain ? `&strain=${strain.id}` : ""}`}>Add every detail or scan a package</Link>
        <Link href="/journal">Cancel</Link>
      </p>
    </div>
  );
}
