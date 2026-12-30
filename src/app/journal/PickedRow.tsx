"use client";

import { useState } from "react";
import Link from "next/link";
import FluffyCloud from "@/components/FluffyCloud";
import ToTryButton from "@/components/ToTryButton";
import { terpeneTheme } from "@/lib/colors";
import { terpeneHref } from "@/lib/terpenes";

export type Pick = {
  strain_id: number;
  name: string;
  terpenes: { name: string; color: string | null; mine: boolean }[];
  feelings: string[];
  similar_to: string | null;
  method_fans: number | null;
};

/**
 * The row of clouds. It keeps the picks it opened with, so a strain just added to the list stays
 * put with its ✓ instead of vanishing; the next visit brings fresh picks.
 */
export default function PickedRow({ picks }: { picks: Pick[] }) {
  const [shown] = useState(picks);
  return (
    <ul className="picked-row" tabIndex={0} aria-labelledby="picked-title">
      {shown.map((p) => (
        <li key={p.strain_id} className="picked-cloud">
          <FluffyCloud width={220} height={200} seed={p.strain_id} />
          <div className="picked-body">
            <div className="picked-name">
              <h3>{p.name}</h3>
              <ToTryButton strainId={p.strain_id} strainName={p.name} onList={false} signedIn />
            </div>
            <ul className="picked-terps" aria-label="Usual terpenes">
              {p.terpenes.map((t) => (
                <li key={t.name} className={t.mine ? "mine" : undefined} style={terpeneTheme(t.color) as React.CSSProperties}>
                  <Link href={terpeneHref(t.name)}>
                    {t.mine && <span aria-hidden="true">✓ </span>}{t.name}
                    {t.mine && <span className="sr-only"> (on your Terpene Profile)</span>}
                  </Link>
                </li>
              ))}
            </ul>
            {p.feelings.length > 0 && <p>May feel: <strong>{p.feelings.join(", ")}</strong></p>}
            {p.similar_to && <p>Similar to <strong>{p.similar_to}</strong>, which you love</p>}
            {p.method_fans && <p>Loved by {p.method_fans} members who consume like you</p>}
          </div>
        </li>
      ))}
    </ul>
  );
}
