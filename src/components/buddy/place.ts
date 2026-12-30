/**
 * Where each buddy is, kept from page to page: a buddy stays where it was when someone changes pages (JT, 2026-12-30).
 * Every buddy uses this. When its page opens it asks lastPlace(name) where to begin, and calls keepPlace(name, now)
 * once, with a function that says where it is at that moment. It calls what keepPlace gives back when its page closes.
 *
 * x and up are in window pixels: the left edge of its box, and its height above the bottom of the window. A buddy can
 * add anything else it needs to carry on, as long as it can be written as JSON. What it held on to (a cloud, say) is
 * gone on the next page, so it has to find something near that spot by itself.
 */
export type Place = { x: number; up: number };

const KEY = "sesh-buddy-place-";
const places = new Map<string, Place & { wide: number }>();

/** Where this buddy was on the page before, or null the first time. Fitted to the window if that has changed size. */
export function lastPlace<T extends Place>(name: string): T | null {
  let place = places.get(name) as (T & { wide: number }) | undefined;
  if (!place) {
    try {
      place = JSON.parse(sessionStorage.getItem(KEY + name) ?? "null") ?? undefined;
    } catch {}
  }
  if (!place || !Number.isFinite(place.x) || !Number.isFinite(place.up) || !(place.wide > 0)) return null;
  return { ...place, x: (place.x * document.documentElement.clientWidth) / place.wide };
}

/** Remembers where a buddy is when its page closes, however that happens. */
export function keepPlace<T extends Place>(name: string, now: () => T): () => void {
  const keep = () => {
    const place = { ...now(), wide: document.documentElement.clientWidth };
    places.set(name, place);
    try {
      sessionStorage.setItem(KEY + name, JSON.stringify(place));
    } catch {}
  };
  window.addEventListener("pagehide", keep);
  return () => {
    window.removeEventListener("pagehide", keep);
    keep();
  };
}
