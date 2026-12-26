"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import StrainPicker, { type Strain } from "@/components/StrainPicker";
import StrainCloud, { type CloudTerpene } from "@/components/StrainCloud";
import CloudButton from "@/components/CloudButton";
import CloudGrid from "@/components/CloudGrid";
import CloudSizePicker, { useCloudSize } from "@/components/CloudSizePicker";
import ToTryIcon from "@/components/icons/ToTryIcon";
import type { CloudSizeChoice } from "@/lib/cloud-size";
import { addToTry, removeFromTry } from "./actions";

export type TryItem = {
  id: number;
  strainId: number;
  name: string;
  addedOn: string;
  recommendedBy: string | null;
  terpenes: CloudTerpene[];
  effects: string[];
};

/**
 * My List to Try (JT's sketch, 2026-12-18): "+≡" adds a strain, the pencil turns on
 * removing, and the clouds shrink from one to four per row as the list grows.
 */
export default function TryList({ items, sizeChoice }: { items: TryItem[]; sizeChoice: CloudSizeChoice }) {
  const router = useRouter();
  const [adding, setAdding] = useState(items.length === 0);
  const [editing, setEditing] = useState(false);
  const [picking, setPicking] = useState<Strain | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, startBusy] = useTransition();
  const { size, choice, choose } = useCloudSize("try", sizeChoice, items.length);
  const canEdit = editing && items.length > 0;

  function add(strain: Strain | null) {
    setPicking(strain);
    if (!strain) return;
    setError(null);
    startBusy(async () => {
      const result = await addToTry(strain.id);
      if (result.error) setError(result.error);
      else setMessage(`${strain.name} is on your list.`);
      setPicking(null);
      router.refresh();
    });
  }

  function remove(item: TryItem) {
    setError(null);
    startBusy(async () => {
      const result = await removeFromTry(item.id);
      if (result.error) setError(result.error);
      else setMessage(`${item.name} is off your list.`);
      router.refresh();
    });
  }

  return (
    <div>
      <div className="cloud-tools">
        <CloudButton onClick={() => setAdding(!adding)} expanded={adding} controls="try-add"><ToTryIcon /> Add</CloudButton>
        {items.length > 0 && (
          <CloudButton onClick={() => setEditing(!editing)} pressed={editing}><span aria-hidden="true">{editing ? "✓" : "✎"}</span> {editing ? "Done" : "Edit"}</CloudButton>
        )}
      </div>
      {adding && (
        <div className="card try-add" id="try-add">
          <h2>Add a strain you want to try</h2>
          <StrainPicker value={picking} onChange={add} />
        </div>
      )}
      {error && <p className="form-error center" role="alert">{error}</p>}
      <p className={message ? "cloud-count" : "sr-only"} role="status">{message}</p>
      {items.length === 0 ? (
        <p className="muted center">Nothing here yet. Strains you add show up here until you log them.</p>
      ) : (
        <>
          <CloudSizePicker choice={choice} onChoose={choose} />
          <CloudGrid size={size} label="Strains to try">
            {items.map((item) => (
              <li key={item.id}>
                <StrainCloud
                  size={size}
                  data={{
                    strainName: item.name,
                    brand: null,
                    dispensaryName: null,
                    city: null,
                    state: null,
                    loggedOn: "",
                    loggedWhen: `Added ${item.addedOn}`,
                    type: null,
                    hearts: null,
                    notes: null,
                    terpenes: item.terpenes,
                    effects: item.effects,
                    smells: [],
                    activities: [],
                  }}
                  top={item.recommendedBy ? <Link href={`/u/${item.recommendedBy}`} className="mention">From @{item.recommendedBy}</Link> : undefined}
                  footer={<Link href={`/journal/new?strain=${item.strainId}`} className="button-primary small-button try-log">Log it</Link>}
                  actions={<button type="button" className="link-button" onClick={() => remove(item)} disabled={busy}>Remove from my list</button>}
                />
                {canEdit && (
                  <button type="button" className="try-remove" onClick={() => remove(item)} disabled={busy} aria-label={`Remove ${item.name}`}>✕</button>
                )}
              </li>
            ))}
          </CloudGrid>
        </>
      )}
    </div>
  );
}
