/**
 * How Dougy the 8-bit orangutan moves (JT, 2026-12-30): he spends most of his time climbing the sides of the window
 * and travelling from cloud to cloud, one side of the page to the other: he holds their sides, swings hand over hand
 * along the bottom of them, and stops to hang on the way. On the ground he walks slowly, or runs on all fours when
 * he has a good match to tell someone about or a post to like.
 * On pages with no clouds, with brand-new members, and when nobody has tapped him for 10 minutes, he mostly sits on
 * the floor and scratches his head.
 * His pictures come from scripts/buddies/draw_dougy.py; the numbers below must match it. Everything moves in steps
 * of whole frames, so his planted hands and feet never slide.
 */
import type { Mover } from "./mover";
import { keepPlace, lastPlace, type Place } from "./place";

const SHEET = "/buddies/dougy.png";
const HAPPY_SHEET = "/buddies/dougy-happy.png"; // the same pictures with his eyes closed in happy curves
const N = 80; // each picture is 80 x 80 pixels
const FLOOR = 79; // his feet stand on this row
const WALL = 62; // his hands hold a wall at this column
const STEP = 3; // pixels per frame
const RUN_STEP = 5;
const ACROSS_STEP = 10;
const ANIMS = {
  idle: { row: 0, frames: 8, fps: 5 },
  walk: { row: 1, frames: 8, fps: 8 },
  climb: { row: 2, frames: 8, fps: 8 },
  hang: { row: 3, frames: 8, fps: 4 },
  wave: { row: 4, frames: 4, fps: 7 },
  leap: { row: 5, frames: 4, fps: 14 },
  run: { row: 6, frames: 8, fps: 14 },
  swing: { row: 7, frames: 8, fps: 14 },
  dangle: { row: 8, frames: 8, fps: 7 },
  sit: { row: 9, frames: 8, fps: 3 },
  scratch: { row: 10, frames: 8, fps: 5 },
  across: { row: 11, frames: 8, fps: 5 },
} as const;
type Anim = keyof typeof ANIMS;
const DANGLE_DROP = 13; // his hand is this much higher in the dangle pictures, so he hangs that much lower
const HAND = { x: 59, y: 11 }; // the hand that holds on in the dangle pictures

/** The clouds he can hold on to. */
const CLOUDS = ".cloud-open > .strain-cloud, .picked-cloud, .discover-cloud, .post-card";
const CONTROLS = "a, button, input, select, textarea, label, summary, [role=button]";
const TOP_ROOM = 170; // stays below the top bar and the chatbot's cloud
const REACH = 330; // how far he can jump or swing, in his own pixels
const HURRY_MS = 20_000;
const LONELY_MS = 10 * 60_000; // this long without a tap and he sits down
const TOUCHED = "sesh-buddy-touched";
const AWAY = "sesh-buddy-away";
const BAR = 84; // the top bar: he can't be dropped behind it
const HUNG = 56; // ticks he stays where he was dropped: 8 seconds
const SMALLEST = 76; // the narrowest cloud he holds: four across on a phone

type Side = 1 | -1;
type Where = "ground" | "wall" | "air" | "cloud" | "hung"; // hung: right where someone dropped him
type Spot = { x: number; up: number; rect: DOMRect };
/**
 * side: which side of the cloud he holds, or 0 for its bottom edge.
 * at: how far from the middle he holds on: up for a side, to the right for the bottom.
 */
type Grip = { el: Element; side: Side | 0; left: number; at: number };
type Target = { grip: Grip } | { wall: Side; up: number } | null; // null: he lets go

/** What he needs to carry on with on the next page. */
type Last = Place & { where: Where; anim: Anim; dir: Side; heading: Side; way: Side; goal: number; left: number };

let picture: HTMLImageElement | null = null;
let happyPicture: HTMLImageElement | null = null;

/** When someone last tapped him (or when they came to the site), leaving out any time the site was out of sight. */
let touchedAt = 0;
const save = (key: string, value: number) => {
  try {
    sessionStorage.setItem(key, String(value));
  } catch {}
};
const lastTouch = () => {
  if (!touchedAt) {
    try {
      touchedAt = Number(sessionStorage.getItem(TOUCHED)) || 0;
    } catch {}
    if (touchedAt) back();
    else touch();
  }
  return touchedAt;
};
const touch = () => {
  touchedAt = Date.now();
  save(TOUCHED, touchedAt);
};
/** They're looking at the site again: a phone keeps a tab for days, and that shouldn't leave him sitting. */
const back = () => {
  let away = 0;
  try {
    away = Number(sessionStorage.getItem(AWAY)) || 0;
  } catch {}
  if (!away) return;
  touchedAt = Math.min(Date.now(), touchedAt + Date.now() - away);
  save(TOUCHED, touchedAt);
  save(AWAY, 0);
};

/** The site's own button, link or box at this point of the window, behind him. */
export function controlAt(x: number, y: number, him: Element): HTMLElement | null {
  const hit = document.elementsFromPoint(x, y).find((el) => !him.contains(el));
  const control = hit?.closest<HTMLElement>(CONTROLS);
  // A cloud that is a link all over is fine to hold; what counts is the words or button you'd aim for.
  if (!control || control.matches(CLOUDS) || control.querySelector(CLOUDS)) return null;
  return [...control.getClientRects()].some((r) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) ? control : null;
}

const between = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T,>(list: T[]): T | undefined => list[Math.floor(Math.random() * list.length)];

export class Walker implements Mover {
  private x = 0; // left edge of his box in the window
  private up = 0; // height above the ground
  private dir: Side = 1;
  private where: Where = "ground";
  private anim: Anim = "idle";
  private frame = 0;
  private left = 0; // ticks until the current rest is over
  private way: Side = 1; // climbing up or down
  private goal = 0;
  private jump: { from: { x: number; up: number }; to: Target; tick: number; ticks: number } | null = null;
  private grip: Grip | null = null;
  private heading: Side = -1; // which way across the page he's travelling
  private moves = 0; // things left to do on this cloud
  private hops = 0; // clouds and walls since he last touched the ground
  private recent: Element[] = []; // clouds he was on lately
  private calmUntil = 0; // no new cloud before this time
  private hurryUntil = 0;
  private errand: { button: Element; cloud: Element | null; done: () => void } | null = null;
  private isNew = false;
  private isHappy = false;
  private held = false;
  private frozen = false;
  private carried = false; // someone is dragging him
  private looking = 0; // ticks left to find something to hold near where he was on the page before
  private forget = () => {};
  private timer: ReturnType<typeof setTimeout> | undefined;
  private scale = 2;

  /** layer: a zero-height strip as wide as the page. body: his box inside it. */
  constructor(private layer: HTMLElement, private body: HTMLElement, private canvas: HTMLCanvasElement) {}

  start() {
    lastTouch();
    this.resize();
    this.arrive(lastPlace<Last>("dougy"));
    this.forget = keepPlace<Last>("dougy", () => {
      const { x, up, where, anim, dir, heading, way, goal, left } = this;
      return { x, up, where, anim, dir, heading, way, goal, left };
    });
    this.calmUntil = Date.now() + 3000;
    if (!picture) {
      picture = new Image();
      picture.src = SHEET;
    }
    if (!picture.complete) picture.addEventListener("load", this.draw, { once: true });
    window.addEventListener("resize", this.resize);
    document.addEventListener("visibilitychange", this.seen);
    this.draw();
    this.wake();
  }

  /** Begins where he was on the page before. The first time, near the right side but clear of the friends button. */
  private arrive(last: Last | null) {
    this.set("walk");
    if (!last) {
      this.x = this.clamp(this.width() - N * this.scale - 60);
      this.dir = this.heading = -1;
      return;
    }
    this.x = last.x;
    this.dir = last.dir;
    this.heading = last.heading;
    this.up = Math.max(0, Math.min(this.ceiling(), last.up));
    if (last.where === "ground" || this.up < 20) {
      this.land();
      if (last.anim === "idle" || last.anim === "sit" || last.anim === "scratch") this.rest(last.anim, last.left);
    } else if (last.where === "wall") {
      this.where = "wall";
      this.x = this.edge(this.dir);
      this.up = Math.min(this.up, Math.max(20, this.wallTop()));
      this.way = last.way;
      this.goal = Math.min(last.goal, Math.max(0, this.wallTop()));
      if (last.anim === "climb") this.set("climb");
      else this.rest("hang", last.left);
    } else if (last.where === "hung") {
      this.where = "hung";
      this.set("dangle");
      this.left = last.left;
    } else {
      // He was on a cloud, or on his way to one, and it isn't here. He hangs on right there and looks for another.
      this.where = "air";
      this.looking = 10;
      this.set("dangle");
    }
  }

  /** On a new page: swings to the closest cloud once the page has some, or else to the closest side of the window. */
  private look() {
    const near = this.clouds(REACH)[0];
    if (near) return this.go({ grip: near.grip });
    if (--this.looking > 0) return;
    const side: Side = this.x + (N / 2) * this.scale > this.width() / 2 ? 1 : -1;
    this.go(this.wallTop() >= 60 ? { wall: side, up: Math.max(40, Math.min(this.wallTop(), this.up)) } : null);
  }

  stop() {
    clearTimeout(this.timer);
    this.finish();
    this.forget();
    window.removeEventListener("resize", this.resize);
    document.removeEventListener("visibilitychange", this.seen);
    picture?.removeEventListener("load", this.draw);
  }

  /** Stops where he is while someone points at him or reads his speech bubble. */
  hold(on: boolean) {
    if (this.held === on) return;
    this.held = on;
    if (this.where === "ground") {
      if (this.anim === "sit" || this.anim === "scratch") return; // stays sitting
      if (on) this.set("idle");
      else this.rest("idle", 4);
    }
  }

  // ---- Dragged and dropped

  along() {
    return false;
  }

  /** He can be picked up anywhere, and dangles from the pointer. */
  grab() {
    this.carried = true;
    this.where = "hung";
    this.looking = this.hops = 0;
    this.grip = this.jump = null;
    this.recent = [];
    touch();
    if (this.anim !== "dangle") this.set("dangle");
    this.draw();
    return true;
  }

  drag(left: number, top: number) {
    this.x = this.clamp(left);
    this.up = this.reachable(window.innerHeight - FLOOR * this.scale - top);
    this.draw();
  }

  /** He stays where he's dropped for a while, and then goes on from there. Close to the floor he stands on it, at a side he holds it. */
  drop() {
    this.carried = false;
    const side: Side = this.x + (N / 2) * this.scale > this.width() / 2 ? 1 : -1;
    if (this.up < 20 * this.scale) {
      this.land();
      this.rest("idle", 20);
    } else if (this.up <= this.wallTop() && Math.abs(this.x - this.edge(side)) < 8 * this.scale) {
      this.where = "wall";
      this.dir = side;
      this.heading = side > 0 ? -1 : 1;
      this.x = this.edge(side);
      this.rest("hang", 32);
    } else this.left = HUNG;
    this.draw();
  }

  nudge(right: number, down: number) {
    const top = window.innerHeight - FLOOR * this.scale - this.up;
    this.grab();
    this.drag(this.x + right, top + down);
    this.drop();
  }

  private reachable = (up: number) => Math.max(0, Math.min(window.innerHeight - BAR - (FLOOR - HAND.y) * this.scale, up));

  private onHung() {
    if (this.held) return;
    if (this.errand) return this.leave();
    if (--this.left > 0) return;
    this.looking = 1;
    this.look();
  }

  /** Told to stay put by someone with Reduce Motion on: not even his breathing moves. */
  freeze(on: boolean) {
    if (this.frozen === on) return;
    this.frozen = on;
    this.draw();
    this.wake();
  }

  /** A tip: he waves, and runs over when it's a really good one. */
  news(strong: boolean) {
    this.wave();
    if (strong) this.hurry(true);
  }

  /** They tapped him, and his speech bubble opens. */
  talk() {
    this.touched();
    this.hurry(false);
    this.hold(true);
    this.wave();
  }

  private wave() {
    if (this.frozen || this.where !== "ground") return;
    this.set("wave");
    this.left = 12;
  }

  /** They tapped him: he isn't lonely any more. */
  private touched() {
    touch();
    if (this.anim === "scratch") this.left = Math.min(this.left, 10);
  }

  /** A member who hasn't logged, posted or liked anything yet. */
  setNew(isNew: boolean) {
    this.isNew = isNew;
  }

  /** Gets his happy face ready, so it's there the moment they tap him. */
  static loadHappy() {
    if (happyPicture) return;
    happyPicture = new Image();
    happyPicture.src = HAPPY_SHEET;
  }

  /** Closes his eyes in two happy curves while he hands over a Joint Point. */
  happy(on: boolean) {
    this.isHappy = on;
    if (on) Walker.loadHappy();
    if (on && !happyPicture!.complete) happyPicture!.addEventListener("load", this.draw, { once: true });
    this.draw();
  }

  /** He has something good to tell: he comes down and runs back and forth for a while. */
  private hurry(on: boolean) {
    this.hurryUntil = on ? Date.now() + HURRY_MS : 0;
  }

  /** Goes over to a like button and calls done when he's there (or straight away if he can't go). */
  visit(button: Element, done: () => void) {
    this.finish();
    this.errand = { button, cloud: button.closest(CLOUDS), done };
  }

  private finish() {
    const e = this.errand;
    this.errand = null;
    e?.done();
  }

  private fast = () => this.errand !== null || Date.now() < this.hurryUntil;

  /** Time to sit on the floor: nothing to climb here, a brand-new member, or nobody has tapped him in a while. */
  private lounging = () =>
    !this.fast() &&
    (this.isNew || Date.now() - lastTouch() > LONELY_MS || ![...document.querySelectorAll(CLOUDS)].some((el) => el.getBoundingClientRect().width >= SMALLEST));

  private seen = () => {
    if (document.hidden) save(AWAY, Date.now());
    else back();
    this.wake();
  };

  private wake = () => {
    clearTimeout(this.timer);
    if (document.hidden || (this.frozen && this.where !== "air")) return;
    const quick = this.anim === "climb" && this.fast() && !this.held ? 1.8 : 1;
    this.timer = setTimeout(() => {
      this.tick();
      this.wake();
    }, 1000 / (ANIMS[this.anim].fps * quick));
  };

  private width = () => document.documentElement.clientWidth;
  private edge = (side: Side) => (side > 0 ? this.width() - WALL * this.scale : (WALL - N) * this.scale);
  private clamp = (x: number) => Math.max(this.edge(-1), Math.min(this.edge(1), x));
  /** The highest he goes. */
  private ceiling = () => window.innerHeight - TOP_ROOM - N * this.scale * 0.8;

  private resize = () => {
    this.scale = this.width() < 700 ? 1.5 : 2;
    this.body.style.width = this.body.style.height = `${N * this.scale}px`;
    this.x = this.clamp(this.x);
    if (this.where === "wall") this.x = this.edge(this.dir);
    if (this.where === "hung") this.up = this.reachable(this.up);
    this.draw();
  };

  private set(anim: Anim) {
    this.anim = anim;
    this.frame = 0;
  }

  private rest(anim: "idle" | "sit" | "scratch" | "hang", ticks: number) {
    this.set(anim);
    this.left = Math.round(ticks);
  }

  private land() {
    this.where = "ground";
    this.up = this.hops = 0;
    this.grip = this.jump = null;
    this.x = this.clamp(this.x);
  }

  private tick() {
    this.frame++;
    if (this.carried) return this.draw();
    if (this.looking > 0) this.look();
    else if (this.where === "hung") this.onHung();
    else if (this.where === "air") this.fly();
    else if (this.where === "cloud") this.onCloud();
    else if (this.where === "wall") this.onWall();
    else if (this.held) {
      if (this.anim === "wave" && --this.left <= 0) this.set("idle");
    } else if (this.errand) this.runErrand();
    else this.onGround();
    this.draw();
  }

  // ---- On the ground

  private onGround() {
    if (this.anim !== "walk" && this.anim !== "run") {
      this.left--;
      // Breaks are short when he's in a hurry, or when he'd be sitting in front of a button.
      const cutShort = this.anim !== "wave" && this.left % 4 === 0 && (this.fast() || this.covers(this.x, 0));
      if (this.left <= 0 || cutShort) this.setOff();
      return;
    }
    const running = this.fast();
    if (running !== (this.anim === "run")) this.set(running ? "run" : "walk");
    this.x += (running ? RUN_STEP : STEP) * this.scale * this.dir;
    this.heading = this.dir;
    const lounging = this.lounging();
    if (lounging && this.frame > 6 && Math.random() < 0.08 && !this.covers(this.x, 0)) return this.pause();
    if (!lounging && !running && Date.now() > this.calmUntil) {
      // The next cloud ahead of him.
      const grip = pick(this.clouds(150).filter((c) => (c.spot.x - this.x) * this.dir >= 0))?.grip;
      if (grip) return this.go({ grip });
    }
    if (this.dir > 0 ? this.x >= this.edge(1) : this.x <= this.edge(-1)) {
      this.x = this.edge(this.dir);
      if (running || this.wallTop() < 60 || (lounging && Math.random() < 0.5)) this.dir = this.dir > 0 ? -1 : 1;
      else this.startWall(1);
    } else if (!running && Math.random() < 0.02 && !this.covers(this.x, 0)) this.pause();
  }

  private pause() {
    if (this.lounging()) this.rest("scratch", between(200, 400)); // 40 to 80 seconds
    else if (Math.random() < 0.55) this.rest("sit", between(14, 24));
    else this.rest("idle", between(12, 22));
  }

  /** Heads for whichever is closer: a side of the window or a cloud above. */
  private setOff() {
    const middle = this.x + (N / 2) * this.scale;
    let to = middle > this.width() / 2 ? this.width() : 0;
    for (const { spot } of this.clouds(Infinity)) if (Math.abs(spot.x + (N / 2) * this.scale - middle) < Math.abs(to - middle)) to = spot.x + (N / 2) * this.scale;
    this.dir = to > middle ? 1 : -1;
    this.set(this.fast() ? "run" : "walk");
  }

  // ---- On the sides of the window

  private wallTop = () => window.innerHeight - TOP_ROOM - N * this.scale;

  private startWall(way: Side) {
    this.where = "wall";
    this.heading = this.dir > 0 ? -1 : 1; // next, across to the other side
    this.way = way;
    this.goal = way > 0 ? Math.max(this.up, this.wallTop() * (this.lounging() ? between(0.25, 0.5) : between(0.45, 1))) : this.up * between(0, 0.6);
    if (this.goal < 40) this.goal = 0;
    this.set("climb");
  }

  private onWall() {
    if (this.held) {
      if (this.anim !== "hang") this.rest("hang", 4);
      return;
    }
    if (this.errand) {
      const grip = this.toLike();
      if (grip) return this.go({ grip });
    }
    if (this.fast()) {
      if (this.anim !== "climb" || this.way > 0) this.startWall(-1);
      this.goal = 0;
    }
    if (this.anim === "hang") {
      if (--this.left > 0) return;
      if (Date.now() > this.calmUntil && this.hops < 16 && !this.lounging()) {
        const next = this.nextCloud();
        if (next) return this.go({ grip: next.grip });
      }
      return this.startWall(this.up < this.wallTop() * 0.35 && Math.random() < 0.7 && !this.lounging() ? 1 : -1);
    }
    this.frame = (this.frame - 1 + this.way + 8) % 8;
    this.up += STEP * this.scale * this.way;
    if (this.up <= 0) {
      this.land();
      this.dir = this.dir > 0 ? -1 : 1;
      if (this.fast()) this.setOff();
      else this.pause();
    } else if (this.way > 0 ? this.up >= this.goal : this.up <= this.goal) {
      // Doesn't stop in front of a button: a little further, if there's room.
      const further = this.goal + 24 * this.scale * this.way;
      if (this.covers(this.x, this.up) && further > 40 && further < this.wallTop()) this.goal = further;
      else this.rest("hang", between(8, 20));
    }
  }

  // ---- On a cloud

  /** Where his box goes when he holds a cloud's side: beside it if there's room, or over its empty rim if not. */
  private spot(grip: Grip): Spot {
    const r = grip.el.getBoundingClientRect();
    if (grip.side === 0) {
      // Under it. He faces the way he's going, and his hand is on the edge.
      const off = Math.min(1, Math.abs(grip.at) / (r.width / 2 || 1));
      const y = r.bottom - r.height * (0.05 + 0.3 * (1 - Math.sqrt(1 - off * off)));
      const x = r.left + r.width / 2 + grip.at;
      return {
        x: x - (this.heading > 0 ? HAND.x : N - HAND.x) * this.scale,
        up: window.innerHeight - FLOOR * this.scale - (y - HAND.y * this.scale),
        rect: r,
      };
    }
    // A strain cloud starts a little inside its box, and every cloud is rounder towards the top and bottom.
    const off = Math.min(1, Math.abs(grip.at) / (r.height / 2 || 1));
    const inset = r.width * ((grip.el.matches(".post-card") ? 0 : 0.07) + 0.35 * (1 - Math.sqrt(1 - off * off)));
    const rim = grip.side < 0 ? r.left + inset : r.right - inset;
    const x = grip.side < 0 ? rim - WALL * this.scale : rim - (N - WALL) * this.scale;
    const top = r.top + r.height * 0.5 - grip.at - N * 0.6 * this.scale;
    const margin = 20 * this.scale; // empty space beside him in his box
    return {
      x: Math.max(-margin, Math.min(this.width() - N * this.scale + margin, x)),
      up: window.innerHeight - FLOOR * this.scale - top,
      rect: r,
    };
  }

  private fits = (s: Spot) => s.up >= 20 && s.up <= this.ceiling();

  /** Clouds he can get to from here with a jump of this many of his pixels, nearest first. */
  private clouds(reach: number): { grip: Grip; spot: Spot }[] {
    const found: { grip: Grip; spot: Spot; far: number }[] = [];
    for (const el of document.querySelectorAll(CLOUDS)) {
      if (el === this.grip?.el || this.recent.includes(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.width < SMALLEST || r.bottom < 0 || r.top > window.innerHeight) continue;
      for (const side of [-1, 1, 0] as const) {
        const grip: Grip = { el, side, left: r.left, at: side === 0 ? -this.heading * r.width * 0.24 : 0 };
        const spot = this.spot(grip);
        const far = Math.hypot(spot.x - this.x, this.where === "ground" ? 0 : spot.up - this.up);
        if (far > reach * this.scale || !this.fits(spot)) continue;
        // Hanging under a cloud he may cover a little of the one below (JT); taps on its buttons go through him.
        if (side !== 0 && (this.crowded(spot, el) || this.covers(spot.x, spot.up))) continue;
        found.push({ grip, spot, far });
      }
    }
    return found.sort((a, b) => a.far - b.far);
  }

  /** The next cloud on his way across the page: one of the nearest few ahead of him. */
  private nextCloud() {
    return pick(this.clouds(REACH).filter((c) => (c.spot.x - this.x) * this.heading > 24 * this.scale).slice(0, 3));
  }

  /** True when holding on there would put him over another cloud. */
  private crowded(spot: Spot, own: Element) {
    const s = this.scale;
    const box = { left: spot.x + 22 * s, right: spot.x + 58 * s };
    const top = window.innerHeight - FLOOR * s - spot.up;
    for (const el of document.querySelectorAll(CLOUDS)) {
      if (el === own) continue;
      const r = el.getBoundingClientRect();
      const wide = Math.min(box.right, r.right) - Math.max(box.left, r.left);
      const tall = Math.min(top + 74 * s, r.bottom) - Math.max(top + 12 * s, r.top);
      if (wide > 14 * s && tall > 14 * s) return true;
    }
    return false;
  }

  /** True when he'd be in front of a button, link or box to type in. */
  private covers(x: number, up: number) {
    const s = this.scale;
    const top = window.innerHeight - FLOOR * s - up;
    for (const dx of [21, 32, 43, 54, 60])
      for (const dy of [14, 26, 38, 50, 62, 76]) {
        if (controlAt(x + dx * s, top + dy * s, this.layer)) return true;
      }
    return false;
  }

  private onCloud() {
    const g = this.grip!;
    const spot = this.spot(g);
    const drop = this.anim === "dangle" && g.side !== 0 ? DANGLE_DROP * this.scale : 0;
    const top = window.innerHeight - FLOOR * this.scale - spot.up;
    // He scrolls with the page, and drops off if the cloud leaves the screen or moves sideways.
    if (!g.el.isConnected || spot.rect.width === 0 || Math.abs(spot.rect.left - g.left) > 6) return this.go(null);
    if (top < 40 || spot.up < 0) {
      this.land();
      this.calmUntil = Date.now() + 3000;
      return this.rest("idle", 6);
    }
    this.x = spot.x;
    this.up = Math.max(0, spot.up - drop);
    if (this.errand) {
      if (this.errand.cloud === g.el) this.finish();
      else return this.leave();
    }
    if (!this.held && this.fast()) return this.go(null);
    if (g.side === 0) return this.under(g, spot);
    if (this.held) {
      if (this.anim !== "hang") this.rest("hang", 4);
      return;
    }
    if (this.anim === "climb") {
      this.frame = (this.frame - 1 + this.way + 8) % 8;
      g.at += STEP * this.scale * this.way;
      if (this.way > 0 ? g.at >= this.goal : g.at <= this.goal) this.rest("hang", between(5, 12));
      return;
    }
    if (--this.left > 0) return;
    if (this.moves-- <= 0) return this.leave();
    // Something else to do here: get under the cloud, swing from one hand, or climb along the side.
    const below: Grip = { el: g.el, side: 0, left: g.left, at: -this.heading * spot.rect.width * 0.24 };
    if (g.side === -this.heading && Math.random() < 0.6 && this.fits(this.spot(below))) return this.go({ grip: below });
    const at = spot.rect.height * between(0.1, 0.26) * (g.at > 0 ? -1 : 1);
    const there = this.spot({ ...g, at });
    if (Math.random() < 0.5 && this.fits(there) && !this.covers(there.x, there.up)) {
      this.way = at > g.at ? 1 : -1;
      this.goal = at;
      this.set("climb");
    } else if (this.anim === "dangle" || this.covers(spot.x, spot.up - DANGLE_DROP * this.scale)) this.rest("hang", between(6, 12));
    else {
      this.set("dangle");
      this.up = Math.max(0, spot.up - DANGLE_DROP * this.scale);
      this.left = 8 * Math.round(between(2, 4));
    }
  }

  /** Under a cloud: hangs, goes hand over hand to the other end, hangs again, and swings on. */
  private under(g: Grip, spot: Spot) {
    if (this.anim === "across" && !this.held) {
      g.at += ACROSS_STEP * this.scale * this.heading;
      if ((this.goal - g.at) * this.heading <= 0) this.dangle(1, 3);
      else if (Math.random() < 0.02) this.dangle(1, 2);
      return;
    }
    if (this.anim !== "dangle") this.dangle(1, 2);
    if (this.held || --this.left > 0) return;
    const end = this.heading * spot.rect.width * 0.26;
    if ((end - g.at) * this.heading <= 2 * ACROSS_STEP * this.scale) return this.leave();
    this.goal = end;
    this.set("across");
  }

  private dangle(from: number, to: number) {
    this.set("dangle");
    this.left = 8 * Math.round(between(from, to));
  }

  /** Off to the next cloud, the side of the window or the ground. */
  private leave() {
    const like = this.errand && this.toLike();
    if (like) return this.go({ grip: like });
    if (this.errand || this.hops >= 16 || this.lounging()) return this.go(null);
    const next = this.nextCloud();
    const side = this.heading;
    const nearWall = Math.abs(this.edge(side) - this.x) <= REACH * this.scale && this.wallTop() >= 60;
    if (next) return this.go({ grip: next.grip });
    if (nearWall) return this.go({ wall: side, up: Math.max(40, Math.min(this.wallTop(), this.up + between(-60, 40))) });
    // Nothing further this way: back the way he came, or down.
    this.heading = side > 0 ? -1 : 1;
    const back = this.nextCloud();
    this.go(back && Math.random() < 0.7 ? { grip: back.grip } : null);
  }

  // ---- In the air

  private go(to: Target) {
    this.looking = 0;
    let far = 0;
    if (to) {
      const p = "grip" in to ? this.spot(to.grip) : { x: this.edge(to.wall), up: to.up };
      far = Math.hypot(p.x - this.x, p.up - this.up) / this.scale;
      this.dir = p.x === this.x ? this.dir : p.x > this.x ? 1 : -1;
    }
    this.jump = { from: { x: this.x, up: this.up }, to, tick: 0, ticks: Math.round(9 + far / 18) };
    // From the ground he jumps. From anywhere else, or to like something, he swings.
    this.set(to && (this.where !== "ground" || this.errand) ? "swing" : "leap");
    this.where = "air";
    this.grip = null;
  }

  private fly() {
    const j = this.jump!;
    j.tick++;
    if (!j.to) {
      // Letting go: he drops faster and faster.
      this.frame = 3;
      this.up = Math.max(0, j.from.up - 2.2 * this.scale * j.tick * j.tick);
      this.x = this.clamp(this.x);
      if (this.up === 0) {
        this.land();
        this.calmUntil = Date.now() + between(4000, 9000);
        if (this.fast()) this.setOff();
        else this.pause();
      }
      return;
    }
    const crouch = j.from.up === 0 ? 3 : 0;
    if (j.tick <= crouch) {
      this.frame = 0;
      return;
    }
    const t = Math.min(1, (j.tick - crouch) / j.ticks);
    const to = "grip" in j.to ? this.spot(j.to.grip) : { x: this.edge(j.to.wall), up: j.to.up };
    if ("grip" in j.to && (!j.to.grip.el.isConnected || to.up < 0 || to.up > window.innerHeight - 60)) {
      // The page scrolled away from under him, or the cloud is gone: he drops from where he is.
      if (this.errand?.cloud === j.to.grip.el) this.finish();
      return this.go(null);
    }
    this.frame = this.anim === "swing" ? Math.min(7, Math.floor(t * 8)) : 1 + (j.tick % 2);
    // Up and over from the ground; down and through, like on a vine, from anywhere else.
    const curve = crouch ? 26 : -Math.min(30, j.ticks * 1.4);
    this.x = j.from.x + (to.x - j.from.x) * t;
    this.up = Math.max(0, j.from.up + (to.up - j.from.up) * t + Math.sin(Math.PI * t) * curve * this.scale);
    if (t < 1) return;
    this.jump = null;
    this.hops++;
    this.x = to.x;
    this.up = to.up;
    if ("wall" in j.to) {
      this.dir = j.to.wall;
      this.heading = this.dir > 0 ? -1 : 1;
      this.where = "wall";
      this.recent = [];
      return this.rest("hang", between(4, 10));
    }
    const { grip } = j.to;
    const { rect } = to as Spot;
    const liking = this.errand?.cloud === grip.el;
    this.grip = { ...grip, left: rect.left };
    this.dir = grip.side === 0 ? this.heading : grip.side < 0 ? 1 : -1;
    this.where = "cloud";
    this.recent = [grip.el, ...this.recent].slice(0, 2);
    if (grip.side === 0) this.dangle(1, 2);
    else this.rest("hang", liking ? 16 : between(6, 14));
    this.moves = liking ? 0 : Math.round(between(1, 3));
    if (liking) this.finish();
  }

  // ---- Giving a Joint Point

  /** The side of the post or log he's on his way to, once it's close enough to jump to. */
  private toLike(): Grip | null {
    const cloud = this.errand?.cloud;
    if (!cloud?.isConnected) return null;
    const left = cloud.getBoundingClientRect().left;
    const sides = ([-1, 1] as Side[])
      .map((side) => ({ el: cloud, side, left, at: 0 }))
      .map((grip) => ({ grip, spot: this.spot(grip) }))
      .filter(({ spot }) => spot.up > 0 && spot.up < this.ceiling())
      .map((s) => ({ ...s, far: Math.abs(s.spot.x - this.x), over: this.covers(s.spot.x, s.spot.up) }))
      .sort((p, q) => Number(p.over) - Number(q.over) || p.far - q.far);
    const best = sides[0];
    return best && best.far <= (this.where === "ground" ? 150 : REACH) * this.scale ? best.grip : null;
  }

  /** On the ground with a post to like: runs until he can jump to it, or until he's right under it. */
  private runErrand() {
    const { button } = this.errand!;
    const b = button.getBoundingClientRect();
    if (!button.isConnected || b.width === 0 || b.bottom < 0 || b.top > window.innerHeight) return this.finish();
    const grip = this.toLike();
    if (grip) return this.go({ grip });
    const far = this.clamp(b.left + b.width / 2 - (N / 2) * this.scale) - this.x;
    if (Math.abs(far) <= RUN_STEP * this.scale) {
      this.finish();
      return this.wave();
    }
    if (this.anim !== "run") this.set("run");
    this.dir = far > 0 ? 1 : -1;
    this.x = this.clamp(this.x + RUN_STEP * this.scale * this.dir);
  }

  private draw = () => {
    const s = this.scale;
    // On a cloud he belongs to the page, so he scrolls with it. Anywhere else he belongs to the window.
    const onPage = this.where === "cloud";
    this.layer.style.position = onPage ? "absolute" : "fixed";
    this.layer.style.top = onPage ? "0" : "auto";
    this.layer.style.bottom = onPage ? "auto" : "0";
    const y = onPage ? window.scrollY + window.innerHeight - FLOOR * s - this.up : -FLOOR * s - this.up;
    this.body.style.transform = `translate(${Math.round(this.x)}px, ${Math.round(y)}px)`;
    this.body.dataset.where = this.where;
    this.body.dataset.move = this.anim;
    const g = this.canvas.getContext("2d");
    if (!g || !picture?.complete) return;
    const a = ANIMS[this.anim];
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, N, N);
    if (this.dir < 0) g.setTransform(-1, 0, 0, 1, N, 0);
    const face = this.isHappy && happyPicture?.complete && happyPicture.naturalWidth > 0 ? happyPicture : picture;
    g.drawImage(face, (this.frame % a.frames) * N, a.row * N, N, N, 0, 0, N, N);
  };
}
