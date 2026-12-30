"use client";

import CloudGrid from "@/components/CloudGrid";
import { useAreaSize } from "@/components/CloudSizeArea";
import LogCard, { type LogCardData } from "@/components/LogCard";
import { strainLooks } from "@/lib/cloud-look";
import { cloudsPerRow } from "@/lib/cloud-size";

export type LogRow = { card: LogCardData; matching_terpenes: string[] };

/** Strain logs from other people, at the size picked for the page (CloudSizeArea). */
export default function LogGrid({ rows, label, myId, favorites, showHigh = false }: { rows: LogRow[]; label: string; myId: string | null; favorites: number[]; showHigh?: boolean }) {
  const size = useAreaSize();
  const looks = strainLooks(rows.map((r) => r.card), cloudsPerRow(size));
  return (
    <CloudGrid size={size} label={label}>
      {rows.map((r, i) => (
        <li key={r.card.log_id}>
          <LogCard log={r.card} matching={r.matching_terpenes} myId={myId} favorites={favorites} showHigh={showHigh} size={size} look={looks[i]} />
        </li>
      ))}
    </CloudGrid>
  );
}
