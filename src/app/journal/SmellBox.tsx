"use client";

import ChipBox from "@/components/ChipBox";
import { MAX_SMELLS } from "@/lib/check-in";

/** Smells and tastes as chips: tap a likely one for this strain, search the rest, or type your own. */
export default function SmellBox({ smells, onChange, likely, all }: { smells: string[]; onChange: (next: string[]) => void; likely: string[]; all: string[] }) {
  const has = (x: string) => smells.some((y) => y.toLowerCase() === x.toLowerCase());
  const full = smells.length >= MAX_SMELLS;
  const add = (raw: string) => {
    const x = raw.trim().slice(0, 30);
    if (x && !full && !has(x)) onChange([...smells, x]);
  };
  const left = likely.filter((x) => !has(x));
  return (
    <div className="smell-box">
      <ChipBox
        label="Smells and tastes"
        max={MAX_SMELLS}
        allowFree
        placeholder={`smells or tastes (up to ${MAX_SMELLS})`}
        selected={smells.map((x) => ({ key: x, label: x }))}
        options={all.map((x) => ({ key: x, label: x }))}
        onAdd={add}
        onRemove={(x) => onChange(smells.filter((y) => y !== x))}
      />
      {left.length > 0 && !full && (
        <div className="chips tight" role="group" aria-label="Common for this strain">
          {left.map((x) => <button key={x} type="button" className="chip" onClick={() => add(x)}>+ {x}</button>)}
        </div>
      )}
    </div>
  );
}
