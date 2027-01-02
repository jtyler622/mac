import type { Mover } from "./mover";
import { controlAt } from "./motion";
import { keepPlace, lastPlace } from "./place";

/**
 * How Sheila the 8-bit turtle moves (JT, 2026-12-30): she rests in her shell at the bottom of the window, turns
 * around, and dives into the page as if it were water. She spends most of her time under it, as a see-through blue
 * shape, and now and then comes up to swim with smoke rings rising from her two nostrils. When she has something to tell she
 * dives quickly, and only her face in her sunglasses comes up to speak.
 * Her pictures come from scripts/buddies/draw_sheila.py; the numbers below must match it. The ripples and smoke are
 * drawn here, on a canvas of their own behind her. Nothing on the page itself changes.
 */
const SHEET = "/buddies/sheila.png";
const N = 80; // each picture is 80 x 80 pixels
const FLOOR = 79; // her feet stand on this row
const MID = 42; // the middle of her shell, or her face, in the water
const WATER = 210; // the ripple canvas is this many pixels across, with her in the middle
const HALF = WATER / 2;
const ANIMS = {
  shell: { row: 0, frames: 1, fps: 1 },
  wiggle: { row: 1, frames: 4, fps: 8 },
  peek: { row: 2, frames: 8, fps: 12 },
  cool: { row: 3, frames: 8, fps: 6 },
  legs: { row: 4, frames: 6, fps: 9 },
  turn: { row: 5, frames: 16, fps: 4 },
  wag: { row: 6, frames: 4, fps: 6 },
  dive: { row: 7, frames: 10, fps: 11 },
  out: { row: 8, frames: 8, fps: 10 },
  surface: { row: 9, frames: 8, fps: 9 },
  bob: { row: 10, frames: 8, fps: 5 },
  rise: { row: 11, frames: 6, fps: 9 },
  swim: { row: 12, frames: 8, fps: 7 },
  swim45: { row: 13, frames: 8, fps: 7 },
  swim90: { row: 14, frames: 8, fps: 7 },
  pop: { row: 15, frames: 6, fps: 14 },
  look: { row: 16, frames: 8, fps: 6 },
  talk: { row: 17, frames: 8, fps: 8 },
  deep0: { row: 18, frames: 8, fps: 7 },
  deep45: { row: 19, frames: 8, fps: 7 },
  deep90: { row: 20, frames: 8, fps: 7 },
  deep135: { row: 21, frames: 8, fps: 7 },
  deep180: { row: 22, frames: 8, fps: 7 },
} as const;
type Anim = keyof typeof ANIMS;
const SWIMS = { 0: "swim", 45: "swim45", 90: "swim90" } as const;
type Heading = 0 | 45 | 90 | 135 | 180;
/** While she swims: the way she faces, and the spot between her two nostrils in the picture. */
const NOSE: Partial<Record<Anim, { dx: number; dy: number; x: number; y: number }>> = {
  rise: { dx: 0, dy: -1, x: 40, y: 5 },
  swim: { dx: 0, dy: -1, x: 40, y: 5 },
  swim45: { dx: 0.707, dy: -0.707, x: 63, y: 15 },
  swim90: { dx: 1, dy: 0, x: 73, y: 38 },
};
const TOP_ROOM = 84; // stays below the top bar
const RIPPLE = ["#5fb9d6", "#8fd3e8", "#3f93b8"];
const SMOKE = ["#c9c5c2", "#aca7a4", "#6f6a68"]; // grey enough to show on white (JT, 2027-01-02)
const TELL_AGAIN_MS = 25_000; // how long she swims before she comes up with the same "!"

type Mode = "ground" | "deep" | "surface" | "face";
type SwimPlace = { x: number; up: number; mode: Mode; flip: boolean };
type Ring = { x: number; y: number; r: number; to: number; strong: boolean };
type Puff = { x: number; y: number; vx: number; vy: number; age: number; r: number; k: number };

/** Thrown inside a move that has been replaced by another one. */
class Stopped extends Error {}

let picture: HTMLImageElement | null = null;
const between = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T,>(list: T[]): T => list[Math.floor(Math.random() * list.length)];

export class Swimmer implements Mover {
  private x = 0; // left edge of her box in the window
  private y = 0; // top edge of it
  private scale = 2;
  private anim: Anim = "shell";
  private frame = 0;
  private flip = false;
  private mode: Mode = "ground";
  private gone = false; // out of sight, under the page
  private fade = 1;
  private run = 0; // goes up with every new move, which ends the one before
  private held = false;
  private frozen = false;
  private talking = false; // her speech bubble is open
  private carried = false; // someone is dragging her
  private wake = 0; // pixels she was dragged since the last ripple
  private telling = false; // there's a "!" nobody has tapped yet
  private toldAt = 0;
  private errand: (() => void) | null = null;
  private asleep = new Set<() => void>(); // moves waiting for the page to be looked at again
  private rings: Ring[] = [];
  private puffs: Puff[] = [];
  private portal = 0; // how far open the way into the page is, 0 to 1
  private breath = 0;
  private wet = false; // the ripple canvas has something on it
  private water: ReturnType<typeof setInterval> | undefined;
  private leavePage: (() => void) | undefined;

  /** layer: a zero-height strip at the bottom of the window. body: her box inside it. ripples: the canvas behind her. */
  constructor(private layer: HTMLElement, private body: HTMLElement, private canvas: HTMLCanvasElement, private ripples: HTMLCanvasElement) {}

  start() {
    this.layer.style.cssText = "position:fixed;top:auto;bottom:0";
    this.ripples.width = this.ripples.height = WATER;
    this.resize();
    const before = lastPlace<SwimPlace>("turtle");
    if (before) {
      this.x = before.x;
      this.y = window.innerHeight - before.up;
      this.mode = before.mode;
      this.flip = before.flip;
    } else this.x = this.width() - (N + 30) * this.scale;
    this.fit();
    if (!picture) {
      picture = new Image();
      picture.src = SHEET;
    }
    if (!picture.complete) picture.addEventListener("load", this.draw, { once: true });
    window.addEventListener("resize", this.resize);
    document.addEventListener("visibilitychange", this.seen);
    this.leavePage = keepPlace<SwimPlace>("turtle", () => ({ x: this.x, up: window.innerHeight - this.y, mode: this.mode, flip: this.flip }));
    this.water = setInterval(this.flow, 70);
    // Carries on with what she was doing on the last page.
    if (this.mode === "deep") this.begin(() => this.roam(false));
    else if (this.mode === "surface") this.begin(async () => {
      await this.swim(0, 1);
      await this.under();
      await this.roam();
    });
    else if (this.mode === "face") this.begin(async () => {
      await this.play("look", { loops: 2 });
      await this.sink();
      await this.roam();
    });
    else this.begin();
  }

  stop() {
    this.run++;
    this.wakeUp();
    this.leavePage?.();
    clearInterval(this.water);
    this.finish();
    window.removeEventListener("resize", this.resize);
    document.removeEventListener("visibilitychange", this.seen);
    picture?.removeEventListener("load", this.draw);
  }

  hold(on: boolean) {
    this.held = on;
    if (!on) this.talking = false;
  }

  freeze(on: boolean) {
    this.frozen = on;
    if (!on) this.wakeUp();
  }

  news() {
    this.telling = true;
    if (!this.talking && !this.frozen) this.begin(async () => {
      await this.tell();
      await this.roam();
    });
  }

  talk() {
    this.telling = false;
    this.held = this.talking = true;
    if (this.mode === "ground" && !this.gone) {
      this.begin(async () => {
        if (this.anim !== "cool") await this.play("peek");
        await this.wait(200);
        while (this.held) await this.play("cool");
        await this.play("peek", { back: true });
        await this.leap(); // the tap sends her into the page, without another rest (JT, 2027-01-02)
      });
    } else {
      this.begin(async () => {
        await this.faceUp(false);
        for (let i = 0; i < 3 && this.held; i++) await this.play("talk");
        while (this.held) await this.play("look");
        await this.sink();
        await this.roam();
      });
    }
  }

  // ---- Dragged and dropped

  /** In her shell she only slides along the bottom. In the water she can go anywhere. */
  along() {
    return this.mode === "ground";
  }

  grab() {
    if (this.gone) return false;
    this.finish(); // on her way to like something: it still counts
    this.carried = true;
    this.fade = 1;
    const { mode } = this;
    this.begin(async () => {
      if (mode === "ground") {
        this.rest();
        while (this.carried) await this.wait(100);
        return; // and her day starts again with a rest
      }
      // She keeps paddling, and stays a little while where she was dropped.
      const anim = mode === "face" ? "look" : mode === "surface" ? "swim" : this.anim.startsWith("deep") ? this.anim : "deep90";
      do await this.play(anim);
      while (this.carried);
      await this.play(anim, { loops: 4 });
      while (this.held) await this.play(anim);
      if (mode === "face") {
        this.toldAt = Date.now();
        await this.sink();
      } else if (mode === "surface") await this.under();
      await this.roam(mode !== "deep");
    });
    return true;
  }

  drag(left: number, top: number) {
    const { x, y } = this;
    this.x = left;
    this.y = top;
    this.fit();
    if (this.mode !== "ground") {
      this.wake += Math.hypot(this.x - x, this.y - y);
      if (this.wake > 70) {
        this.wake = 0;
        this.ring(0, 44, false);
      }
    }
    this.draw();
  }

  drop() {
    this.carried = false;
  }

  nudge(right: number, down: number) {
    this.drag(this.x + right, this.y + down);
  }

  setNew() {}
  happy() {}

  visit(button: Element, done: () => void) {
    this.finish();
    this.errand = done;
    this.begin(async () => {
      await this.vanish();
      await this.wait(250);
      const b = button.getBoundingClientRect();
      if (!button.isConnected || b.width === 0 || b.bottom < 0 || b.top > window.innerHeight) {
        this.finish();
        return this.roam();
      }
      // Her face right above the button, or under it when there's no room.
      this.x = b.left + b.width / 2 - (N / 2) * this.scale;
      this.y = b.top - 64 * this.scale;
      if (this.y < TOP_ROOM - 18 * this.scale) this.y = b.bottom - 16 * this.scale;
      await this.popUp();
      this.finish();
      await this.play("look", { loops: 2 });
      await this.sink();
      await this.roam();
    });
  }

  private finish() {
    const done = this.errand;
    this.errand = null;
    done?.();
  }

  // ---- One move after the other

  /** Does this, and then goes on with her day. */
  private begin(first?: () => Promise<void>) {
    const mine = ++this.run;
    this.portal = 0;
    void (async () => {
      try {
        await first?.();
        while (mine === this.run) await this.day(); // she can be stopped before the first move, too
      } catch (e) {
        if (!(e instanceof Stopped)) throw e;
      }
    })();
  }

  private async wait(ms: number) {
    const mine = this.run;
    await new Promise<void>((next) => setTimeout(next, ms));
    while (mine === this.run && (document.hidden || (this.frozen && !this.gone))) await new Promise<void>((next) => this.asleep.add(next));
    if (mine !== this.run) throw new Stopped();
  }

  private wakeUp() {
    const all = [...this.asleep];
    this.asleep.clear();
    all.forEach((next) => next());
  }

  private seen = () => {
    if (!document.hidden) this.wakeUp();
  };

  private async play(anim: Anim, { back = false, loops = 1, speed = 1, each }: { back?: boolean; loops?: number; speed?: number; each?: (i: number) => void } = {}) {
    const { frames, fps } = ANIMS[anim];
    this.anim = anim;
    for (let l = 0; l < loops; l++)
      for (let i = 0; i < frames; i++) {
        this.frame = back ? frames - 1 - i : i;
        each?.(i);
        this.draw();
        await this.wait(1000 / fps / speed);
      }
  }

  /** A stretch of rest at the bottom, sometimes a look around, then into the water. */
  private async day() {
    this.rest();
    await this.wait(between(11000, 13000)); // 8 seconds longer than before (JT, 2027-01-02)
    while (this.held) await this.wait(400);
    if (Math.random() < 0.4) {
      await this.play("wiggle");
      await this.play("peek");
      do await this.play("cool", { loops: 2 });
      while (this.held);
      await this.play("peek", { back: true });
      this.rest();
      await this.wait(1200);
      while (this.held) await this.wait(400);
    }
    await this.leap();
  }

  private async leap() {
    await this.dive();
    await this.wait(500);
    await this.roam();
  }

  private rest() {
    this.mode = "ground";
    this.gone = false;
    this.fade = 1;
    this.anim = "shell";
    this.frame = 0;
    this.flip = this.middle() > this.width() / 2;
    this.fit();
    this.draw();
  }

  // ---- In and out of the page

  private async dive() {
    this.mode = "ground";
    await this.play("legs");
    await this.wait(250);
    await this.play("turn");
    await this.play("wag", { loops: 2 });
    await this.through(1);
    this.mode = "deep";
    this.y = window.innerHeight * 0.6;
    this.fit();
  }

  /** Into the page, like walking through a portal. */
  private async through(speed: number) {
    await this.play("dive", {
      speed,
      each: (i) => {
        this.portal = Math.min(1, i / 5);
        if (i % 2 === 1 && i > 1) this.ring(6, 58);
      },
    });
    this.hide();
    for (let i = 4; i >= 0; i--) {
      this.portal = i / 5;
      await this.wait(60);
    }
  }

  /** Back out at the bottom, feet first on the floor. */
  private async home() {
    this.hide();
    this.mode = "ground";
    this.flip = this.middle() > this.width() / 2;
    this.fit();
    for (let i = 1; i <= 5; i++) {
      this.portal = i / 5;
      await this.wait(70);
    }
    this.gone = false;
    await this.play("out", {
      each: (i) => {
        if (i % 3 === 0) this.ring(6, 54);
        this.portal = 1 - (i + 1) / 8;
      },
    });
    await this.play("legs", { back: true });
  }

  private hide() {
    this.gone = true;
    this.fade = 1;
    this.draw();
  }

  /** Under the page most of the time, with a swim at the top in between, then home. fresh: she wasn't under it yet. */
  private async roam(fresh = true) {
    this.mode = "deep";
    for (let k = 0; k < 3; k++) {
      await this.deep(k ? 5 : 6, fresh || k > 0);
      if (this.telling && Date.now() - this.toldAt > TELL_AGAIN_MS) await this.tell();
      if (k === 2) break;
      this.clear();
      await this.surface();
      await this.play("rise");
      await this.swim(this.y > window.innerHeight * 0.3 ? 0 : 90, 2);
      if (Math.random() < 0.5) await this.swim(45, 1);
      await this.under();
    }
    await this.home();
  }

  private async fadeTo(to: number, ms = 280) {
    const from = this.fade;
    for (let i = 1; i <= 4; i++) {
      this.fade = from + ((to - from) * i) / 4;
      this.draw();
      await this.wait(ms / 4);
    }
  }

  private async deep(legs: number, fadeIn: boolean) {
    this.mode = "deep";
    let last = -1;
    this.gone = false;
    this.fade = fadeIn ? 0 : 1;
    for (let k = 0; k < legs; k++) {
      const at = this.y / window.innerHeight;
      const ways: Heading[] = at < 0.24 ? [90, 135, 180] : at > 0.6 ? [0, 45, 45] : [0, 45, 90, 90, 135];
      const way = pick(ways.filter((w) => w !== last));
      last = way;
      const side = this.middle() / this.width();
      if (side > 0.72) this.flip = true;
      else if (side < 0.28) this.flip = false;
      else if (Math.random() < 0.25) this.flip = !this.flip;
      this.anim = `deep${way}`;
      this.frame = 0;
      if (k === 0 && fadeIn) await this.fadeTo(1);
      await this.stroke(`deep${way}`, way, way === 0 || way === 180 ? 1 : 2, 2.4, 5.6, () => Math.random() < 0.5);
    }
    await this.fadeTo(0);
    this.hide();
  }

  private swim(way: 0 | 45 | 90, loops: number) {
    return this.stroke(SWIMS[way], way, loops, 1.6, 4.6, () => true);
  }

  /** A slow reach and a quick pull. While someone points at her she paddles on the spot. */
  private async stroke(anim: Anim, way: Heading, loops: number, slow: number, quick: number, ripples: () => boolean) {
    const a = (way * Math.PI) / 180;
    const once = () =>
      this.play(anim, {
        each: (i) => {
          if (i === 5 && ripples()) this.ring(0, 44, false);
          if (this.held) return;
          const v = (i >= 4 ? quick : slow) * this.scale;
          this.x += Math.sin(a) * v * (this.flip ? -1 : 1);
          this.y -= Math.cos(a) * v;
          this.fit();
        },
      });
    for (let l = 0; l < loops; l++) await once();
    while (this.held) await once();
  }

  private async surface() {
    this.mode = "surface";
    this.ring(0, 40);
    await this.wait(350);
    this.ring(0, 56);
    await this.wait(350);
    this.gone = false;
    await this.play("surface", { each: (i) => i % 2 === 0 && this.ring(0, 48 + i * 2) });
    await this.play("bob", { each: (i) => i % 4 === 0 && this.ring() });
  }

  private async under() {
    await this.play("rise", { back: true });
    await this.play("surface", { back: true, each: (i) => i % 3 === 1 && this.ring() });
    this.hide();
    this.mode = "deep";
    this.ring(0, 50);
    await this.wait(700);
  }

  // ---- Only her face

  /** Something to tell: her face comes up with the "!" and waits a while. */
  private async tell() {
    await this.faceUp(!this.held);
    await this.play("look", { loops: 9, each: (i) => i === 0 && this.ring(0, 56, false) });
    while (this.held) await this.play("look");
    this.toldAt = Date.now();
    await this.sink();
  }

  /** move: she can look for a spot where she isn't in front of a button. */
  private async faceUp(move: boolean) {
    if (this.mode === "face" && !this.gone) return;
    await this.vanish();
    await this.wait(300);
    if (move) this.clear();
    await this.popUp();
  }

  private async popUp() {
    this.mode = "face";
    this.flip = false;
    this.fit();
    this.ring(0, 44);
    await this.wait(260);
    this.gone = false;
    await this.play("pop", { each: (i) => i % 2 === 0 && this.ring(0, 56) });
  }

  private async sink() {
    await this.play("pop", { back: true, speed: 1.2, each: (i) => i % 3 === 0 && this.ring() });
    this.hide();
    this.mode = "deep";
    await this.wait(600);
  }

  /** Out of sight quickly, whatever she's doing. */
  private async vanish() {
    if (this.gone) {
      if (this.mode === "ground") this.y = window.innerHeight * 0.6;
    } else if (this.mode === "ground") {
      if (this.anim !== "dive") {
        if (this.anim !== "turn" && this.anim !== "wag") await this.play("legs", { speed: 3 });
        await this.play("turn", { speed: 5 });
      }
      await this.through(1.7);
      // She comes up not far above the spot where she went in.
      this.y = Math.max(window.innerHeight * 0.3, this.y - 70 * this.scale);
    } else if (this.mode === "deep") await this.fadeTo(0, 160);
    else if (this.mode === "face") await this.play("pop", { back: true, speed: 1.5 });
    else {
      if (this.anim !== "bob" && this.anim !== "surface") await this.play("rise", { back: true, speed: 3 });
      await this.play("surface", { back: true, speed: 2.4, each: (i) => i % 3 === 0 && this.ring() });
    }
    this.mode = "deep";
    this.hide();
  }

  /** Before she comes up: to the nearest spot, out of a few, where she isn't in front of a button, link or box. */
  private clear() {
    const { x, y } = this;
    for (let i = 0; i < 14; i++) {
      this.x = x + between(-1, 1) * i * 16 * this.scale;
      this.y = y + between(-1, 1) * i * 12 * this.scale;
      this.fit();
      if (!this.covers()) return;
    }
    this.x = x;
    this.y = y;
    this.fit();
  }

  private covers() {
    for (const dx of [20, 33, 47, 60]) for (const dy of [22, 35, 48, 62]) if (controlAt(this.x + dx * this.scale, this.y + dy * this.scale, this.layer)) return true;
    return false;
  }

  // ---- Where she is, and drawing

  private width = () => document.documentElement.clientWidth;
  private middle = () => this.x + (N / 2) * this.scale;

  private fit() {
    const s = this.scale;
    this.x = Math.max(-8 * s, Math.min(this.width() - (N - 8) * s, this.x));
    if (this.mode === "ground") this.y = window.innerHeight - FLOOR * s;
    else this.y = Math.max(TOP_ROOM - 16 * s, Math.min(window.innerHeight - (N - 4) * s, this.y));
  }

  private resize = () => {
    this.scale = this.width() < 700 ? 1.25 : 1.5; // about as big as Dougy (JT, 2027-01-01)
    this.body.style.width = this.body.style.height = `${N * this.scale}px`;
    this.ripples.style.width = this.ripples.style.height = `${WATER * this.scale}px`;
    this.fit();
    this.draw();
  };

  private draw = () => {
    this.body.style.transform = `translate(${Math.round(this.x)}px, ${Math.round(this.y - window.innerHeight)}px)`;
    // Out of sight she can't be tapped either; buddy.css goes by these.
    this.body.dataset.where = this.gone ? "air" : this.mode;
    this.body.dataset.move = this.anim;
    this.canvas.style.opacity = this.gone ? "0" : String(this.fade);
    const g = this.canvas.getContext("2d");
    if (!g || !picture?.complete || picture.naturalWidth === 0) return;
    const { row, frames } = ANIMS[this.anim];
    const sx = (this.frame % frames) * N;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, N, N);
    if (this.flip) g.setTransform(-1, 0, 0, 1, N, 0);
    if (!this.anim.startsWith("deep")) return g.drawImage(picture, sx, row * N, N, N, 0, 0, N, N);
    // Under water her outline wobbles.
    const t = performance.now() / 260;
    for (let j = 0; j < N; j += 2) g.drawImage(picture, sx, row * N + j, N, 2, Math.round(Math.sin(j / 7 + t) * 1.1), j, N, 2);
  };

  /** A ripple. down: how far under the middle of her box it starts. */
  private ring(down = 0, to = 62, strong = true) {
    this.rings.push({ x: this.middle(), y: this.y + (MID + down) * this.scale, r: 6, to, strong });
  }

  /** The water and the smoke move by themselves, a little faster than she does. */
  private flow = () => {
    if (document.hidden || this.frozen) return;
    this.smoke();
    const busy = this.rings.length > 0 || this.puffs.length > 0 || this.portal > 0;
    if (!busy && !this.wet) return;
    for (const o of this.rings) o.r += 1.6;
    this.rings = this.rings.filter((o) => o.r < o.to);
    const g = this.ripples.getContext("2d");
    if (!g) return;
    const s = this.scale;
    const cx = this.middle();
    const cy = this.y + MID * s;
    this.ripples.style.transform = `translate(${Math.round(cx - HALF * s)}px, ${Math.round(cy - HALF * s - window.innerHeight)}px)`;
    g.clearRect(0, 0, WATER, WATER);
    this.wet = busy;
    if (this.portal > 0) this.drawPortal(g);
    for (const o of this.rings) this.drawRing(g, o, HALF + (o.x - cx) / s, HALF + (o.y - cy) / s);
    for (const p of this.puffs) for (const edge of [1, 0]) this.drawPuff(g, p, Math.round(HALF + (p.x - cx) / s), Math.round(HALF + (p.y - cy) / s), edge);
  };

  private drawPortal(g: CanvasRenderingContext2D) {
    g.fillStyle = "rgba(95, 185, 214, 0.42)";
    const r = this.portal * 34;
    for (let j = -34; j <= 34; j++) {
      const w = Math.floor(Math.sqrt(Math.max(0, r * r - j * j)));
      if (!w) continue;
      if (j & 1) g.fillRect(HALF - w, HALF + j + 2, w * 2, 1);
      else for (let i = -w + ((j >> 1) & 1); i < w; i += 2) g.fillRect(HALF + i, HALF + j + 2, 1, 1);
    }
  }

  private drawRing(g: CanvasRenderingContext2D, o: Ring, px: number, py: number) {
    const age = o.r / o.to;
    const dots = Math.ceil(o.r * 7);
    const thick = age < 0.7 ? 2 : 1;
    for (let i = 0; i < dots; i++) {
      const a = (i / dots) * Math.PI * 2;
      const part = Math.floor(a * 4.1 + o.to);
      if (((part * 37 + 11) % 10) / 10 < age * 1.15 - 0.15) continue; // breaks up as it spreads
      const r = o.r + Math.sin(a * 5 + o.r * 0.35) * 1.1;
      g.fillStyle = RIPPLE[(part + Math.floor(o.r / 8)) % 3];
      g.fillRect(Math.round(px + Math.cos(a) * r), Math.round(py + Math.sin(a) * r), age < 0.45 && o.strong ? 2 : 1, thick);
    }
  }

  /** Smoke rings, one nostril and then the other. They grow, drift apart and rise until they're gone. */
  private smoke() {
    const nose = NOSE[this.anim];
    const s = this.scale;
    if (nose && !this.gone && this.mode === "surface" && (this.anim !== "rise" || this.frame > 3) && this.breath++ % 7 === 0) {
      const dx = this.flip ? -nose.dx : nose.dx;
      const { dy } = nose;
      const side = this.breath % 14 === 1 ? -1 : 1;
      const [px, py] = [-dy * side, dx * side];
      this.puffs.push({
        x: this.x + ((this.flip ? N - nose.x : nose.x) + px * 2.5) * s, y: this.y + (nose.y + py * 2.5) * s,
        vx: (dx * 2.6 + px * 1.3) * s, vy: (dy * 1.2 + py * 1.3) * s, age: 0, r: 2, k: Math.random() * 9,
      });
    }
    for (const p of this.puffs) {
      p.age++;
      p.x += p.vx + Math.sin(p.age * 0.3 + p.k) * 0.25 * s;
      p.y += p.vy - 2.1 * s;
      p.vx *= 0.9;
      p.vy *= 0.9;
      p.r = Math.min(7, p.r + 0.35);
    }
    this.puffs = this.puffs.filter((p) => p.age < 32);
  }

  /** One smoke ring: a light O with a grey edge, so it shows on any page. It breaks up at the end. */
  private drawPuff(g: CanvasRenderingContext2D, p: Puff, px: number, py: number, edge: number) {
    const R = Math.ceil(p.r + 2);
    for (let j = -R; j <= R; j++)
      for (let i = -R; i <= R; i++) {
        const off = Math.hypot(i, j) - p.r;
        if (off > 0.75 + edge || off < -0.75 - (p.r > 3.5 ? edge : 0)) continue; // a small one keeps its hole open
        if (p.age > 22 && ((i * 3 + j * 5) & 7) < (p.age - 22) * 0.8) continue;
        g.fillStyle = edge ? SMOKE[2] : i + j <= 0 ? SMOKE[0] : SMOKE[1];
        g.fillRect(px + i, py + j, 1, 1);
      }
  }
}
