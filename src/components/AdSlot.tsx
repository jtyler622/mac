"use client";

import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { CONTACT_EMAIL } from "@/components/LegalPage";

type Ad = { id: number; advertiser: string; image_url: string; link_url: string; alt_text: string; width: number; height: number; weight: number };

const ROTATE_MS = 10_000;
// Desktop only: the slot needs room beside the page.
const DESKTOP = "(min-width: 1100px)";
// Ads show at two-thirds size (300x250 -> 200x167, tall ads up to 400px), so the slot stays small.
// Tall ads (300x600, 160x600) only when the window is tall enough to show them whole.
const TALL_OK = 560;

/** Rotating ad slot, bottom-left on desktop, or in the page itself on phones and tablets (inline). Ads come from the `ads` table; with none running, it shows a house ad. */
export default function AdSlot({ inline = false }: { inline?: boolean }) {
  const [ads, setAds] = useState<Ad[] | null>(null);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [hovering, setHovering] = useState(false);
  const counted = useRef(new Set<number>());

  // Load running ads once, only where this slot shows.
  useEffect(() => {
    if (window.matchMedia(DESKTOP).matches === inline) return;
    let gone = false;
    createClient()
      .from("ads")
      .select("id, advertiser, image_url, link_url, alt_text, width, height, weight")
      .then(({ data }) => {
        if (gone) return;
        const fits = ((data ?? []) as Ad[]).filter((a) => a.height < 600 || !inline && window.innerHeight >= TALL_OK);
        // Heavier weight = more turns in the rotation; shuffle so no one is always first.
        const pool = fits.flatMap((a) => Array.from({ length: a.weight }, () => a)).sort(() => Math.random() - 0.5);
        // People who prefer less motion get a still ad they can step through by hand.
        if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) setPaused(true);
        setAds(pool);
      });
    return () => { gone = true; };
  }, [inline]);

  const current = ads && ads.length > 0 ? ads[index % ads.length] : null;

  // Rotate unless paused, hovered or focused.
  useEffect(() => {
    if (!ads || ads.length < 2 || paused || hovering) return;
    const t = setTimeout(() => setIndex((i) => i + 1), ROTATE_MS);
    return () => clearTimeout(t);
  }, [ads, index, paused, hovering]);

  // Count one view per ad per page.
  useEffect(() => {
    if (!current || counted.current.has(current.id)) return;
    counted.current.add(current.id);
    void createClient().rpc("count_ad", { ad: current.id, what: "view" });
  }, [current]);

  if (ads === null) return null;

  return (
    <aside
      className={inline ? "ad-inline" : "ad-rail"}
      aria-label="Advertisement"
      onMouseEnter={() => setHovering(true)}
      onMouseLeave={() => setHovering(false)}
      onFocus={() => setHovering(true)}
      onBlur={() => setHovering(false)}
    >
      <p className="ad-label">Ad</p>
      {current ? (
        <a
          href={current.link_url}
          target="_blank"
          rel="sponsored noopener noreferrer"
          className="ad-link"
          onClick={() => void createClient().rpc("count_ad", { ad: current.id, what: "click" })}
        >
          {/* Plain img: ads are hosted by advertisers or our storage, already sized to IAB units. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={current.image_url} alt={`${current.alt_text} (opens in a new tab)`} width={current.width} height={current.height} />
        </a>
      ) : (
        <a className="ad-house" href={`mailto:${CONTACT_EMAIL}?subject=Advertising%20on%20Let%27s%20Sesh`}>
          <strong>Your brand here</strong>
          <span>Reach adults 21+ who love trying new strains.</span>
          <span className="ad-house-cta">Advertise with us</span>
        </a>
      )}
      {ads.length > 1 && (
        <div className="ad-controls">
          <button type="button" onClick={() => setPaused((p) => !p)} aria-pressed={paused}>
            {paused ? "▶ Play" : "❚❚ Pause"}
          </button>
          <button type="button" onClick={() => setIndex((i) => i + 1)} aria-label="Next ad">Next ›</button>
        </div>
      )}
    </aside>
  );
}
