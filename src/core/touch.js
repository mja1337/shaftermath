// Fingers on glass. This keeps track of them and says what each is doing; what that means in the game is up to controls.js. No page is needed until listen(), so tests can play it.
/** far: how far a finger slides before it counts as a drag, in page pixels. full: a drag this long aims as far as the skill reaches. quick: a touch shorter than this, that stayed put, is a tap. hold: a button held this long without a drag is meant to be held. ring: how far the stick goes. slack: how far a finger can be from the middle of the stick before anything happens. */
export const TOUCH = { far: 14, full: 78, quick: 280, hold: 200, ring: 50, slack: 7 };
/** A mouse that follows a touch this closely, in ms, is the browser pretending. */
const ECHO = 900, NONE = Object.freeze({ x: 0, y: 0, m: 0 });
/** Whether this is a phone or a tablet: fingers and nothing else. A laptop with a touch screen is not, until it is touched. */
export const handheld = (w = globalThis) => Boolean(w.matchMedia?.('(hover: none) and (pointer: coarse)')?.matches || (w.navigator?.maxTouchPoints > 1 && /Android|iPhone|iPad|Mobile|Macintosh/.test(w.navigator.userAgent || '')));

export class Touch {
  constructor(now = () => performance.now()) { this.now = now; this.last = -1e9; this.at = new Map(); this.sheets = new Map(); this.free = new Set(); this.letGo(); }
  /** Every finger on the picture is forgotten, and whatever it was doing with it. For when a panel opens, or the page is left. */
  letGo() { this.at.clear(); this.stick = null; this.held = new Map(); this.fresh = []; this.done = []; this.taps = []; }
  /** The mouse events that browsers make up after a touch. */
  echo() { return this.now() - this.last < ECHO; }

  /**
   * A finger comes down. zone: what it landed on, { slot } for a skill button, { stick } where the left thumb goes, or neither for the rest of the picture.
   * The stick is wherever the thumb lands, so nobody has to look for it.
   */
  down(id, x, y, zone = {}) {
    this.last = this.now(); const f = { x0: x, y0: y, x, y, t: this.last, far: 0, zone }; this.at.set(id, f);
    if (zone.slot !== undefined && !this.held.has(zone.slot)) { f.slot = zone.slot; this.held.set(f.slot, f); this.fresh.push(f.slot); } else if (zone.stick && !this.stick) { this.stick = f; f.cx = x; f.cy = y; }
  }
  move(id, x, y) {
    this.last = this.now(); const f = this.at.get(id); if (!f) return; f.x = x; f.y = y; f.far = Math.max(f.far, Math.hypot(x - f.x0, y - f.y0));
    if (f !== this.stick) return; const dx = x - f.cx, dy = y - f.cy, d = Math.hypot(dx, dy); if (d > TOUCH.ring) { f.cx = x - (dx / d) * TOUCH.ring; f.cy = y - (dy / d) * TOUCH.ring; } // the ring comes along, so turning round is always just as quick
  }
  /** lost: the system took the finger away, for a call or a swipe from the edge, so nothing is done with it. */
  up(id, lost = false) {
    this.last = this.now(); const f = this.at.get(id); if (!f) return; this.at.delete(id); if (f === this.stick) this.stick = null;
    if (f.slot !== undefined) { this.held.delete(f.slot); if (lost) this.fresh = this.fresh.filter((s) => s !== f.slot); else this.done.push(f); return; }
    if (!lost && f.zone.slot === undefined && f.far < TOUCH.far && this.last - f.t < TOUCH.quick) this.taps.push({ x: f.x, y: f.y });
  }
  /** Forgets every finger that is not in this list of the ones on the glass, in case the phone never said that it lifted. */
  only(touches) { const on = new Set([...touches].map((t) => t.identifier)); for (const id of [...this.at.keys()]) if (!on.has(id)) this.up(id, true); for (const id of [...this.sheets.keys()]) if (!on.has(id)) this.sheets.delete(id); for (const id of [...this.free]) if (!on.has(id)) this.free.delete(id); }
  /** Where the stick points on the screen, and how far: m from 0 to 1. The same shape as a pad's. */
  get l() { const f = this.stick; if (!f) return NONE; const x = f.x - f.cx, y = f.y - f.cy, d = Math.hypot(x, y); if (d < TOUCH.slack) return NONE; const m = Math.min(1, (d - TOUCH.slack) / (TOUCH.ring * 0.8 - TOUCH.slack)); return { x: (x / d) * m, y: (y / d) * m, m }; }
  /** Which way a finger has dragged from where it landed, and how far: k from 0 to 1. Nothing if it is back on its button. */
  static pull(f) { const x = f.x - f.x0, y = f.y - f.y0, d = Math.hypot(x, y); return d < TOUCH.far ? null : { x: x / d, y: y / d, k: Math.min(1, (d - TOUCH.far) / (TOUCH.full - TOUCH.far)) }; }
  age(f) { return this.now() - f.t; }
  /** What has happened since the last look, once. */
  take() { const { fresh, done, taps } = this; this.fresh = []; this.done = []; this.taps = []; return { fresh, done, taps }; }

  /**
   * Starts listening. on.zone(target, x, y): what is under a finger, as for down(), or { act } for something that happens at once, { sheet } for a panel, which scrolls by itself and is pressed when the finger lifts, or { leave } for what the browser should handle.
   * on.first(): any touch at all. on.press(act) and on.tap(x, y): one of those buttons, and a tap on a panel. on.flick(x, y, dx, dy): a finger that slid over one instead.
   */
  listen(on, doc = document) {
    const quiet = { passive: false, capture: true }, each = (e, fn) => { for (const t of e.changedTouches) fn(t); }, seen = new WeakSet();
    // What a finger does is told to whatever it landed on, and goes no further once that has been redrawn. So those are listened to as well, or a button or the stick would stay held for good. Hearing something twice does no harm
    const follow = (el) => { if (!el || el === doc || seen.has(el)) return; seen.add(el); for (const [k, fn] of [['touchmove', move], ['touchend', end(false)], ['touchcancel', end(true)]]) el.addEventListener(k, (e) => { if (!el.isConnected) fn(e); }, quiet); };
    doc.addEventListener('touchstart', (e) => {
      this.last = this.now(); on.first(); this.only(e.touches); let own = false;
      each(e, (t) => { follow(t.target); const z = on.zone(t.target, t.clientX, t.clientY); if (z.leave) { this.free.add(t.identifier); return; } if (z.sheet) { this.sheets.set(t.identifier, { x: t.clientX, y: t.clientY, far: 0 }); return; } own = true; if (z.act) on.press(z.act); else this.down(t.identifier, t.clientX, t.clientY, z); });
      if (own && e.cancelable) e.preventDefault();
    }, quiet);
    // A finger on a box to type in is the browser's from start to end. Safari hears of the slightest wobble, and if that is stopped it does not count as a tap: no keyboard
    const move = (e) => { let sheet = false, ours = false; each(e, (t) => { const s = this.sheets.get(t.identifier); if (s) { sheet = true; s.far = Math.max(s.far, Math.hypot(t.clientX - s.x, t.clientY - s.y)); } else if (!this.free.has(t.identifier)) { ours = true; this.move(t.identifier, t.clientX, t.clientY); } }); if (ours && !sheet && e.cancelable) e.preventDefault(); };
    const end = (lost) => (e) => each(e, (t) => {
      const s = this.sheets.get(t.identifier); if (this.free.delete(t.identifier)) { this.last = this.now(); return; } if (!s) { this.up(t.identifier, lost); return; }
      this.last = this.now(); this.sheets.delete(t.identifier); if (!lost && s.far >= TOUCH.far) on.flick?.(s.x, s.y, t.clientX - s.x, t.clientY - s.y); if (lost || s.far >= TOUCH.far) return; if (e.cancelable) e.preventDefault(); on.tap(t.clientX, t.clientY); // stopping it keeps the browser from making up a mouse click as well
    });
    doc.addEventListener('touchmove', move, quiet); doc.addEventListener('touchend', end(false), quiet); doc.addEventListener('touchcancel', end(true), quiet);
    doc.addEventListener('gesturestart', (e) => e.preventDefault(), quiet); // pinching, on an iPhone
  }
}
