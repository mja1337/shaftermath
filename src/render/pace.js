// Keeps the picture at 60 frames a second by drawing fewer pixels when the graphics card falls behind, and more when it can. No page or graphics card needed here, so tests can run it.
/**
 * How much of full size each step draws: [the picture as drawn, the finished picture built up from several of those].
 * The second one matters as much as the first. On a 5120 x 1440 screen it is 7.4 million pixels, and just finishing those takes half of the time there is.
 */
export const RUNGS = [[1, 1], [0.88, 0.95], [0.78, 0.88], [0.69, 0.82], [0.6, 0.75], [0.52, 0.68], [0.45, 0.6], [0.4, 0.52]];
/** The same for the town. Hardly anything moves there, so detail left out of one frame has turned up a few frames later. The finished picture can stay at full size for longest, and nobody sees that less is drawn. The last step is as cheap as the one above, for slow computers. */
export const CALM = [[1, 1], [0.85, 1], [0.7, 1], [0.58, 1], [0.5, 1], [0.44, 0.9], [0.41, 0.78], [0.4, 0.52]];
/** late: a frame that took this many ms longer than the screen needs has missed its turn. beat: how long the screen needs, unless it turns out to be slower than 60 a second. busy: with more script than this per frame, fewer pixels would not help. start: million pixels to begin with, both pictures together. easy: how many times that in town. quick: how long it stays on a step while every step up holds. sorry: how long after one that did not. drip: a share of late frames too small to notice at once, but not second after second. */
export const PACE = { late: 5, busy: 13, start: 7, easy: 1.4, beat: 1000 / 60, look: 500, settle: 260, wait: 2000, quick: 700, sorry: 12000, stay: 30000, slow: 24, drip: 0.024, peek: 150, most: 200000, again: 120000 };
const mid = (a) => [...a].sort((p, q) => p - q)[a.length >> 1];

/** On a phone or tablet: whether to carry on as it is when there are no pixels left to save. Their browsers often hand out frames unevenly for reasons of their own, and 3D at 45 a second is far better than what would come instead. low: it is on Low already, so the next thing down is Classic 2D. avg: ms for a frame. */
export const bear = (low, avg) => avg < (low ? 40 : 24);

export class Pace {
  /** @param room million pixels to begin with @param last the lowest step it may go down to @param hand a phone or tablet */
  constructor(room = PACE.start, last = RUNGS.length - 1, hand = false) { this.hand = hand; this.steps = RUNGS; this.room = room; this.last = last; this.rung = 0; this.wait = PACE.wait; this.calm = 0; this.trial = 0; this.stuck = 0; this.rough = 0; this.beat = PACE.beat; this.held = 0; this.again = PACE.again; this.fell = null; this.leak = 0; this.clear(); }
  clear(settle = 0) { this.f = []; this.js = []; this.sum = 0; this.settle = settle; }
  get size() { return this.steps[this.rung]; }
  /** Picks a first step for this many million pixels at full size, or goes straight back to the one that suited this screen before. steps: RUNGS or CALM. A town that has found its step is left alone for longer, because every try for more costs a few late frames. */
  start(drawn, whole, known, steps = RUNGS) { this.steps = steps; const i = steps.findIndex(([a, b]) => drawn * a * a + whole * b * b <= this.room * (steps === CALM ? PACE.easy : 1)); this.rung = Math.min(this.last, known >= 0 && known < steps.length ? known : i < 0 ? this.last : i); this.wait = known >= 0 && steps === CALM ? PACE.stay : PACE.wait; this.calm = this.trial = this.stuck = this.rough = 0; this.fell = null; this.clear(PACE.settle); }
  /** Another floor, or a fight that is over: whatever was too much before may be fine here, so it climbs again at once. */
  fresh() { this.leak = 0; this.wait = PACE.quick; this.calm = this.trial = this.stuck = this.rough = 0; this.fell = null; this.clear(PACE.settle); }
  /**
   * After every frame. ms: since the last one, by the screen's clock: a frame that is drawn on time can still be shown late. js: how much of that was script.
   * Returns how many steps it moved: more than 0 for fewer pixels, less than 0 for more. 'worse' and 'better' when there are no steps left that way.
   */
  frame(ms, js = 0) {
    if (ms > 250) { this.clear(PACE.settle); return 0; } if (this.settle > 0) { this.settle -= ms; return 0; } // the tab was away, a floor was being built, or the size has only just changed
    this.f.push(ms); this.js.push(js); this.sum += ms; if (this.sum < (this.trial ? PACE.peek : PACE.look) || this.f.length < (this.trial ? 6 : 10)) return 0; // a step up is judged at once, so a wrong one is hardly seen
    const n = this.f.length, late = this.f.filter((v) => v > this.beat + PACE.late).length / n, avg = this.sum / n, script = mid(this.js), took = this.sum, even = this.f.filter((v) => Math.abs(v - avg) < 3).length / n; this.clear(); this.late = late; this.avg = avg; const trying = this.trial; this.trial = Math.max(0, trying - took); if (trying && !this.trial && late < 0.04) this.wait = PACE.quick; // the last step up held, so the next one may come soon
    const low = this.steps === CALM && this.rung === CALM.length - 2 && avg < PACE.slow; // in town a few late frames are better than a blurred picture, so the last step is only for a computer that cannot keep up at all
    this.leak += (late - this.leak) * Math.min(1, took / 3000); if (this.leak > PACE.drip && !trying && late < 0.2 && script < PACE.busy && this.rung < this.last && !low) { this.leak = this.calm = this.rough = 0; this.later(); return this.move(1); } // one or two every second: a step down looks nearly the same now, and runs smoothly
    this.rough = late > 0.06 || avg > this.beat * 1.08 ? this.rough + 1 : 0;
    if (this.beat > PACE.beat && (avg < this.beat * 0.8 || (this.held += took) > this.again)) { if (this.held > this.again) this.again *= 2; this.beat = PACE.beat; this.held = 0; } // the battery saver may be off by now, so it looks again from time to time
    if (late > (trying ? 0.3 : 0.2) || this.rough > 1) { // many late at once, or a few every time, which is the kind of stutter you feel
      this.calm = this.rough = 0; if (script > PACE.busy) return 0; // the script is what is slow
      if (low) { this.trial = 0; this.later(); return 0; }
      if (this.trial > 0) { this.later(); this.trial = 0; return this.move(1); } // that last step up was one too many, so it waits longer before the next try
      this.fell ||= { avg, rung: this.rung };
      if (this.rung === this.last) return ++this.stuck > 2 && this.capped(avg, even) ? this.move(this.first - this.rung) : this.stuck > 2 ? ((this.stuck = 0), 'worse') : 0; if (this.steps === CALM) this.later(); return this.move(avg > 45 ? 3 : avg > 28 ? 2 : 1);
    }
    this.stuck = 0; if (this.calm > 2000) this.fell = null; if (late > 0.04) { this.calm = 0; return 0; } this.calm += took; if (this.calm < this.wait) return 0; this.calm = 0;
    if (!this.rung) return 'better'; this.trial = PACE.wait; return this.move(-1);
  }
  /**
   * A sixth of the pixels and not a millisecond faster, with every frame just as long as the next: the screen shows only 30 a second, so fewer pixels were for nothing.
   * The browser of a phone or tablet may also leave a little too long between frames, and not always as long, so there it is enough that fewer pixels made no difference. Slower than about 30 a second is not the browser's doing.
   */
  capped(avg, even) { const F = this.fell; this.first = F.rung; if (this.hand && this.rung > F.rung + 1 ? avg < 18 || avg > 36 : even < 0.9 || avg < 28) return false; if (avg < F.avg * 0.93 || F.rung > 4) return false; this.beat = avg; this.held = this.stuck = 0; this.fell = null; return true; }
  /** How long until the next try for more. The town always asks about the same of a computer, so one try that failed there is enough. */
  later() { this.wait = this.steps === CALM ? PACE.most : Math.min(PACE.most, Math.max(PACE.sorry, this.wait * 2)); }
  move(n) { const was = this.rung; this.leak = 0; this.rung = Math.max(0, Math.min(this.last, was + n)); this.clear(PACE.settle); return this.rung - was; }
}
