"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { splitBrand } from "@/lib/brands";
import FavoriteStar from "@/components/FavoriteStar";

export type Strain = { id: number; name: string };

/**
 * Search the strain list. A name that isn't there needs no extra step (JT, 2026-12-30): the form passes
 * what onTyped gave it to addStrain when saving.
 * A brand typed in front ("Jungle Boys Wedding Cake") is passed to onBrand and left out of the strain name.
 */
export default function StrainPicker({
  value,
  onChange,
  onBrand,
  onTyped,
  startWith = "",
  focus = true,
  newHint = "New one! We'll add it when you save.",
}: {
  value: Strain | null;
  onChange: (s: Strain | null) => void;
  onBrand?: (brand: string) => void;
  /** What was typed but not picked yet, brand and all, so the form can add it with addStrain when saving. */
  onTyped?: (name: string) => void;
  /** A name to start the search box with, e.g. read off a package. */
  startWith?: string;
  /** Put the cursor in the box right away. */
  focus?: boolean;
  /** Shown under a name that isn't on the list. */
  newHint?: string;
}) {
  const [query, setQuery] = useState(startWith);
  const [results, setResults] = useState<Strain[]>([]);
  const [searched, setSearched] = useState("");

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
      setSearched(strainText);
    }, 250);
    return () => clearTimeout(timer);
    // split and full follow from strainText and query.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [strainText, full]);

  // Once a strain is settled, the box starts empty the next time it shows.
  if (value && query) setQuery("");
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
  const same = (name: string, text: string) => name.toLowerCase() === text.replace(/\s+/g, " ").toLowerCase();
  const isNew = q.length >= 2 && searched === q && !shown.some((s) => same(s.name, q) || same(s.name, full));
  return (
    <div className="strain-picker">
      <input
        className="search"
        type="search"
        placeholder="Search strains"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          onTyped?.(e.target.value.trim());
        }}
        aria-label="Search strains"
        autoFocus={focus && !startWith}
      />
      {shown.length > 0 && (
        <ul className="results">
          {shown.map((s) => (
            <li key={s.id}>
              <button type="button" onClick={() => choose(s)}>
                {s.name}
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className={isNew ? "pad-hint new-strain" : "sr-only"} role="status">{isNew ? newHint : ""}</p>
    </div>
  );
}
