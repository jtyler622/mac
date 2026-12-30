"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { splitBrand } from "@/lib/brands";
import FavoriteStar from "@/components/FavoriteStar";
import { addStrain } from "@/app/journal/strain-actions";

export type Strain = { id: number; name: string };

/**
 * Search the strain list, or add a new strain name if it isn't there.
 * A brand typed in front ("Jungle Boys Wedding Cake") is passed to onBrand and left out of the strain name.
 */
export default function StrainPicker({
  value,
  onChange,
  onBrand,
  onTyped,
  startWith = "",
}: {
  value: Strain | null;
  onChange: (s: Strain | null) => void;
  onBrand?: (brand: string) => void;
  /** The name typed but not picked yet, so a form can add it when saving. */
  onTyped?: (name: string) => void;
  /** A name to start the search box with, e.g. read off a package. */
  startWith?: string;
}) {
  const [query, setQuery] = useState(startWith);
  const [results, setResults] = useState<Strain[]>([]);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const full = query.trim();
  const split = splitBrand(query);
  const strainText = split ? split.rest : full;
  // A strain whose own name starts with a brand word ("Cookies and Cream") keeps its full name.
  const isWholeName = (s: Strain) => s.name.toLowerCase().includes(full.toLowerCase());
  function choose(s: Strain) {
    if (split && !isWholeName(s)) onBrand?.(split.brand);
    onChange(s);
  }

  useEffect(() => {
    if (strainText.length < 2) return;
    const timer = setTimeout(async () => {
      // Best matches first: exact name, then names starting with it, then the best-known strains.
      const search = async (text: string) => {
        const { data } = await createClient().rpc("search_strains", { query: text, max_results: 8 });
        return { data: (data ?? []) as Strain[] };
      };
      const [whole, rest] = await Promise.all([split ? search(full) : null, search(strainText)]);
      const seen = new Set<number>();
      setResults([...(whole?.data ?? []), ...(rest.data ?? [])].filter((s) => !seen.has(s.id) && seen.add(s.id)).slice(0, 8));
    }, 250);
    return () => clearTimeout(timer);
    // split and full follow from strainText and query.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [strainText, full]);

  async function addNew() {
    setAdding(true);
    setError(null);
    const result = await addStrain(strainText);
    setAdding(false);
    if ("error" in result) {
      setError(result.error);
      return;
    }
    choose(result);
    setQuery("");
    onTyped?.("");
  }

  if (value) {
    return (
      <div className="picked-strain">
        <strong>{value.name}</strong>
        <FavoriteStar strainId={value.id} withLabel />
        <button type="button" className="link-button" onClick={() => onChange(null)}>Change</button>
      </div>
    );
  }

  const q = strainText;
  const shown = q.length >= 2 ? results : [];
  const exact = shown.some((s) => s.name.toLowerCase() === q.toLowerCase());
  return (
    <div className="strain-picker">
      <input
        className="search"
        type="search"
        placeholder="Search strains"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setError(null);
          const sp = splitBrand(e.target.value);
          onTyped?.(sp ? sp.rest : e.target.value.trim());
        }}
        aria-label="Search strains"
        autoFocus={!startWith}
      />
      {q.length >= 2 && (
        <ul className="results">
          {shown.map((s) => (
            <li key={s.id}>
              <button type="button" onClick={() => choose(s)}>
                {s.name}
              </button>
            </li>
          ))}
          {!exact && (
            <li>
              <button type="button" className="add-new" onClick={addNew} disabled={adding}>
                {adding ? "Adding…" : `+ Add “${q}” as a new strain`}
              </button>
            </li>
          )}
        </ul>
      )}
      {error && <p className="form-error" role="alert">{error}</p>}
    </div>
  );
}
