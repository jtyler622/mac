/**
 * Indica Mountain's pictures, used by weather.ts (on the page) and party.ts (in a Sesh Room). They come from
 * scripts/buddies/mountain/sheets.py; the numbers below must match it.
 */
export const W = 224; // his picture, in his own pixels
export const H = 176; // with the sky over his peak; his foot is on the bottom row
const TOP = 36; // where his pictures start below that sky
const TALL = 142;
export const PEAK = { x: 110, y: 40 };
const CELL = 64;

const load = (src: string) => {
  let picture: HTMLImageElement | null = null;
  return () => {
    if (!picture) {
      picture = new Image();
      picture.src = src;
    }
    return picture;
  };
};
/** Loaded the first time someone needs them. */
export const sheet = load("/buddies/mountain.png");
const bits = load("/buddies/mountain-bits.png");
export const loadAll = () => void [sheet(), bits()];
const ready = (p: HTMLImageElement) => p.complete && p.naturalWidth > 0;
type G = CanvasRenderingContext2D;

const BITS = { sun: [0, 0], bright: [0, 1], cloud: [0, 2], cloud2: [1, 2], bigCloud: [2, 2], duck: [0, 3], bird: [3, 3], wind: [5, 3], balls: [6, 3] } as const;
/** One of the small things, with its middle at x, y. */
export function bit(g: G, name: keyof typeof BITS, x: number, y: number, frame = 0, flip = false) {
  const from = bits();
  if (!ready(from)) return;
  const [c, r] = BITS[name];
  g.save();
  g.translate(Math.round(x), Math.round(y));
  if (flip) g.scale(-1, 1);
  g.drawImage(from, (c + frame) * CELL, r * CELL, CELL, CELL, -CELL / 2, -CELL / 2, CELL, CELL);
  g.restore();
}

const LOOK = { rest: 0, legs: 1, ice: 2 } as const;
const STRIP = 4;
const ragged = (c: number) => ((c * 37) % 11) + ((c * 53) % 7);
/** Him, standing with his box's top left corner at x, y. From 0 to 1: how far his stream has split, how far he's iced over. */
export function mountain(g: G, x: number, y: number, tick: number, split: number, ice: number) {
  const from = sheet();
  if (!ready(from)) return;
  const f = Math.floor(tick) % 8;
  const X = Math.round(x);
  const Y = Math.round(y) + TOP;
  const draw = (look: keyof typeof LOOK) => g.drawImage(from, f * W, LOOK[look] * TALL, W, TALL, X, Y, W, TALL);
  // A change runs down him in uneven columns: the water finds its two ways, and the snow creeps from his cap to his foot.
  const over = (look: keyof typeof LOOK, k: number, start: number) => {
    for (let c = 0; c < W / STRIP; c++) {
      const h = Math.min(TALL, Math.round(start + k * (TALL - start + 17) - (17 - ragged(c)) * (k < 1 ? 1 : 0)));
      if (h > start) g.drawImage(from, f * W + c * STRIP, LOOK[look] * TALL, STRIP, h, X + c * STRIP, Y, STRIP, h);
    }
  };
  if (ice >= 1) return draw("ice");
  draw(split >= 1 ? "legs" : "rest");
  if (split > 0 && split < 1) over("legs", split, 64);
  if (ice > 0) over("ice", ice, 10);
}
/** The broken ice he pushes along, higher on the side he's going to. */
export function iceEdge(g: G, x: number, y: number, tick: number, grown: number, left: boolean) {
  const from = sheet();
  if (!ready(from) || grown <= 0) return;
  g.save();
  g.beginPath();
  g.rect(Math.round(x), Math.round(y), W, H);
  g.clip();
  g.translate(Math.round(x) + (left ? W : 0), Math.round(y) + TOP + Math.round((1 - grown) * 30));
  if (left) g.scale(-1, 1);
  g.drawImage(from, (Math.floor(tick) % 4) * W, 3 * TALL, W, TALL, 0, 0, W, TALL);
  g.restore();
}
/** The rainbow behind his peak. k: how much of it has been drawn, from the left. */
export function rainbow(g: G, x: number, y: number, k: number) {
  const from = sheet();
  if (!ready(from) || k <= 0) return;
  const w = Math.round(48 + k * 126);
  g.drawImage(from, 4 * W, 3 * TALL, w, TALL, Math.round(x), Math.round(y) + 12, w, TALL);
}

/** Rain or snow under a cloud, in an area w wide and h high with its top middle at x, y. */
export function falling(g: G, kind: "rain" | "snow", x: number, y: number, w: number, h: number, tick: number) {
  const n = Math.round(w / 3.4);
  for (let i = 0; i < n; i++) {
    const speed = kind === "rain" ? 3.4 : 0.8 + (i % 3) * 0.2;
    const d = (tick * speed + ((i * 47) % 31) * (h / 31)) % h;
    const px = Math.round(x - w / 2 + ((i * 29) % n) * 3.4 + (kind === "snow" ? Math.sin(tick / 9 + i) * 2 : 0));
    const py = Math.round(y + d);
    if (kind === "rain") {
      g.fillStyle = i % 3 ? "#49a6e6" : "#2f74c4";
      g.fillRect(px, py, 1, 4);
    } else flake(g, px, py);
  }
}
export function flake(g: G, x: number, y: number) {
  g.fillStyle = "#7fb4d8"; // an edge, so that white snow shows on a pale page
  g.fillRect(x - 1, y, 3, 1);
  g.fillRect(x, y - 1, 1, 3);
  g.fillStyle = "#ffffff";
  g.fillRect(x, y, 1, 1);
}
