"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export type EditableFavorite = { strainId: number; name: string; source: string };
type Named = { id: number; name: string };

/**
 * "My Favorites" at the top of the Strain Journal: up to 3 starred strains.
 * ✕ takes one off; "Change" opens a search to put a new favorite in its place.
 * Earned favorites (5 hearts twice) show too but can't be removed by hand.
 */
export default function FavoritesEditor({ favorites }: { favorites: EditableFavorite[] }) {
  const router = useRouter();
  const [replacing, setReplacing] = useState<number | null>(null); // strainId being swapped out, or 0 for an empty slot
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Named[]>([]);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const picked = favorites.filter((f) => f.source === "picked");
  const shown = favorites.slice(0, 3);
  const open = replacing !== null;

  useEffect(() => {
    const q = query.trim();
    if (!open || q.length < 2) return;
    const timer = setTimeout(async () => {
      const { data } = await createClient().rpc("search_strains", { query: q, max_results: 6 });
      setResults((data as Named[] | null) ?? []);
    }, 250);
    return () => clearTimeout(timer);
  }, [query, open]);

  async function toggle(strainId: number) {
    const { data, error } = await createClient().rpc("toggle_favorite_strain", { strain: strainId });
    if (error) throw error;
    return data as string;
  }

  async function remove(strainId: number) {
    setBusy(true);
    setNote(null);
    try {
      await toggle(strainId);
      router.refresh();
    } catch {
      setNote("Couldn't save that. Try again.");
    }
    setBusy(false);
  }

  async function choose(s: Named) {
    setBusy(true);
    setNote(null);
    try {
      if (favorites.some((f) => f.strainId === s.id && f.source === "picked")) {
        setNote(`${s.name} is already a favorite.`);
      } else {
        if (replacing) await toggle(replacing);
        const result = await toggle(s.id);
        if (result === "full") setNote("You already have 3 favorites. Change one of them instead.");
        close();
        router.refresh();
      }
    } catch {
      setNote("Couldn't save that. Try again.");
    }
    setBusy(false);
  }

  function close() {
    setReplacing(null);
    setQuery("");
    setResults([]);
  }

  const list = query.trim().length >= 2 ? results : [];

  return (
    <section className="fav-editor" aria-label="My favorite strains">
      <div className="fav-editor-head">
        <h2>My Favorites</h2>
        <span className="muted small">Up to 3 · they show on your profile</span>
      </div>
      <ul className="fav-editor-row">
        {shown.map((f) => (
          <li key={f.strainId} className={`fav-cloud ${replacing === f.strainId ? "replacing" : ""}`}>
            <span className="fav-cloud-star" aria-hidden="true">★</span>
            <strong>{f.name}</strong>
            {f.source === "picked" ? (
              <span className="fav-cloud-actions">
                <button type="button" className="link-button" disabled={busy} onClick={() => setReplacing(f.strainId)}>
                  Change
                </button>
                <button type="button" className="chip-x" disabled={busy} aria-label={`Remove ${f.name} from favorites`} onClick={() => remove(f.strainId)}>
                  ×
                </button>
              </span>
            ) : (
              <small className="muted">from your 5-heart logs</small>
            )}
          </li>
        ))}
        {picked.length < 3 && shown.length < 3 && (
          <li className="fav-cloud empty">
            <button type="button" className="link-button" disabled={busy} onClick={() => setReplacing(0)}>
              + Add a favorite
            </button>
          </li>
        )}
      </ul>
      {open && (
        <div className="fav-editor-search">
          <input
            className="search cloud-search"
            type="search"
            autoFocus
            placeholder={replacing ? "Search for the new favorite" : "Search strains"}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search strains"
          />
          {list.length > 0 && (
            <div className="chips">
              {list.map((s) => (
                <button key={s.id} type="button" className="chip cloud-chip" disabled={busy} onClick={() => choose(s)}>
                  {s.name}
                </button>
              ))}
            </div>
          )}
          <button type="button" className="link-button small" onClick={close}>
            Cancel
          </button>
        </div>
      )}
      {note && <p className="fav-star-note">{note}</p>}
    </section>
  );
}
