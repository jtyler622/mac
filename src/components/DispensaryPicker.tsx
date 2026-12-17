"use client";

import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type Shop = { id: number; name: string; address: string | null; city: string | null; state: string | null; lat: number | null; lng: number | null };
type Point = { lat: number; lng: number };

// Miles between two points (good enough for sorting nearby shops).
function miles(a: Point, b: Point) {
  const r = (d: number) => (d * Math.PI) / 180;
  const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2;
  return 3959 * 2 * Math.asin(Math.sqrt(h));
}

/**
 * Dispensary name box with auto-fill. Typing "Buzzy" lists matching licensed shops, nearest first
 * (using the browser's location if the visitor allows it, otherwise the state they typed).
 * Picking one (or typing a shop's full name) fills in the city and state. Any other name can still be typed freely.
 */
export default function DispensaryPicker({
  value,
  onChange,
  onPick,
  state,
  placeholder = "Start typing, e.g. Buzzy",
}: {
  placeholder?: string;
  value: string;
  onChange: (name: string) => void;
  onPick: (shop: { name: string; city: string; state: string }) => void;
  state: string;
}) {
  const [results, setResults] = useState<Shop[]>([]);
  const [open, setOpen] = useState(false);
  const [here, setHere] = useState<Point | null>(null);
  const [picked, setPicked] = useState<Shop | null>(null);
  const asked = useRef(false);

  function askLocation() {
    if (asked.current || !("geolocation" in navigator)) return;
    asked.current = true;
    navigator.geolocation.getCurrentPosition(
      (p) => setHere({ lat: p.coords.latitude, lng: p.coords.longitude }),
      () => {},
      { maximumAge: 60 * 60 * 1000, timeout: 10000 },
    );
  }

  useEffect(() => {
    const q = value.trim();
    if (q.length < 2 || picked?.name === value) return;
    const timer = setTimeout(async () => {
      const escaped = q.replace(/[\\%_]/g, (c) => `\\${c}`);
      const { data } = await createClient()
        .from("dispensaries")
        .select("id, name, address, city, state, lat, lng")
        .ilike("name", `%${escaped}%`)
        .limit(60);
      setResults(data ?? []);
    }, 200);
    return () => clearTimeout(timer);
  }, [value, picked]);

  const q = value.trim().toLowerCase();
  const myState = state.trim().toLowerCase();
  const score = (s: Shop) => {
    const startsWord = s.name.toLowerCase().split(/\s+/).some((w) => w.startsWith(q)) ? 0 : 1;
    const dist = here && s.lat != null && s.lng != null ? miles(here, { lat: s.lat, lng: s.lng }) : null;
    const sameState = myState && s.state?.toLowerCase() === myState ? 0 : 1;
    return [startsWord, dist ?? 100000 + sameState, s.name.toLowerCase()] as const;
  };
  const shown = q.length >= 2
    ? [...results].sort((a, b) => {
        const [x, y] = [score(a), score(b)];
        return x[0] - y[0] || x[1] - y[1] || x[2].localeCompare(y[2]);
      }).slice(0, 8)
    : [];

  function pick(s: Shop) {
    setPicked(s);
    setOpen(false);
    onChange(s.name);
    onPick({ name: s.name, city: s.city ?? "", state: s.state ?? "" });
  }

  return (
    <div className="shop-picker">
      <input
        value={value}
        onChange={(e) => {
          setPicked(null);
          onChange(e.target.value);
          setOpen(true);
        }}
        onFocus={() => {
          askLocation();
          setOpen(true);
        }}
        onBlur={() => {
          // Typed the full name without picking from the list? Pick the matching shop (nearest first)
          // so the city and state still fill in.
          const exact = picked ? [] : shown.filter((s) => s.name.toLowerCase() === q);
          setTimeout(() => {
            setOpen(false);
            if (exact.length > 0) pick(exact[0]);
          }, 150);
        }}
        maxLength={80}
        placeholder={placeholder}
        aria-label="Dispensary"
        autoComplete="off"
        role="combobox"
        aria-expanded={open && shown.length > 0}
        aria-controls="shop-results"
        aria-autocomplete="list"
      />
      {open && shown.length > 0 && (
        <ul className="results" id="shop-results" role="listbox">
          {shown.map((s) => {
            const dist = here && s.lat != null && s.lng != null ? miles(here, { lat: s.lat, lng: s.lng }) : null;
            return (
              <li key={s.id} role="option" aria-selected={false}>
                <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => pick(s)}>
                  <strong>{s.name}</strong>
                  <span className="muted">
                    {[s.address, s.city, s.state].filter(Boolean).join(", ")}
                    {dist !== null && ` · ${dist < 10 ? dist.toFixed(1) : Math.round(dist)} mi`}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {picked?.address && <p className="hint">📍 {[picked.address, picked.city, picked.state].filter(Boolean).join(", ")}</p>}
    </div>
  );
}
