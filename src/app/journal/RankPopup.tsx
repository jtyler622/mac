"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import CloudShape from "@/components/CloudShape";
import Hearts from "@/components/Hearts";
import { placeRank } from "./actions";

export type RankLog = { id: number; name: string; loggedOn: string; hearts: number };

function shortDate(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return `${m}/${d}/${String(y).slice(2)}`;
}

/**
 * "Which Do You Like More?" (Beli-style). The new log is compared with the person's other logs
 * that have the same hearts, best first, halving the list each time, so 7 logs take at most 3 picks.
 * "Can't Decide" puts it level with the one shown. Closing leaves it unplaced.
 */
export default function RankPopup({ log, others }: { log: RankLog; others: RankLog[] }) {
  const router = useRouter();
  // The new log belongs somewhere in others[lo..hi]; hi = others.length means "below all of them".
  const [lo, setLo] = useState(0);
  const [hi, setHi] = useState(others.length);
  const [picks, setPicks] = useState(0);
  const [open, setOpen] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, startSaving] = useTransition();
  const mid = Math.floor((lo + hi) / 2);
  const rival = others[mid];
  const maxPicks = Math.ceil(Math.log2(others.length + 1));

  function close() {
    setOpen(false);
    router.replace("/journal", { scroll: false });
  }

  function save(place: { above: number | null; below: number | null; tiedWith: number | null }) {
    startSaving(async () => {
      const res = await placeRank(log.id, place);
      if (res.error) setError(res.error);
      else {
        setOpen(false);
        router.replace("/journal?sort=top", { scroll: false });
        router.refresh();
      }
    });
  }

  function choose(newIsBetter: boolean) {
    const [nextLo, nextHi] = newIsBetter ? [lo, mid] : [mid + 1, hi];
    setPicks(picks + 1);
    if (nextLo >= nextHi) {
      save({ above: others[nextLo - 1]?.id ?? null, below: others[nextLo]?.id ?? null, tiedWith: null });
    } else {
      setLo(nextLo);
      setHi(nextHi);
    }
  }

  if (!open || !rival) return null;
  const card = (l: RankLog, newIsBetter: boolean) => (
    <button type="button" className="rank-choice" disabled={saving} onClick={() => choose(newIsBetter)}>
      <CloudShape />
      <span className="rank-choice-text">
        <strong>{l.name}</strong>
        <span className="small">{shortDate(l.loggedOn)}</span>
        <Hearts value={l.hearts} />
      </span>
    </button>
  );

  return (
    <div className="rank-backdrop" role="dialog" aria-modal="true" aria-labelledby="rank-title">
      <div className="rank-popup">
        <CloudShape className="rank-cloud" />
        <button type="button" className="rank-close" onClick={close} aria-label="Skip for now">✕</button>
        <div className="rank-inner">
          <h2 id="rank-title">Which Do You Like More?</h2>
          <p className="muted small">
            Both got {log.hearts} {log.hearts === 1 ? "heart" : "hearts"}. Pick {picks + 1} of up to {maxPicks}.
          </p>
          <div className="rank-pair">
            {card(log, true)}
            <span className="rank-or">or</span>
            {card(rival, false)}
          </div>
          <button
            type="button"
            className="rank-tie"
            disabled={saving}
            onClick={() => save({ above: null, below: null, tiedWith: rival.id })}
          >
            Can&apos;t Decide
          </button>
          {error && <p className="form-error">{error}</p>}
        </div>
      </div>
    </div>
  );
}
