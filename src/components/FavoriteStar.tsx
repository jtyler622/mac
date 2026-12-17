"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

/**
 * ★ / ☆ to add a strain to (or take it off) your Favorite Strains. Up to 3.
 * Without `starred`, it looks up whether the strain is already a favorite.
 */
export default function FavoriteStar({ strainId, starred, withLabel = false }: { strainId: number; starred?: boolean; withLabel?: boolean }) {
  const [on, setOn] = useState<boolean | null>(starred ?? null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const router = useRouter();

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

  return (
    <span className="fav-star-wrap">
      <button
        type="button"
        className={`fav-star ${on ? "on" : ""}`}
        onClick={toggle}
        disabled={busy || on === null}
        aria-pressed={!!on}
        title={on ? "Remove from your favorites" : "Add to your favorites"}
      >
        {on ? "★" : "☆"}
        {withLabel && <span>{on ? " Favorite" : " Add to favorites"}</span>}
      </button>
      {note && <span className="fav-star-note">{note}</span>}
    </span>
  );
}
