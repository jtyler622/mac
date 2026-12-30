/**
 * How Dougy the 8-bit orangutan moves: he walks along the bottom of the window, climbs its sides, and jumps up
 * to hold the edge of a strain cloud. When he likes a post, he hurries over to it. His pictures come from scripts/buddies/draw_dougy.py; the numbers below
 * must match it. Everything moves in steps of whole frames, so his planted hands and feet never slide.
 */
const SHEET = "/buddies/dougy.png";
const N = 80; // each picture is 80 x 80 pixels
const FLOOR = 79; // his feet stand on this row
const WALL = 62; // his hands hold a wall at this column
const STEP = 3; // pixels per frame
const ANIMS = {
  idle: { row: 0, frames: 8, fps: 5 },
  walk: { row: 1, frames: 8, fps: 9 },
  climb: { row: 2, frames: 8, fps: 8 },
  hang: { row: 3, frames: 8, fps: 4 },
  wave: { row: 4, frames: 4, fps: 7 },
  leap: { row: 5, frames: 4, fps: 14 },
} as const;
type Anim = keyof typeof ANIMS;

/** The clouds he can hold on to. */
const CLOUDS = ".cloud-open > .strain-cloud, .picked-cloud, .discover-cloud";
/** What he holds while he leaves a Joint Point. */
const LIKED = `${CLOUDS}, .post-card`;
const TOP_ROOM = 170; // stays below the top bar and the chatbot's cloud
const JUMP_TICKS = 11;
const CLING_TICKS = 40; // about 10 seconds

type Side = 1 | -1;
type Where = "ground" | "wall" | "air" | "cloud";
type Grip = { el: Element; side: Side; left: number };

/** Kept between pages, so he carries on where he was. */
let last: { x: number; dir: Side } | null = null;
let picture: HTMLImageElement | null = null;

export class Walker {
  private x = 0; // left edge of his box in the window
  private up = 0; // height above the ground
  private dir: Side = 1;
  private where: Where = "ground";
  private anim: Anim = "idle";
  private frame = 0;
  private left = 0; // ticks until the current rest is over
  private way: Side = 1; // climbing up or down
  private goal = 0;
  private jump: { from: { x: number; up: number }; grip: Grip | null; tick: number } | null = null;
  private grip: Grip | null = null;
  private calmUntil = 0; // no new cloud before this time
  private errand: { button: Element; cloud: Element | null; done: () => void } | null = null;
  private held = false;
  private still = false;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private scale = 2;

  /** layer: a zero-height strip as wide as the page. body: his box inside it. */
  constructor(private layer: HTMLElement, private body: HTMLElement, private canvas: HTMLCanvasElement) {}

  start(still: boolean) {
    this.still = still;
    this.resize();
    // The first time, he comes in near the right side but clear of the friends button.
    this.x = last?.x ?? this.width() - N * this.scale - 60;
    this.dir = last?.dir ?? -1;
    this.calmUntil = Date.now() + 5000;
    if (!picture) {
      picture = new Image();
      picture.src = SHEET;
    }
    if (!picture.complete) picture.addEventListener("load", this.draw, { once: true });
    window.addEventListener("resize", this.resize);
    document.addEventListener("visibilitychange", this.wake);
    if (still) this.set("idle");
    else this.set("walk");
    this.draw();
    this.wake();
  }

  stop() {
    clearTimeout(this.timer);
    this.finish();
    last = { x: this.x, dir: this.dir };
    window.removeEventListener("resize", this.resize);
    document.removeEventListener("visibilitychange", this.wake);
    picture?.removeEventListener("load", this.draw);
  }

  /** Stops where he is while someone points at him or reads his speech bubble. */
  hold(on: boolean) {
    if (this.held === on) return;
    this.held = on;
    if (this.where === "ground") {
      if (on) this.set("idle");
      else this.rest(4);
    }
  }

  /** Motion is off: he stands still. */
  setStill(still: boolean) {
    this.still = still;
    if (still) {
      this.finish();
      this.land();
      this.set("idle");
      this.draw();
    }
    this.wake();
  }

  wave() {
    if (this.still || this.where !== "ground") return;
    this.set("wave");
    this.left = 12;
  }

  /** Goes over to a like button and calls done when he's there (or straight away if he can't go). */
  visit(button: Element, done: () => void) {
    this.finish();
    this.errand = { button, cloud: button.closest(LIKED), done };
    if (this.still) this.finish();
  }

  private finish() {
    const e = this.errand;
    this.errand = null;
    e?.done();
  }

  private wake = () => {
    clearTimeout(this.timer);
    if (this.still || document.hidden) return;
    this.timer = setTimeout(() => {
      this.tick();
      this.wake();
    }, 1000 / (ANIMS[this.anim].fps * (this.errand && this.anim !== "leap" ? 2 : 1)));
  };

  private width = () => document.documentElement.clientWidth;
  private edge = (side: Side) => (side > 0 ? this.width() - WALL * this.scale : (WALL - N) * this.scale);
  private clamp = (x: number) => Math.max(this.edge(-1), Math.min(this.edge(1), x));

  private resize = () => {
    this.scale = this.width() < 700 ? 1.5 : 2;
    this.body.style.width = this.body.style.height = `${N * this.scale}px`;
    this.x = this.clamp(this.x);
    if (this.where === "wall") this.x = this.edge(this.dir);
    this.draw();
  };

  private set(anim: Anim) {
    this.anim = anim;
    this.frame = 0;
  }

  private rest(ticks: number) {
    this.set("idle");
    this.left = ticks;
  }

  private land() {
    this.where = "ground";
    this.up = 0;
    this.grip = this.jump = null;
    this.x = this.clamp(this.x);
  }

  private tick() {
    const step = STEP * this.scale;
    this.frame++;
    if (this.where === "air") this.fly();
    else if (this.where === "cloud") this.cling();
    else if (this.held) {
      if (this.where === "wall" && this.anim !== "hang") this.set("hang");
      if (this.anim === "wave" && --this.left <= 0) this.set("idle");
    } else if (this.where === "ground" && this.errand) this.hurry();
    else if (this.where === "wall") {
      if (this.errand) {
        // Down first.
        if (this.anim !== "climb") this.set("climb");
        this.way = -1;
      }
      if (this.anim === "hang") {
        if (--this.left <= 0) {
          this.set("climb");
          this.way = -1;
        }
      } else {
        this.frame = (this.frame - 1 + this.way + 8) % 8;
        this.up += step * this.way;
        if (this.way > 0 && this.up >= this.goal) {
          this.set("hang");
          this.left = 16;
        } else if (this.up <= 0) {
          this.land();
          this.dir = this.dir > 0 ? -1 : 1;
          this.rest(8);
        }
      }
    } else if (this.anim === "walk") {
      this.x += step * this.dir;
      const grip = Date.now() > this.calmUntil ? this.findCloud() : null;
      if (grip) this.leapTo(grip);
      else if (this.dir > 0 ? this.x >= this.edge(1) : this.x <= this.edge(-1)) {
        this.x = this.edge(this.dir);
        const room = window.innerHeight - TOP_ROOM - N * this.scale;
        if (room < 60) {
          this.dir = this.dir > 0 ? -1 : 1;
        } else {
          this.where = "wall";
          this.way = 1;
          this.goal = room * (0.45 + Math.random() * 0.55);
          this.set("climb");
        }
      } else if (Math.random() < 0.008) this.rest(14);
    } else if (--this.left <= 0) this.set("walk");
    this.draw();
  }

  /** On the ground with a post to like: runs until he can jump to it, or until he's right under it. */
  private hurry() {
    const { button, cloud } = this.errand!;
    const b = button.getBoundingClientRect();
    if (!button.isConnected || b.width === 0 || b.bottom < 0 || b.top > window.innerHeight) return this.finish();
    const under = this.clamp(b.left + b.width / 2 - (N / 2) * this.scale);
    let to = under;
    let grip: Grip | null = null;
    if (cloud) {
      const r = cloud.getBoundingClientRect();
      const highest = window.innerHeight - TOP_ROOM - N * this.scale * 0.8;
      // The nearer side that's low enough to reach and still on the screen.
      const sides = ([-1, 1] as Side[])
        .map((side) => ({ grip: { el: cloud, side, left: r.left } as Grip, spot: this.gripSpot({ el: cloud, side, left: r.left }) }))
        .filter(({ spot }) => spot.up > 0 && spot.up < highest)
        .sort((p, q) => Math.abs(p.spot.x - this.x) - Math.abs(q.spot.x - this.x));
      if (sides[0]) {
        grip = sides[0].grip;
        to = sides[0].spot.x;
      }
    }
    const far = to - this.x;
    if (Math.abs(far) <= (grip ? 150 : STEP) * this.scale) {
      if (far !== 0) this.dir = far > 0 ? 1 : -1;
      if (grip) return this.leapTo(grip);
      this.finish();
      return this.wave();
    }
    if (this.anim !== "walk") this.set("walk");
    this.dir = far > 0 ? 1 : -1;
    this.x = this.clamp(this.x + STEP * this.scale * this.dir);
  }

  /** Where his box goes when he holds a cloud's side: beside it if there's room, or over its empty rim if not. */
  private gripSpot(grip: Grip) {
    const r = grip.el.getBoundingClientRect();
    // The drawn cloud starts a little inside its box; a post is a plain box.
    const inset = grip.el.matches(CLOUDS) ? r.width * 0.07 : 0;
    const rim = grip.side < 0 ? r.left + inset : r.right - inset;
    const x = grip.side < 0 ? rim - WALL * this.scale : rim - (N - WALL) * this.scale;
    const top = r.top + r.height * 0.5 - N * 0.6 * this.scale;
    const margin = 20 * this.scale; // empty space beside him in his box
    return {
      x: Math.max(-margin, Math.min(this.width() - N * this.scale + margin, x)),
      up: window.innerHeight - FLOOR * this.scale - top,
      rect: r,
    };
  }

  /** A cloud he can reach from here: its side is just ahead of him and low enough to jump to. */
  private findCloud(): Grip | null {
    const reach = 110 * this.scale;
    const highest = window.innerHeight - TOP_ROOM - N * this.scale * 0.8;
    for (const el of document.querySelectorAll(CLOUDS)) {
      const r = el.getBoundingClientRect();
      if (r.width < 130 || r.bottom < 0 || r.top > window.innerHeight) continue;
      // His own side first: walking right he meets the left side of a cloud.
      for (const side of [this.dir > 0 ? -1 : 1, this.dir] as Side[]) {
        const grip = { el, side, left: r.left };
        const spot = this.gripSpot(grip);
        const ahead = (spot.x - this.x) * this.dir;
        if (ahead < 0 || ahead > reach || spot.up < 30 || spot.up > highest || this.crowded(spot, el)) continue;
        return grip;
      }
    }
    return null;
  }

  /** True when holding on there would put him over another cloud. */
  private crowded(spot: { x: number; up: number }, own: Element) {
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

  private leapTo(grip: Grip | null) {
    this.jump = { from: { x: this.x, up: this.up }, grip, tick: 0 };
    this.where = "air";
    this.set("leap");
  }

  private fly() {
    const j = this.jump!;
    j.tick++;
    if (!j.grip) {
      // Letting go: he drops faster and faster.
      this.frame = 3;
      this.up = Math.max(0, j.from.up - 2.2 * this.scale * j.tick * j.tick);
      this.x = this.clamp(this.x);
      if (this.up === 0) {
        this.land();
        this.calmUntil = Date.now() + 15000 + Math.random() * 15000;
        this.rest(6);
      }
      return;
    }
    if (j.tick <= 3) {
      this.frame = 0;
      return;
    }
    const t = Math.min(1, (j.tick - 3) / JUMP_TICKS);
    const to = this.gripSpot(j.grip);
    this.frame = 1 + (j.tick % 2);
    this.x = j.from.x + (to.x - j.from.x) * t;
    this.up = j.from.up + (to.up - j.from.up) * t + Math.sin(Math.PI * t) * 26 * this.scale;
    if (t < 1) return;
    if (!j.grip.el.isConnected || to.rect.bottom < 0 || to.rect.top > window.innerHeight) {
      this.finish();
      return this.leapTo(null);
    }
    this.grip = { ...j.grip, left: to.rect.left };
    this.dir = j.grip.side < 0 ? 1 : -1;
    this.x = to.x;
    this.up = to.up;
    this.where = "cloud";
    this.jump = null;
    this.set("hang");
    this.left = CLING_TICKS;
    if (this.errand?.cloud === j.grip.el) {
      this.finish();
      this.left = CLING_TICKS / 2; // he may be over some of the words on a phone
    }
  }

  /** Holding a cloud: he scrolls with the page, and drops off if it leaves the screen or moves sideways. */
  private cling() {
    const g = this.grip!;
    if (this.errand?.cloud === g.el) this.finish();
    else if (this.errand) this.left = 0; // lets go to visit another one
    const spot = this.gripSpot(g);
    const gone = !g.el.isConnected || spot.rect.width === 0 || Math.abs(spot.rect.left - g.left) > 6;
    const top = window.innerHeight - FLOOR * this.scale - spot.up;
    const outOfSight = top < 40 || spot.up < 0;
    if (gone || outOfSight || (!this.held && --this.left <= 0)) {
      this.up = gone ? this.up : Math.min(spot.up, window.innerHeight);
      if (outOfSight || this.up <= 0) {
        this.land();
        this.calmUntil = Date.now() + 8000;
        this.rest(4);
      } else this.leapTo(null);
      this.grip = null;
      return;
    }
    this.x = spot.x;
    this.up = spot.up;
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
    const g = this.canvas.getContext("2d");
    if (!g || !picture?.complete) return;
    const a = ANIMS[this.anim];
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, N, N);
    if (this.dir < 0) g.setTransform(-1, 0, 0, 1, N, 0);
    g.drawImage(picture, (this.frame % a.frames) * N, a.row * N, N, N, 0, 0, N, N);
  };
}
