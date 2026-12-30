"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { saveSmells } from "../../actions";
import type { CheckInEntry } from "../../entry";
import SmellBox from "../../SmellBox";
import "../../quick-log.css";

export default function SmellForm({ entry }: { entry: CheckInEntry }) {
  const [smells, setSmells] = useState(entry.smells);
  const [error, setError] = useState<string | null>(null);
  const [saving, startSaving] = useTransition();

  function save() {
    setError(null);
    startSaving(async () => {
      const result = await saveSmells(entry.id, smells);
      if (result?.error) setError(result.error);
    });
  }

  return (
    <div className="check-in-form">
      <p className="muted"><strong>{entry.strainName}</strong> is saved. What are you getting from it?</p>
      <SmellBox smells={smells} onChange={setSmells} likely={entry.likelySmells} all={entry.allSmells} />
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="form-actions">
        <Link href={`/journal?posted=1&ask=${entry.id}`} className="button-ghost">Skip</Link>
        <button type="button" className="button-primary" onClick={save} disabled={saving || smells.length === 0}>{saving ? "Saving…" : "Save"}</button>
      </div>
    </div>
  );
}
