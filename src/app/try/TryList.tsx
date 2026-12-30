"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import StrainPicker, { type Strain } from "@/components/StrainPicker";
import StrainCloud, { cloudDate, type CloudTerpene } from "@/components/StrainCloud";
import CloudButton from "@/components/CloudButton";
import CloudGrid from "@/components/CloudGrid";
import CloudSizePicker, { useCloudSize } from "@/components/CloudSizePicker";
import ToTryIcon from "@/components/icons/ToTryIcon";
import { CLOUD_SIZES, type CloudSizeChoice } from "@/lib/cloud-size";
import { strainLooks } from "@/lib/cloud-look";
import { addStrain } from "@/app/journal/strain-actions";
import { addToTry, removeFromTry } from "./actions";
import { NEARBY_MILES, awayText, nearestShops, useMyLocation, type StrainShop } from "./nearby";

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
 * Each cloud suggests the nearest dispo where someone else logged that strain lately.
 */
export default function TryList({ items, shops, sizeChoice }: { items: TryItem[]; shops: StrainShop[]; sizeChoice: CloudSizeChoice }) {
  const router = useRouter();
  const [adding, setAdding] = useState(items.length === 0);
  const [editing, setEditing] = useState(false);
  const [picking, setPicking] = useState<Strain | null>(null);
  const [typed, setTyped] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, startBusy] = useTransition();
  const { size, choice, choose } = useCloudSize("try", sizeChoice, items.length);
  const { here, state: located, find } = useMyLocation(shops.length > 0);
  const nearby = useMemo(() => (here ? nearestShops(shops, here) : null), [shops, here]);
  const looks = strainLooks(
    items.map((t) => ({ type: null, notes: null, terpenes: t.terpenes, effects: t.effects, activities: [] })),
    CLOUD_SIZES.find((s) => s.size === size)?.perRow,
    false, // not logs yet, so a missing detail says nothing
  );
  const canEdit = editing && items.length > 0;

  function add(strain: Strain | null) {
    setPicking(strain);
    if (!strain) return;
    save(strain);
  }

  /** Saves a strain from the list, or the name as typed. */
  function save(strain: Strain | null) {
    setError(null);
    startBusy(async () => {
      if (!strain) {
        const added = await addStrain(typed);
        if ("error" in added) return setError(added.error);
        strain = added;
        setPicking(added); // clears the search box
      }
      setTyped("");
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
          <form onSubmit={(e) => { e.preventDefault(); if (!picking && typed.length >= 2) save(null); }}>
            <StrainPicker value={picking} onChange={add} onTyped={setTyped} newHint="New one! We'll add it for you." />
            {!picking && typed.length >= 2 && (
              <button type="submit" className="button-primary try-save" disabled={busy}>{busy ? "Adding…" : "Add to my list"}</button>
            )}
          </form>
        </div>
      )}
      {error && <p className="form-error center" role="alert">{error}</p>}
      <p className={message ? "cloud-count" : "sr-only"} role="status">{message}</p>
      {items.length === 0 ? (
        <p className="muted center">Nothing here yet. Strains you add show up here until you log them.</p>
      ) : (
        <>
          <CloudSizePicker choice={choice} onChoose={choose} />
          {shops.length > 0 && (
            <div className="dispo-ask">
              {!nearby && located !== "off" && (
                <button type="button" className="button-ghost" onClick={find} disabled={located === "finding"}>
                  📍 {located === "finding" ? "Finding dispos near you…" : "Suggest dispos near me"}
                </button>
              )}
              <p role="status" className="muted small">
                {located === "off"
                  ? "We couldn't get your location. Allow it in your browser's site settings to see dispos near you."
                  : nearby
                    ? nearby.size > 0
                      ? `📍 Found a dispo near you for ${nearby.size} of ${items.length} ${items.length === 1 ? "strain" : "strains"}. Tap a cloud to see who logged it there.`
                      : `Nobody has logged these within ${NEARBY_MILES} miles of you lately.`
                    : "Uses your location on this device only. We don't store it."}
              </p>
            </div>
          )}
          <CloudGrid size={size} label="Strains to try">
            {items.map((item, i) => {
              const near = nearby?.get(item.strainId);
              return (
              <li key={item.id}>
                <StrainCloud
                  size={size}
                  look={looks[i]}
                  seed={item.strainId}
                  hint={near && `${awayText(near.away)} · ${near.shop.shop}`}
                  extra={near && <SuggestedDispo {...near} />}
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
              );
            })}
          </CloudGrid>
        </>
      )}
    </div>
  );
}

/** The nearest licensed shop where someone logged the strain, linked to their post. */
function SuggestedDispo({ shop, away }: { shop: StrainShop; away: number }) {
  return (
    <div className="sc-dispo">
      <strong>Suggested dispo</strong>
      <span>📍 {shop.shop}{shop.city && `, ${shop.city}`} · {awayText(away)}</span>
      <Link href={`/log/${shop.log_id}`}>See @{shop.username}&apos;s post from {cloudDate(shop.logged_on)}</Link>
      <small>Call first to check they still have it.</small>
    </div>
  );
}
