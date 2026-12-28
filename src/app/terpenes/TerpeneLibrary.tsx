"use client";

import { useState } from "react";
import Link from "next/link";
import PhotoCloud from "@/components/PhotoCloud";
import { terpeneColor, terpeneTheme } from "@/lib/colors";
import { terpeneClouds, type TerpeneCloud } from "@/lib/terpene-cloud";
import { terpeneHref, type LibraryTerpene } from "@/lib/terpenes";

/** Every terpene as a cloud card, with an "I want to feel…" filter to discover which terpenes match. */
export default function TerpeneLibrary({ terpenes, feelings }: { terpenes: LibraryTerpene[]; feelings: string[] }) {
  const [want, setWant] = useState<string | null>(null);
  const shown = want ? terpenes.filter((t) => t.known_for.includes(want) || t.my_feelings.includes(want)) : terpenes;
  const preferred = shown.filter((t) => t.in_my_profile);
  const others = shown.filter((t) => !t.in_my_profile);
  const clouds = terpeneClouds([...preferred, ...others]);
  const usable = feelings.filter((f) => terpenes.some((t) => t.known_for.includes(f)));

  return (
    <>
      <section className="want-to-feel" aria-label="Find terpenes by feeling">
        <p className="label">I want to feel…</p>
        <div className="chips">
          {usable.map((f) => (
            <button
              key={f}
              type="button"
              className={`chip cloud-chip ${want === f ? "selected" : ""}`}
              aria-pressed={want === f}
              onClick={() => setWant(want === f ? null : f)}
            >
              {f}
            </button>
          ))}
        </div>
        {want && (
          <p className="small want-result">
            <strong>{shown.length}</strong> terpene{shown.length === 1 ? " is" : "s are"} known for feeling <strong>{want}</strong>
            {shown.some((t) => t.my_feelings.includes(want)) ? ", including ones that did it for you" : ""}.
          </p>
        )}
      </section>

      {/* The marker around the member's own terpenes (JT, 2026-12-27). */}
      {preferred.length > 0 && (
        <section className="terp-preferred" aria-labelledby="terp-preferred">
          <h2 id="terp-preferred">Your preferred terpenes</h2>
          <div className="terp-library">
            {preferred.map((t, i) => <TerpeneCard key={t.terpene_id} t={t} want={want} cloud={clouds[i]} />)}
          </div>
        </section>
      )}
      <div className="terp-library">
        {others.map((t, i) => <TerpeneCard key={t.terpene_id} t={t} want={want} cloud={clouds[preferred.length + i]} />)}
      </div>
    </>
  );
}

/** A small version of the cloud on the terpene's own page (JT, 2026-12-28). */
function TerpeneCard({ t, want, cloud }: { t: LibraryTerpene; want: string | null; cloud: TerpeneCloud }) {
  return (
    <Link href={terpeneHref(t.name)} className={`terp-card ${cloud.shape} size-${cloud.size}`} style={terpeneTheme(t.color) as React.CSSProperties}>
      <PhotoCloud shape={cloud.shape} id={`terp-cloud-${t.terpene_id}`} color={terpeneColor(t.color)} seed={t.terpene_id} />
      <span className="terp-card-body">
        <strong className="terp-card-name">{t.name}</strong>
        <span className="terp-card-smell">Smells: {t.smells.join(", ").toLowerCase() || "—"}</span>
        {t.my_logs > 0 ? (
          <span className="terp-card-you">
            For you: in {t.my_logs} log{t.my_logs === 1 ? "" : "s"}
            {t.my_avg_hearts ? ` · ${Number(t.my_avg_hearts)}♥ avg` : ""}
            {t.my_feelings.length > 0 ? <span className="terp-card-felt"> · felt {t.my_feelings.join(", ")}</span> : null}
          </span>
        ) : (
          <span className="terp-card-you none">Not in your journal yet</span>
        )}
        <span className="terp-card-known">
          {t.known_for.map((k) => (
            <span key={k} className={`sc-puff ${want === k ? "hit" : ""}`}>{want === k ? "✓ " : ""}{k}</span>
          ))}
        </span>
      </span>
    </Link>
  );
}
