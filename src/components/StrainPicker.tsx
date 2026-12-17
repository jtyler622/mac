"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

export type Strain = { id: number; name: string };

/** Search the strain list, or add a new strain name if it isn't there. */
export default function StrainPicker({ value, onChange }: { value: Strain | null; onChange: (s: Strain | null) => void }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Strain[]>([]);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) return;
    const timer = setTimeout(async () => {
      const escaped = q.replace(/[\\%_]/g, (c) => `\\${c}`);
      const { data } = await createClient()
        .from("strains")
        .select("id, name")
        .ilike("name", `%${escaped}%`)
        .order("name")
        .limit(8);
      setResults(data ?? []);
    }, 250);
    return () => clearTimeout(timer);
  }, [query]);

  async function addNew() {
    setAdding(true);
    setError(null);
    const name = query.trim().replace(/\s+/g, " ");
    const { data, error: rpcError } = await createClient().rpc("add_strain", { strain_name: name });
    setAdding(false);
    if (rpcError || !data) {
      setError("We couldn't add that strain. Names are 2 to 60 characters.");
      return;
    }
    onChange({ id: Number(data), name });
    setQuery("");
  }

  if (value) {
    return (
      <div className="picked-strain">
        <strong>{value.name}</strong>
        <button type="button" className="link-button" onClick={() => onChange(null)}>Change</button>
      </div>
    );
  }

  const q = query.trim();
  const shown = q.length >= 2 ? results : [];
  const exact = shown.some((s) => s.name.toLowerCase() === q.toLowerCase());
  return (
    <div className="strain-picker">
      <input
        className="search"
        type="search"
        placeholder="Search strains"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        aria-label="Search strains"
        autoFocus
      />
      {q.length >= 2 && (
        <ul className="results">
          {shown.map((s) => (
            <li key={s.id}>
              <button type="button" onClick={() => onChange(s)}>{s.name}</button>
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
