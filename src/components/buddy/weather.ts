import type { Mover } from "./mover";
import { bit, falling, flake, H, iceEdge, loadAll, mountain, PEAK, rainbow, sheet, W } from "./mountain";
import { keepPlace, lastPlace } from "./place";

/**
 * How Indica Mountain lives on the page (JT, 2027-01-01): he stands still at the left or the right of the window while his
 * stream runs and tiny birds, ducks and wind pass by. Tapped, the sun and two clouds come up as his head, the stream
 * splits into legs, and his weather changes. Sent to the other side, he ices over and slides there as slowly as a
 * glacier. To like something he sends a cloud over, with different weather each time.
 */
const TICK_MS = 80;
const SLIDE = 0.5; // his own pixels per tick
const TOP_ROOM = 84; // clouds stay below the top bar
const GIFTS = ["rain", "bow", "snow", "sun"] as const;
let gift = Math.floor(Math.random() * GIFTS.length);
const WEATHER = [["sun", 90], ["rain", 65], ["bow", 90], ["snow", 75]] as const; // while he's awake, in ticks
type Sky = (typeof WEATHER)[number][0];
export type Side = "left" | "right";
type Where = { x: number; side: Side; up: number };

type Cloud = { box: HTMLCanvasElement; x: number; y: number; age: number; over: number; fade: number; gift: (typeof GIFTS)[number]; button: Element; done: (() => void) | null };
type Flyer = { kind: "duck" | "bird" | "wind"; x: number; y: number; v: number; n: number };

const toward = (now: number, goal: number, by: number) => (now < goal ? Math.min(goal, now + by) : Math.max(goal, now - by));
const ease = (t: number) => t * t * (3 - 2 * t);

export class Mountain implements Mover {
  speed = 1; // the preview can hurry his slide
  private x = 0; // the left edge of his box in the window, in his own pixels
  private to: Side = "right";
  private scale = 2;
  private t = 0;
  private up = 0; // how far the sun and clouds have come up, 0 to 1
  private split = 0;
  private ice = 0;
  private awake = false;
  private bright = false;
  private sky: Sky = "sun";
  private skyAt = 0;
  private bow = 0;
  private stayPut = false;
  private frozen = false;
  private clouds: Cloud[] = [];
  private flyers: Flyer[] = [];
  private nextFlyer = 20;
  private timer: ReturnType<typeof setInterval> | undefined;
  private forget = () => {};

  /** layer: a zero-height strip at the bottom of the window. body: his box in it, for taps. canvas: as wide as the window. */
  constructor(private layer: HTMLElement, private body: HTMLElement, private canvas: HTMLCanvasElement) {}

  start() {
    loadAll();
    const before = lastPlace<Where>("mountain");
    this.to = before?.side ?? "right";
    this.resize();
    this.x = before && Number.isFinite(before.x) ? Math.max(this.end("left"), Math.min(this.end("right"), before.x / this.scale)) : this.end(this.to);
    if (this.sliding) this.ice = this.split = 1; // still on his way from the page before
    this.forget = keepPlace<Where>("mountain", () => ({ x: this.x * this.scale, side: this.to, up: 0 }));
    window.addEventListener("resize", this.resize);
    sheet().addEventListener("load", this.draw);
    this.draw();
    this.timer = setInterval(this.tick, TICK_MS);
  }

  stop() {
    clearInterval(this.timer);
    for (const c of this.clouds) {
      c.done?.();
      c.box.remove();
    }
    this.clouds = [];
    this.forget();
    window.removeEventListener("resize", this.resize);
    sheet().removeEventListener("load", this.draw);
  }

  /** He stands still anyway. A slide waits while someone points at him or reads his speech bubble. */
  hold(on: boolean) {
    this.stayPut = on;
  }

  freeze(on: boolean) {
    this.frozen = on;
  }

  /** The "!" over his peak is enough: he stays peaceful until someone taps him. */
  news() {}

  talk() {
    this.wake(true);
  }

  quiet() {
    this.wake(false);
  }

  setNew() {}

  /** Handing over a Joint Point: the sun shines brighter and dances. */
  happy(on: boolean) {
    this.bright = on;
  }

  wake(on: boolean) {
    if (on && !this.awake) this.weather("sun");
    this.awake = on;
  }

  get isAwake() {
    return this.awake;
  }

  /** Changes the weather around his head while he's awake. */
  weather(sky: Sky) {
    this.sky = sky;
    this.skyAt = this.t;
  }

  /** Off to the other side, like a glacier. */
  slide(side: Side) {
    this.to = side;
    this.wake(false);
  }

  side() {
    return this.to;
  }

  get sliding() {
    return this.x !== this.end(this.to);
  }

  /** Sends a cloud over to a like button. done is called when its weather reaches it. */
  visit(button: Element, done: () => void) {
    const box = document.createElement("canvas");
    box.width = box.height = 64;
    box.className = "buddy-cloud";
    box.setAttribute("aria-hidden", "true");
    box.style.width = box.style.height = `${64 * this.scale}px`;
    this.layer.prepend(box); // behind him, so it comes up from behind his peak
    const s = this.scale;
    this.clouds.push({ box, button, done, gift: GIFTS[gift++ % GIFTS.length], age: 0, over: 0, fade: 1, x: (this.x + PEAK.x) * s, y: window.innerHeight - (H - PEAK.y - 34) * s });
  }

  // ---- One step

  private tick = () => {
    if (document.hidden || this.frozen) return;
    this.t++;
    const far = this.end(this.to) - this.x;
    const going = far !== 0;
    // Before he sets off he ices over, and when he's there he thaws.
    this.ice = toward(this.ice, going ? 1 : 0, 0.02);
    const head = (this.awake || this.bright) && !going;
    this.up = toward(this.up, head ? 1 : 0, 0.05);
    this.split = toward(this.split, head || this.ice > 0 ? 1 : 0, 0.05);
    if (going && this.ice >= 1 && !this.stayPut && this.up === 0) this.x = toward(this.x, this.end(this.to), SLIDE * this.speed);
    if (head) {
      const i = WEATHER.findIndex(([s]) => s === this.sky);
      if (this.t - this.skyAt > WEATHER[i][1]) this.weather(WEATHER[(i + 1) % WEATHER.length][0]);
    }
    this.bow = toward(this.bow, head && this.up === 1 && this.sky === "bow" ? 1 : 0, 0.06);
    this.pass();
    this.clouds = this.clouds.filter((c) => this.float(c));
    this.draw();
  };

  /** Birds, ducks and wind, one group at a time. */
  private pass() {
    const wide = this.canvas.width;
    const icy = this.ice > 0.6;
    if (--this.nextFlyer <= 0) {
      const kind = icy ? "wind" : (["wind", "bird", "duck"] as const)[Math.floor(Math.random() * 3)];
      // When he slides, the wind blows against him.
      const v = kind === "wind" ? (icy ? (this.to === "left" ? 4 : -4) : 2) : kind === "duck" ? -1.6 : 1.1;
      this.flyers.push({ kind, v, x: v > 0 ? -50 : wide + 50, y: icy ? 20 + Math.random() * 110 : 14 + Math.random() * 44, n: 3 });
      this.nextFlyer = icy ? 14 : 90 + Math.random() * 90;
    }
    for (const f of this.flyers) f.x += f.v;
    this.flyers = this.flyers.filter((f) => f.x > -60 && f.x < wide + 60);
  }

  private float(c: Cloud) {
    const s = this.scale;
    c.age++;
    const b = c.button.getBoundingClientRect();
    const gone = !c.button.isConnected || b.width === 0 || b.bottom < 0 || b.top > window.innerHeight;
    if (gone || c.over > 55) {
      c.done?.(); // scrolled away: the like still counts
      c.done = null;
      c.fade -= 0.12;
    } else {
      const x = b.left + b.width / 2;
      const y = Math.max(TOP_ROOM, b.top - 24 * s);
      const d = Math.hypot(x - c.x, y - c.y);
      if (c.over === 0 && d > 3) {
        // Up from behind him first, then over the page.
        const go = Math.min(1, (Math.min(1, c.age / 14) * Math.max(3.2 * s, d * 0.07)) / d);
        c.x += (x - c.x) * go * Math.min(1, c.age / 26);
        c.y += (y - c.y) * go;
      } else {
        c.over++;
        c.x = x;
        c.y = y;
        if (c.over === 12) {
          c.done?.();
          c.done = null;
        }
      }
    }
    if (c.fade <= 0) {
      c.box.remove();
      return false;
    }
    const g = c.box.getContext("2d")!;
    g.clearRect(0, 0, 64, 64);
    if (c.over > 0 && c.gift === "bow") smallBow(g, Math.min(1, c.over / 14));
    if (c.over > 0 && c.gift === "sun") bit(g, "bright", 32, 34 - Math.min(12, c.over), Math.floor(c.over / 2) % 8);
    if (c.over > 0 && (c.gift === "rain" || c.gift === "snow")) falling(g, c.gift, 32, 38, 30, Math.min(24, c.over * 2), c.over + 40);
    bit(g, "cloud", 32, 32 + Math.round(Math.sin(c.age / 7)));
    c.box.style.opacity = String(c.fade);
    c.box.style.transform = `translate(${Math.round(c.x - 32 * s)}px, ${Math.round(c.y - 32 * s - window.innerHeight)}px)`;
    return true;
  }

  // ---- Where he is, and drawing

  private width = () => document.documentElement.clientWidth;
  private end = (side: Side) => (side === "left" ? -5 : Math.round(this.width() / this.scale) - W + 9);

  private resize = () => {
    const there = !this.sliding;
    const w = this.width();
    this.scale = w < 700 || window.innerHeight < 560 ? 1 : w < 1100 || window.innerHeight < 700 ? 1.5 : 2;
    this.canvas.width = Math.ceil(w / this.scale);
    this.canvas.height = H;
    this.canvas.style.width = `${this.canvas.width * this.scale}px`;
    this.canvas.style.height = `${H * this.scale}px`;
    this.body.style.width = `${W * this.scale}px`;
    this.body.style.height = `${H * this.scale}px`;
    for (const c of this.clouds) c.box.style.width = c.box.style.height = `${64 * this.scale}px`;
    this.x = there ? this.end(this.to) : Math.max(this.end("left"), Math.min(this.end("right"), this.x));
    this.draw();
  };

  private draw = () => {
    const s = this.scale;
    this.body.style.transform = `translate(${Math.round(this.x * s)}px, ${-H * s}px)`;
    const g = this.canvas.getContext("2d");
    if (!g) return;
    g.clearRect(0, 0, this.canvas.width, H);
    const { x, t } = this;
    for (const f of this.flyers) {
      if (f.kind === "wind") bit(g, "wind", f.x, f.y + Math.sin(f.x / 30) * 3, 0, f.v < 0);
      else if (f.kind === "duck") for (let i = 0; i < f.n; i++) bit(g, "duck", f.x + i * 17, f.y + i * -8 + Math.sin(t / 8 + i), [0, 1, 2, 1][Math.floor(t / 3 + i) % 4]);
      else for (let i = 0; i < f.n; i++) bit(g, "bird", f.x - i * 11, f.y + ((i * 7) % 10) + Math.sin(t / 9 + i) * 2, Math.floor(t / 4 + i * 1.7) % 2);
    }
    rainbow(g, x, 0, this.bow);
    if (this.up > 0) {
      const k = ease(this.up);
      const glad = this.bright;
      const sway = glad ? Math.sin(t / 5) * 4 : Math.sin(t / 14);
      bit(g, glad || this.sky === "bow" ? "bright" : "sun", x + PEAK.x + sway, 24 + (1 - k) * 66 - (glad ? Math.abs(Math.sin(t / 5)) * 2 : 0), Math.floor(t / 3) % 8);
      const clouds = [[-26, 29, "cloud", 32], [27, 22, "cloud2", 28]] as const;
      clouds.forEach(([dx, cy, name], i) => {
        const cx = x + PEAK.x + dx * (0.3 + 0.7 * k) + Math.sin(t / 17 + i * 2) * 1.5;
        const y = cy + (1 - k) * 66;
        bit(g, name, cx, y);
      });
      mountain(g, x, 0, t / 2, this.split, this.ice);
      if (this.up === 1 && (this.sky === "rain" || this.sky === "snow")) {
        const since = (t - this.skyAt) * (this.sky === "rain" ? 4 : 1.6);
        for (const [dx, cy, , w] of clouds) falling(g, this.sky, x + PEAK.x + dx * 1.25, cy + 7, w, Math.min(46, Math.max(4, since)), t);
      }
    } else mountain(g, x, 0, t / 2, this.split, this.ice);
    if (this.ice > 0) this.glacier(g);
  };

  private glacier(g: CanvasRenderingContext2D) {
    const { x, t, ice } = this;
    const left = this.to === "left";
    const moving = this.sliding && ice >= 1 && !this.stayPut;
    const out = Math.max(0, Math.min(1, (ice - 0.5) * 2));
    if (out > 0.6) bit(g, "balls", left ? x + 205 : x + 16, H - 21 + (moving ? Math.floor(t / 4) % 2 : 0), 0, left);
    iceEdge(g, x, 0, moving ? t / 5 : 0, out, left);
    // Snow all around him, and powder where he pushes.
    const n = Math.round(out * 26);
    for (let i = 0; i < n; i++) {
      const fx = (((i * 61 + Math.sin(t / 14 + i) * 5 + (left ? 1 : -1) * t * 0.8) % 250) + 250) % 250;
      flake(g, Math.round(x - 13 + fx), Math.round(((i * 43 + t * (1 + (i % 3) * 0.3)) % 168)));
    }
    if (!moving) return;
    for (let i = 0; i < 12; i++) {
      const a = (t + i * 5) % 15;
      const px = (left ? x + 14 - a * 1.1 - (i % 4) * 3 : x + 210 + a * 1.1 + (i % 4) * 3);
      flake(g, Math.round(px), Math.round(H - 6 - Math.sin((a / 15) * Math.PI) * (8 + (i % 5) * 4)));
    }
  }
}

const BOW = ["#e8596a", "#f6a52a", "#ffd95a", "#7cc576", "#4fa8e0", "#8f6fd0"];
function smallBow(g: CanvasRenderingContext2D, k: number) {
  for (let y = 0; y < 34; y++)
    for (let x = 0; x < 64 * k; x++) {
      const ring = Math.floor((29 - Math.hypot(x - 31.5, y - 33)) / 1.9);
      if (ring < 0 || ring > 5) continue;
      g.fillStyle = BOW[ring];
      g.fillRect(x, y, 1, 1);
    }
}
