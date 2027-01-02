import type { Mover } from "./mover";
import { bit, flake, H, iceEdge, loadAll, mountain, PEAK, rainbow, sheet, snowfall, W } from "./mountain";
import { keepPlace, lastPlace } from "./place";

/**
 * How Indica Mountain lives on the page (JT, 2027-01-01): he stands still at the left or the right of the window while his
 * stream runs and tiny birds, ducks and wind pass by: in front of the page close to him, behind it further away. Tapped,
 * the sun and two clouds come up as his head and stay, and the stream splits into legs. A few more taps change his weather.
 * Dragged along the bottom, or sent to the other side, he ices over and slides there as slowly as a glacier. Taps on the
 * way work as always, and nothing but Stay put stops him. To like something he sends a cloud over, with different weather each time.
 */
const TICK_MS = 80;
const SLIDE = 0.5; // his own pixels per tick
const TOP_ROOM = 84; // clouds stay below the top bar
const GIFTS = ["bow", "snow", "sun"] as const;
let gift = Math.floor(Math.random() * GIFTS.length);
const WEATHER = ["sun", "cloudy", "bow", "snow"] as const; // in this order, as he's tapped; cloudy: one cloud partly over the sun
type Sky = (typeof WEATHER)[number];
const NEAR = W / 2 + 34; // birds, ducks and wind are in front of the page this far from his middle
export type Side = "left" | "right";
type Where = { x: number; goal: number; up: number; awake: boolean; sky: Sky; taps: number; there?: boolean };

type Cloud = { box: HTMLCanvasElement; x: number; y: number; age: number; over: number; fade: number; gift: (typeof GIFTS)[number]; button: Element; done: (() => void) | null };
type Flyer = { kind: "duck" | "bird" | "wind"; x: number; y: number; v: number; n: number };

const toward = (now: number, goal: number, by: number) => (now < goal ? Math.min(goal, now + by) : Math.max(goal, now - by));
const ease = (t: number) => t * t * (3 - 2 * t);

export class Mountain implements Mover {
  speed = 1; // the preview can hurry his slide
  private x = 0; // the left edge of his box in the window, in his own pixels
  private goal = 1; // where he belongs along the bottom: 0 is all the way left, 1 all the way right
  private left = true; // which way he slides, or slid last
  private ghost = 0; // how clearly the place he's being dragged to shows
  private carried = false;
  private scale = 2;
  private t = 0;
  private up = 0; // how far the sun and clouds have come up, 0 to 1
  private split = 0;
  private wide = 0; // the page's width he was last fitted to
  private fit?: ResizeObserver;
  private ice = 0;
  private awake = false;
  private bright = false;
  private sky: Sky = "sun";
  private skyAt = 0;
  private bow = 0;
  private over = 0; // how far the cloud has come in front of the sun
  private taps = 2; // until the weather changes
  private stayPut = false;
  private frozen = false;
  private clouds: Cloud[] = [];
  private flyers: Flyer[] = [];
  private nextFlyer = 20;
  private timer: ReturnType<typeof setInterval> | undefined;
  private forget = () => {};

  /** layer: a zero-height strip at the bottom of the window. body: his box in it, for taps. canvas: as wide as the window. behind:
   *  the same, behind the page. */
  constructor(private layer: HTMLElement, private body: HTMLElement, private canvas: HTMLCanvasElement, private behind: HTMLCanvasElement) {}

  start() {
    loadAll();
    const before = lastPlace<Where>("mountain");
    if (before && Number.isFinite(before.goal)) this.goal = before.goal;
    this.resize();
    this.x = before && !before.there && Number.isFinite(before.x) ? this.inside(before.x / this.scale) : this.end();
    this.left = this.end() < this.x;
    if (this.sliding) this.ice = this.split = 1; // still on his way from the page before
    if (before?.awake) {
      this.awake = true;
      this.sky = before.sky;
      this.skyAt = -999;
      this.taps = before.taps;
      this.settle();
    }
    this.forget = keepPlace<Where>("mountain", () => ({ x: this.x * this.scale, goal: this.goal, up: 0, awake: this.awake, sky: this.sky, taps: this.taps, there: !this.sliding }));
    window.addEventListener("resize", this.resize);
    // A scrollbar that comes or goes changes the page's width without a resize of the window.
    this.fit = new ResizeObserver(() => this.width() !== this.wide && this.resize());
    this.fit.observe(document.documentElement);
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
    this.fit?.disconnect();
    sheet().removeEventListener("load", this.draw);
  }

  /** Told to stay put: a slide waits. */
  hold(on: boolean) {
    this.stayPut = on;
  }

  freeze(on: boolean) {
    this.frozen = on;
  }

  /** The "!" over his peak is enough: he stays peaceful until someone taps him. */
  news() {}

  talk() {}

  /** The first tap wakes him, and he stays awake. Two or three more change the weather, and then every three or four. */
  tap() {
    const first = !this.awake;
    if (first) {
      this.wake(true);
      this.taps = Math.random() < 0.5 ? 2 : 3;
    } else if (--this.taps <= 0) {
      this.weather(WEATHER[(WEATHER.indexOf(this.sky) + 1) % WEATHER.length]);
      this.taps = Math.random() < 0.5 ? 3 : 4;
    }
    if (this.frozen) {
      this.settle();
      this.draw();
    }
    return first;
  }

  /** As he is once everything has come up, without the moving. */
  private settle() {
    this.up = this.split = 1;
    this.bow = this.sky === "bow" ? 1 : 0;
    this.over = this.sky === "cloudy" ? 1 : 0;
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
    this.goal = side === "left" ? 0 : 1;
  }

  side(): Side {
    return this.goal < 0.5 ? "left" : "right";
  }

  get sliding() {
    return this.x !== this.end();
  }

  // ---- Dragged: he shows faintly where he'll end up, and slides there at his own speed

  along() {
    return true;
  }

  grab() {
    this.carried = true;
    return true;
  }

  drag(left: number) {
    this.goal = (this.inside(left / this.scale) - this.end(0)) / (this.end(1) - this.end(0));
    this.ghost = 1;
    this.draw();
  }

  drop() {
    this.carried = false;
  }

  nudge(right: number) {
    this.drag(this.end() * this.scale + right);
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
    this.clouds.push({ box, button, done, gift: GIFTS[gift++ % GIFTS.length], age: 0, over: 0, fade: 1, x: (this.x + PEAK.x) * s, y: window.innerHeight - (H - PEAK.y - 26) * s });
  }

  // ---- One step

  private tick = () => {
    if (document.hidden || this.frozen) return;
    this.t++;
    const far = this.end() - this.x;
    const going = far !== 0;
    if (going) this.left = far < 0;
    if (!this.carried) this.ghost = toward(this.ghost, 0, 0.04);
    // Before he sets off he ices over, and when he's there he thaws.
    this.ice = toward(this.ice, going ? 1 : 0, 0.02);
    const head = this.awake || this.bright;
    this.up = toward(this.up, head ? 1 : 0, 0.05);
    this.split = toward(this.split, head || this.ice > 0 ? 1 : 0, 0.05);
    if (going && this.ice >= 1 && !this.stayPut) this.x = toward(this.x, this.end(), SLIDE * this.speed);
    this.bow = toward(this.bow, head && this.up === 1 && this.sky === "bow" ? 1 : 0, 0.06);
    this.over = toward(this.over, this.sky === "cloudy" ? 1 : 0, 0.05);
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
      const v = kind === "wind" ? (icy ? (this.left ? 4 : -4) : 2) : kind === "duck" ? -1.6 : 1.1;
      this.flyers.push({ kind, v, x: v > 0 ? -50 : wide + 50, y: icy ? 12 + Math.random() * 80 : 12 + Math.random() * 34, n: 3 });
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
      const y = Math.max(TOP_ROOM, b.top - 18 * s);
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
    if (c.over > 0 && c.gift === "sun") bit(g, "bright", 32, 33 - Math.min(9, c.over), Math.floor(c.over / 2) % 8);
    if (c.over > 0 && c.gift === "snow") snowfall(g, 32, 37, 24, Math.min(20, c.over * 2), c.over + 40);
    bit(g, "cloud", 32, 32 + Math.round(Math.sin(c.age / 7)));
    c.box.style.opacity = String(c.fade);
    c.box.style.transform = `translate(${Math.round(c.x - 32 * s)}px, ${Math.round(c.y - 32 * s - window.innerHeight)}px)`;
    return true;
  }

  // ---- Where he is, and drawing

  private width = () => document.documentElement.clientWidth;
  /** The left edge of his box when he's this far along the bottom. */
  private end = (goal = this.goal) => Math.round(-3 + goal * (Math.round(this.wide / this.scale) - W + 9));
  private inside = (x: number) => Math.max(this.end(0), Math.min(this.end(1), x));

  private resize = () => {
    const there = !this.sliding;
    const w = (this.wide = this.width());
    this.scale = w < 700 || window.innerHeight < 560 ? 1.25 : 2; // on phones a little under Dougy's pixels, or he fills half the page
    for (const c of [this.canvas, this.behind]) {
      c.width = Math.ceil(w / this.scale);
      c.height = H;
      c.style.width = `${c.width * this.scale}px`;
      c.style.height = `${H * this.scale}px`;
    }
    this.body.style.width = `${W * this.scale}px`;
    this.body.style.height = `${H * this.scale}px`;
    for (const c of this.clouds) c.box.style.width = c.box.style.height = `${64 * this.scale}px`;
    this.x = there ? this.end() : this.inside(this.x);
    this.draw();
  };

  private draw = () => {
    const s = this.scale;
    this.body.style.transform = `translate(${Math.round(this.x * s)}px, ${-H * s}px)`;
    const g = this.canvas.getContext("2d");
    if (!g) return;
    g.clearRect(0, 0, this.canvas.width, H);
    const { x, t } = this;
    this.sights(g, true);
    const back = this.behind.getContext("2d");
    back?.clearRect(0, 0, this.behind.width, H);
    if (back) this.sights(back, false);
    if (this.ghost > 0 && this.sliding) {
      g.globalAlpha = this.ghost * 0.4;
      mountain(g, this.end(), 0, t / 2, this.split, 0);
      g.globalAlpha = 1;
    }
    rainbow(g, x, 0, this.bow);
    if (this.up > 0) {
      const k = ease(this.up);
      const glad = this.bright;
      const sway = glad ? Math.sin(t / 5) * 4 : Math.sin(t / 14);
      const o = ease(this.over);
      const low = (1 - k) * 46;
      bit(g, glad || this.sky === "bow" ? "bright" : "sun", x + PEAK.x + sway, 22 + low - (glad ? Math.abs(Math.sin(t / 5)) * 2 : 0), Math.floor(t / 3) % 8);
      const drift = (i: number) => Math.sin(t / 17 + i * 2) * 1.5;
      // Cloudy: the left one moves in front of the sun, and the right one sinks behind him.
      const left = { x: x + PEAK.x + (-18 + o * 10) * (0.3 + 0.7 * k) + drift(0), y: 26 + o + low };
      const right = { x: x + PEAK.x + 19 * (0.3 + 0.7 * k) * (1 - o * 0.6) + drift(1), y: 20 + low + o * 46 };
      bit(g, "cloud", left.x, left.y);
      bit(g, "cloud2", right.x, right.y);
      mountain(g, x, 0, t / 2, this.split, this.ice);
      if (this.up === 1 && this.sky === "snow") {
        const since = Math.min(34, Math.max(4, (t - this.skyAt) * 1.6));
        snowfall(g, left.x - 3, left.y + 5, 24, since, t);
        snowfall(g, right.x + 3, right.y + 5, 21, since, t);
      }
    } else mountain(g, x, 0, t / 2, this.split, this.ice);
    if (this.ice > 0) this.glacier(g);
  };

  /** Birds, ducks and wind: the ones close to him, or the ones further away, which pass behind the posts. */
  private sights(g: CanvasRenderingContext2D, near: boolean) {
    const { t } = this;
    const middle = Math.round(this.x + W / 2);
    g.save();
    g.beginPath();
    if (near) g.rect(middle - NEAR, 0, NEAR * 2, H);
    else {
      g.rect(0, 0, middle - NEAR, H);
      g.rect(middle + NEAR, 0, this.behind.width, H);
    }
    g.clip();
    for (const f of this.flyers) {
      if (f.kind === "wind") bit(g, "wind", f.x, f.y + Math.sin(f.x / 30) * 3, 0, f.v < 0);
      else if (f.kind === "duck") for (let i = 0; i < f.n; i++) bit(g, "duck", f.x + i * 17, f.y + i * -8 + Math.sin(t / 8 + i), [0, 1, 2, 1][Math.floor(t / 3 + i) % 4]);
      else for (let i = 0; i < f.n; i++) bit(g, "bird", f.x - i * 11, f.y + ((i * 7) % 10) + Math.sin(t / 9 + i) * 2, Math.floor(t / 4 + i * 1.7) % 2);
    }
    g.restore();
  }

  private glacier(g: CanvasRenderingContext2D) {
    const { x, t, ice, left } = this;
    const moving = this.sliding && ice >= 1 && !this.stayPut;
    const out = Math.max(0, Math.min(1, (ice - 0.5) * 2));
    if (out > 0.6) bit(g, "balls", left ? x + W - 13 : x + 11, H - 15 + (moving ? Math.floor(t / 4) % 2 : 0), 0, left);
    iceEdge(g, x, 0, moving ? t / 5 : 0, out, left);
    // Snow all around him, and powder where he pushes.
    const n = Math.round(out * 20);
    for (let i = 0; i < n; i++) {
      const fx = (((i * 61 + Math.sin(t / 14 + i) * 5 + (left ? 1 : -1) * t * 0.8) % (W + 26)) + W + 26) % (W + 26);
      flake(g, Math.round(x - 13 + fx), Math.round(((i * 43 + t * (1 + (i % 3) * 0.3)) % (H - 8))));
    }
    if (!moving) return;
    for (let i = 0; i < 12; i++) {
      const a = (t + i * 5) % 15;
      const px = (left ? x + 9 - a * 1.1 - (i % 4) * 3 : x + W - 10 + a * 1.1 + (i % 4) * 3);
      flake(g, Math.round(px), Math.round(H - 5 - Math.sin((a / 15) * Math.PI) * (6 + (i % 5) * 3)));
    }
  }
}

const BOW = ["#e8596a", "#f6a52a", "#ffd95a", "#7cc576", "#4fa8e0", "#8f6fd0"];
function smallBow(g: CanvasRenderingContext2D, k: number) {
  for (let y = 0; y < 34; y++)
    for (let x = 0; x < 64 * k; x++) {
      const ring = Math.floor((22 - Math.hypot(x - 31.5, y - 33)) / 1.6);
      if (ring < 0 || ring > 5) continue;
      g.fillStyle = BOW[ring];
      g.fillRect(x, y, 1, 1);
    }
}
