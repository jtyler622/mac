export type Point = { lat: number; lng: number };

/** Miles between two points (good enough for sorting nearby shops). */
export function miles(a: Point, b: Point) {
  const r = (d: number) => (d * Math.PI) / 180;
  const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2;
  return 3959 * 2 * Math.asin(Math.sqrt(h));
}
