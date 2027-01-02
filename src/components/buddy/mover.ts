/** What a buddy's moves have to offer. Dougy's are in motion.ts (Walker), Sheila's in swim.ts (Swimmer), the mountain's in weather.ts (Mountain). */
export interface Mover {
  start(): void;
  stop(): void;
  /** Stops where they are while someone points at them or reads their speech bubble. */
  hold(on: boolean): void;
  /** Told to stay put by someone with Reduce Motion on: nothing moves at all. */
  freeze(on: boolean): void;
  /** They have something to tell ("!"). strong: something really good. */
  news(strong: boolean): void;
  /** Someone tapped them, and their speech bubble opens. */
  talk(): void;
  /** A member who hasn't logged, posted or liked anything yet. */
  setNew(isNew: boolean): void;
  /** Handing over a Joint Point. */
  happy(on: boolean): void;
  /** Goes over to a like button and calls done when they're there (or straight away if they can't go). */
  visit(button: Element, done: () => void): void;
  /** For a buddy that stays awake once they're tapped: notes a tap, and says whether it's the one that woke them. */
  tap?(): boolean;
  /** For a buddy that stands on one side of the page: where that is, and sending them to the other one. */
  side?(): "left" | "right";
  slide?(to: "left" | "right"): void;

  // Dragging (JT, 2027-01-02). Every buddy has its own rules for where it can go.
  /** True when they can only be moved along the bottom of the window right now. */
  along(): boolean;
  /** Someone starts dragging them. False if they can't be picked up at this moment. */
  grab(): boolean;
  /** Where the top left corner of their box would be, in the window, if it followed the pointer. */
  drag(left: number, top: number): void;
  /** Let go. */
  drop(): void;
  /** The same without dragging: a step this many pixels to the right and down. */
  nudge(right: number, down: number): void;
}
