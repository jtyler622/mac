"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import StrainPicker, { type Strain } from "@/components/StrainPicker";
import { addToTry, removeFromTry } from "./actions";

export type TryItem = { id: number; strainId: number; name: string; addedOn: string; recommendedBy: string | null };

export default function TryList({ items }: { items: TryItem[] }) {
  const router = useRouter();
  const [picking, setPicking] = useState<Strain | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, startBusy] = useTransition();

  function add(strain: Strain | null) {
    setPicking(strain);
    if (!strain) return;
    setError(null);
    startBusy(async () => {
      const result = await addToTry(strain.id);
      if (result.error) setError(result.error);
      setPicking(null);
      router.refresh();
    });
  }

  function remove(id: number) {
    startBusy(async () => {
      const result = await removeFromTry(id);
      if (result.error) setError(result.error);
      router.refresh();
    });
  }

  return (
    <div className="try">
      <div className="card try-add">
        <h2>Add a strain you want to try</h2>
        <StrainPicker value={picking} onChange={add} />
        {error && <p className="form-error" role="alert">{error}</p>}
      </div>
      {items.length === 0 ? (
        <p className="muted center">Nothing here yet. Strains you add show up here until you log them.</p>
      ) : (
        <ul className="try-items">
          {items.map((item) => (
            <li key={item.id} className="card try-item">
              <div>
                <h3>{item.name}</h3>
                <p className="muted small">
                  {item.recommendedBy ? `Recommended by @${item.recommendedBy}` : `Added ${item.addedOn}`}
                </p>
              </div>
              <div className="try-actions">
                <Link href={`/journal/new?strain=${item.strainId}`} className="button-primary small-button">Log it</Link>
                <button type="button" className="link-button" onClick={() => remove(item.id)} disabled={busy}>
                  Remove
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
