"use client";

import { useState } from "react";
import { CLOUD_SIZES, autoCloudSize, cloudSizeCookie, type CloudList, type CloudSize, type CloudSizeChoice } from "@/lib/cloud-size";

/** The size to draw `count` clouds at (auto never goes below `smallest`), plus the person's own choice, which is remembered for a year. */
export function useCloudSize(list: CloudList, initial: CloudSizeChoice, count: number, smallest?: CloudSize) {
  const [choice, setChoice] = useState(initial);
  const size: CloudSize = choice === "auto" ? autoCloudSize(count, smallest) : choice;
  function choose(next: CloudSizeChoice) {
    setChoice(next);
    document.cookie = `${cloudSizeCookie(list)}=${next}; path=/; max-age=31536000; samesite=lax`;
  }
  return { size, choice, choose };
}

/** "Clouds per row: Auto 1 2 3 4". Auto shrinks the clouds as the list grows. */
export default function CloudSizePicker({ choice, onChoose, most = 4 }: { choice: CloudSizeChoice; onChoose: (next: CloudSizeChoice) => void; most?: number }) {
  return (
    <div className="cloud-size-picker" role="group" aria-label="Clouds per row">
      <span className="muted small" aria-hidden="true">Clouds per row</span>
      <button type="button" className={choice === "auto" ? "on" : ""} aria-pressed={choice === "auto"} onClick={() => onChoose("auto")}>
        Auto
      </button>
      {CLOUD_SIZES.filter((s) => s.perRow <= most).map(({ size, perRow }) => (
        <button key={size} type="button" className={choice === size ? "on" : ""} aria-pressed={choice === size} aria-label={`${perRow} per row`} onClick={() => onChoose(size)}>
          {perRow}
        </button>
      ))}
    </div>
  );
}
