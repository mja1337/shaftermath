// How close you look at the mine: the mouse wheel goes closer, and back to the usual view, never further out than that, so nobody sees more than anybody else.

/** most: how much closer it gets. notch: how much one step of a wheel does (its size is in pixels). speed: how quickly the picture follows. rest: how long the wheel has to be still, in seconds, before the mine is drawn anew at that size. */
export const NEAR = { most: 1.9, notch: 0.0016, pinch: 0.012, speed: 13, rest: 0.12 };
const hold = (v) => (v > 1 ? Math.min(NEAR.most, v) : 1);

/**
 * close: how close the mine is drawn. push: how much the finished picture is enlarged on top of that, which costs nothing and lasts as long as the wheel turns.
 * It is never drawn closer than it is shown, or there would be nothing to show at the edges.
 */
export class Near {
  constructor(want = 1) { this.want = this.close = hold(want); this.push = 1; this.idle = 0; }
  get shown() { return this.close * this.push; }
  /** The wheel turned by dy pixels, up being less than nothing. pinch: two fingers on a trackpad, which counts in smaller steps. Returns whether that changes anything. */
  turn(dy, pinch = false) {
    const was = this.want, by = Math.max(-240, Math.min(240, dy || 0)); this.want = hold(was * Math.exp(-by * (pinch ? NEAR.pinch : NEAR.notch))); if (by > 0 && this.want < 1.02) this.want = 1;
    this.idle = 0; return this.want !== was;
  }
  /** One frame. how: 'cast' enlarges the picture while the wheel turns, 'smooth' draws every size in between, 'jump' waits until the wheel is still. */
  step(dt, how = 'cast') {
    const { want, shown } = this; this.idle += dt; if (this.close === want && this.push === 1) return;
    if (how === 'jump') { if (this.idle > NEAR.rest) this.close = want; this.push = 1; return; }
    const d = (want - shown) * (1 - Math.exp(-dt * NEAR.speed)), next = Math.abs(want - shown - d) < 0.002 ? want : shown + d; if (how === 'smooth') { this.close = next; this.push = 1; return; }
    if (want < this.close) this.close = 1; if (next === want && this.idle > NEAR.rest) this.close = want; this.push = next / this.close;
  }
  /** Straight to where it is going, when nobody is looking. */
  settle() { this.close = this.want; this.push = 1; }
}
