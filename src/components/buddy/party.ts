import { bit, H, loadAll, mountain, PEAK, W } from "./mountain";

/**
 * Buddies together in a live sesh (JT, 2027-01-01): the mountain sends out two clouds and Dougy jumps to and fro
 * between them, while the sun shines brighter and sways as if it's dancing with joy. One show lasts about half a
 * minute and is drawn on a canvas of WIDE x TALL of their own pixels. Call step() STEPS times a second.
 */
export const WIDE = 270;
export const TALL = 172;
export const STEPS = 20;

const GROUND = TALL - 1;
const N = 80; // Dougy's picture, his feet on row FLOOR
const FLOOR = 79;
const HIS_X = (WIDE - W) / 2; // the mountain, in the middle
const SPOTS = [{ x: 33, y: 158 }, { x: WIDE - 33, y: 158 }]; // where the middles of the two clouds stop, left and right
const TOP = -12; // he stands this far over the middle of a cloud
const JUMPS = 9;
const AIR = 15; // steps in the air
const REST = 16; // steps on a cloud between jumps
const DOUGY = { idle: { row: 0, frames: 8, fps: 5 }, walk: { row: 1, frames: 8, fps: 10 }, wave: { row: 4, frames: 4, fps: 7 }, leap: { row: 5, frames: 4, fps: 14 } } as const;

let dougy: HTMLImageElement | null = null;
const ease = (t: number) => t * t * (3 - 2 * t);
const part = (now: number, from: number, long: number) => Math.max(0, Math.min(1, (now - from) / long));

// The show, in steps.
const RISE = 24; // he comes up from below
const PUFF = 16;
const OUT = 22; // a cloud floats to its spot
const CLOUD_AT = [RISE + PUFF, RISE + PUFF * 2];
const HOP_ON = CLOUD_AT[1] + OUT - 6;
const FIRST = HOP_ON + AIR + REST;
const LAST = FIRST + JUMPS * (AIR + REST);
const LEAVE = LAST + 36; // a wave, and off he goes
export const SHOW = LEAVE + 40;

export class Party {
  private now = 0;
  private dip = [0, 0]; // how far each cloud is pushed down

  constructor(private g: CanvasRenderingContext2D) {
    loadAll();
    if (!dougy) {
      dougy = new Image();
      dougy.src = "/buddies/dougy.png";
    }
  }

  /** Draws the next step. False when the show is over. */
  step() {
    const t = this.now++;
    const g = this.g;
    g.clearRect(0, 0, WIDE, TALL);
    if (t >= SHOW) return false;
    this.dip = this.dip.map((d) => d * 0.8);
    const clouds = SPOTS.map((spot, i) => this.cloud(t, i, spot));
    this.mountain(t);
    clouds.forEach((c) => c && this.fade(c.fade, () => bit(g, c.big ? "bigCloud" : "cloud", c.x, c.y)));
    this.monkey(t, clouds.map((c, i) => (c ? { x: c.x, y: c.y } : SPOTS[i])));
    return true;
  }

  private fade(alpha: number, draw: () => void) {
    this.g.globalAlpha = alpha;
    draw();
    this.g.globalAlpha = 1;
  }

  /** He comes up and wakes; the sun sways along with the jumps and shines brighter. */
  private mountain(t: number) {
    const g = this.g;
    const y = TALL - H + (1 - ease(part(t, 0, RISE)) + ease(part(t, LEAVE + 14, 24))) * H;
    const up = ease(part(t, RISE - 6, 16));
    const glad = t >= HOP_ON && t < LEAVE;
    const high = ease(part(t, HOP_ON - 10, 18)) * (1 - ease(part(t, LEAVE, 14))) * 34; // room for Dougy to jump under it
    const beat = ((t - FIRST) / (AIR + REST)) * Math.PI;
    const sun = { x: HIS_X + PEAK.x + (glad ? Math.sin(beat) * 9 : 0), y: y + 22 + (1 - up) * 46 - high - (glad ? Math.abs(Math.sin(beat * 2)) * 4 : 0) };
    if (up > 0) {
      bit(g, glad ? "bright" : "sun", sun.x, sun.y, Math.floor(t / 2) % 8);
      const lean = glad ? Math.sin(beat - 0.5) * 5 : 0;
      bit(g, "cloud", HIS_X + PEAK.x - 20 + lean, y + 26 + (1 - up) * 46 - high);
      bit(g, "cloud2", HIS_X + PEAK.x + 21 + lean, y + 21 + (1 - up) * 46 - high);
    }
    mountain(g, HIS_X, y, t / 3, up, 0);
  }

  private cloud(t: number, i: number, spot: { x: number; y: number }) {
    const born = CLOUD_AT[i];
    if (t < born) return null;
    const k = ease(part(t, born, OUT));
    const from = { x: HIS_X + PEAK.x + (i ? 21 : -20), y: TALL - H + 24 };
    return {
      x: from.x + (spot.x - from.x) * k,
      y: from.y + (spot.y - from.y) * k + Math.sin(Math.PI * k) * -8 + Math.sin((t + i * 20) / 9) * 1.5 * k + this.dip[i],
      fade: 1 - part(t, LEAVE + 8, 16),
      big: k > 0.35,
    };
  }

  /** Jumps onto the left cloud from the edge, to and fro, waves, and jumps off where he came from. */
  private monkey(t: number, on: { x: number; y: number }[]) {
    if (t < HOP_ON) return;
    const stand = (i: number) => ({ x: on[i].x - N / 2, y: on[i].y + TOP - FLOOR });
    const arc = (a: { x: number; y: number }, b: { x: number; y: number }, k: number, high: number, land: number | null) => {
      if (land !== null && k >= 1) this.dip[land] = 6;
      const x = a.x + (b.x - a.x) * k;
      this.draw("leap", k < 0.55 ? 1 + (Math.floor(t / 2) % 2) : 3, x, a.y + (b.y - a.y) * k - Math.sin(Math.PI * k) * high, b.x < a.x);
    };
    if (t < HOP_ON + AIR) return arc({ x: -N, y: GROUND - FLOOR }, stand(0), part(t, HOP_ON, AIR - 1), 34, 0);
    if (t >= LEAVE) {
      const side = JUMPS % 2;
      const off = { x: side ? WIDE : -N, y: GROUND - FLOOR };
      if (t < LEAVE + AIR) arc(stand(side), off, part(t, LEAVE, AIR - 1), 12, null);
      return;
    }
    if (t >= LAST || t < FIRST) {
      const i = t < FIRST ? 0 : JUMPS % 2;
      const s = stand(i);
      const a = t < FIRST ? "idle" : "wave";
      return this.draw(a, ((t - LAST) * DOUGY[a].fps) / STEPS + 800, s.x, s.y, i === 1);
    }
    const round = Math.floor((t - FIRST) / (AIR + REST));
    const into = (t - FIRST) % (AIR + REST);
    const from = round % 2;
    const to = 1 - from;
    if (into < AIR) return arc(stand(from), stand(to), part(into, 0, AIR - 1), 9, to);
    // Lands, bounces with the cloud, turns round and crouches for the next one.
    const s = stand(to);
    const crouch = into < AIR + 3 || into > AIR + REST - 4;
    this.draw(crouch ? "leap" : "idle", crouch ? 0 : (into * DOUGY.idle.fps) / STEPS, s.x, s.y, into < AIR + 5 ? to === 0 : to === 1);
  }

  private draw(anim: keyof typeof DOUGY, frame: number, x: number, y: number, left: boolean) {
    if (!dougy?.complete || dougy.naturalWidth === 0) return;
    const a = DOUGY[anim];
    const g = this.g;
    g.save();
    g.translate(Math.round(x) + (left ? N : 0), Math.round(y));
    if (left) g.scale(-1, 1);
    g.drawImage(dougy, (Math.floor(frame) % a.frames) * N, a.row * N, N, N, 0, 0, N, N);
    g.restore();
  }
}
