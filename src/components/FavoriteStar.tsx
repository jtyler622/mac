"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { needAccount } from "@/components/popups";
import { createClient } from "@/lib/supabase/client";

/**
 * ★ / ☆ to add a strain to (or take it off) your Favorite Strains. Up to 3.
 * Without `starred`, it looks up whether the strain is already a favorite.
 * With `inCloud`, it's the bare star in the middle of a strain cloud (JT, 2026-12-28):
 * filled = one of your favorites, empty = not. Visitors get the "Hey there!" pop-up instead.
 */
export default function FavoriteStar({
  strainId,
  strainName,
  starred,
  withLabel = false,
  inCloud = false,
  signedIn = true,
}: {
  strainId: number;
  strainName?: string;
  starred?: boolean;
  withLabel?: boolean;
  inCloud?: boolean;
  signedIn?: boolean;
}) {
  const [on, setOn] = useState<boolean | null>(starred ?? null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const router = useRouter();

  // The same strain can be on the page twice: starring one updates the other once the page refreshes.
  const [given, setGiven] = useState(starred);
  if (starred !== given) {
    setGiven(starred);
    if (starred !== undefined) setOn(starred);
  }

  useEffect(() => {
    if (starred !== undefined) return;
    let live = true;
    createClient()
      .rpc("my_favorite_strain_ids")
      .then(({ data }) => {
        if (live) setOn(((data ?? []) as number[]).map(Number).includes(strainId));
      });
    return () => {
      live = false;
    };
  }, [strainId, starred]);

  async function toggle() {
    setBusy(true);
    setNote(null);
    const { data, error } = await createClient().rpc("toggle_favorite_strain", { strain: strainId });
    setBusy(false);
    if (error) {
      setNote("Couldn't save that. Try again.");
    } else if (data === "full") {
      setNote("You already have 3 favorites. Unstar one on your profile first.");
    } else {
      setOn(data === "added");
      router.refresh(); // so the profile's Favorite Strains update
    }
  }

  const look = `fav-star${inCloud ? " in-cloud" : ""}${on ? " on" : ""}`;
  if (!signedIn) {
    return (
      <button type="button" onClick={needAccount} className={look} aria-label={`Add ${strainName ?? "this strain"} to your favorites`} title="Add to your favorites">
        ☆
      </button>
    );
  }
  return (
    <span className="fav-star-wrap">
      <button
        type="button"
        className={look}
        onClick={toggle}
        disabled={busy || on === null}
        aria-pressed={!!on}
        aria-label={withLabel ? undefined : `${strainName ?? "This strain"} is one of my favorites`}
        title={on ? "Remove from your favorites" : "Add to your favorites"}
      >
        {on ? "★" : "☆"}
        {withLabel && <span>{on ? " Favorite" : " Add to favorites"}</span>}
      </button>
      <span className="fav-star-note" role="status">{note}</span>
    </span>
  );
}
