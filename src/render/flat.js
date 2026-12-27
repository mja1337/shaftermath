// Classic 2D that finds out what suits the computer. The graphics card is the quickest painter on most, but an old one chokes on the hundreds of small
// curves in every frame, where the processor hardly notices them. So the card starts, and if it cannot keep up the processor takes over, with
// everything that does not move made to size beforehand, and with fewer pixels if it must. What worked is remembered for this window.
import { Renderer } from './renderer.js';
import { makeCanvas, paintBy, glowSprite, isoX, isoY } from './iso.js';
import { forgetSprites } from './tiles.js';
import { Pace } from './pace.js';

/** How much of full size each step paints. */
export const SHARES = [1, 0.86, 0.74, 0.64, 0.56, 0.5];
/** slow: the card is not coping when an average frame takes this many ms, twice in a row for wait ms each. settle: nothing counts just after arriving, when much is drawn for the first time. prove: how long the processor gets to do better. away: a frame longer than this means the tab was out of sight. */
export const SWITCH = { slow: 24, wait: 1500, settle: 1500, prove: 6000, away: 1000 };

/** Colour laid into the darkness covers what is under it as well, so the darkness is thinned there first. */
const COLOUR = [['destination-out', 0.48], ['lighter', 0.29]];

export class FlatRenderer extends Renderer {
  /** @param known what suited each window before: a step of SHARES, for the ones where the processor paints @param settle called with a new one */
  constructor(canvas, known = {}, settle) { super(canvas); this.known = known; this.settle = settle; this.page = canvas; this.pace = new Pace(Infinity, SHARES.length - 1); this.steps = SHARES.map((s) => [s, s]); this.reset(); this.begin(); }
  get coarse() { return this.byHand ? 8 : 4; }
  get key() { return `2d ${this.w}x${this.h}@${window.devicePixelRatio || 1}`; }
  reset() { this.sum = this.n = this.worst = 0; }
  /** An average frame, leaving out the longest: one hitch says nothing. */
  get usual() { return (this.sum - this.worst) / Math.max(1, this.n - 1); }
  /** Another window: starts with whatever suited it before. */
  begin() { const k = this.known[this.key], hand = k >= 0; this.sized = this.key; this.gaveUp = false; this.card = this.strikes = 0; this.quiet = SWITCH.settle; this.pace.start(0, 0, hand ? k : 0, this.steps); this.hand(hand); }
  /** on: the processor paints, on a canvas of its own under the page's, which then only catches the mouse. A canvas can never change its painter. */
  hand(on) {
    this.byHand = on; paintBy(on); forgetSprites(); this.cloud = null; this.made = new Map(); this.madeAt = 0; this.reset(); this.proof = 0;
    if (on && !this.sheet) { this.sheet = document.createElement('canvas'); this.sheet.id = 'sheet'; this.page.before(this.sheet); this.pen = this.sheet.getContext('2d', { willReadFrequently: true, alpha: false }); }
    if (this.sheet) this.sheet.hidden = !on; this.canvas = on ? this.sheet : this.page; this.ctx = on ? this.pen : this.page.getContext('2d'); if (on) this.page.width = this.page.height = 1;
    this.light = makeCanvas(4, 4); this.lctx = this.light.getContext('2d'); this.half = makeCanvas(4, 4); this.hctx = this.half.getContext('2d'); this.paints = on; this.size();
  }
  /** Another renderer takes the page, or this one gets it back. */
  leave() { if (this.sheet) this.sheet.hidden = true; paintBy(false); forgetSprites(); }
  back() { this.sized = ''; }
  size() { this.share = this.pace.size[0]; super.resize(); if (this.byHand) { this.half.width = Math.ceil(this.canvas.width / 2); this.half.height = Math.ceil(this.canvas.height / 2); } }
  resize() { super.resize(); if (!this.pace) return; if (this.fixed || this.sized === this.key) this.size(); else this.begin(); }

  draw(G, dt, ui) { this.balance(); super.draw(G, dt, ui); }
  /** One frame later: is this painter keeping up, and with this many pixels? */
  balance() {
    const now = this.at || performance.now(), ms = now - (this.lastAt || now), was = this.lastMs || 0; this.lastAt = now; this.lastMs = ms; if (this.fixed || !ms) return;
    if (ms > SWITCH.away) { this.reset(); this.pace.clear(260); return; } if (this.quiet > 0) { this.quiet -= ms; return; } this.sum += ms; this.n++; this.worst = Math.max(this.worst, ms);
    if (!this.byHand && !this.gaveUp) { // the card is painting, and nothing has been wrong with that so far
      if (this.sum < SWITCH.wait) return; const avg = this.usual; this.reset(); this.strikes = avg > SWITCH.slow ? this.strikes + 1 : 0; if (this.strikes < 2) return;
      this.card = avg; this.pace.start(0, 0, 0, this.steps); this.hand(true); return;
    }
    if (this.card && this.sum > SWITCH.prove / 2) { // the processor is on trial, and only its second half counts, once it has found its size
      const avg = this.usual; this.proof += this.sum; this.reset();
      if (this.proof >= SWITCH.prove) { const better = avg < this.card * 0.95; this.card = 0; if (!better) { this.gaveUp = true; this.hand(false); return; } this.settle?.(this.key, this.pace.rung); }
    }
    if (ms > 250 && was <= 200) { this.pace.clear(260); return; } // a hitch, not a slow computer
    const d = this.pace.frame(Math.min(ms, 240)); if (typeof d === 'number' && d) this.size(); else if (this.byHand && !this.card && this.pace.calm > 3000 && this.pace.trial < 1200 && this.known[this.key] !== this.pace.rung) this.settle?.(this.key, this.pace.rung);
  }

  // ---------- what the processor does its own way ----------
  /** Everything is made to size beforehand, so it waits for the wheel to stop instead of making it all again for every size in between. */
  follow(dt) { const n = this.near; if (!n) return; n.step(dt, this.byHand ? 'jump' : 'smooth'); this.zoom = this.wide * n.close; }
  /** Whole pixels only, so that whatever stands still can be copied instead of worked out again. */
  snap(S) { if (!this.byHand) return; const w = this.canvas.width / 2, h = this.canvas.height / 2; this.cam.x = (w - Math.round(w - this.cam.x * S)) / S; this.cam.y = (h - Math.round(h - this.cam.y * S)) / S; this.tx = Math.round(w - this.cam.x * S); this.ty = Math.round(h - this.cam.y * S); if (this.madeAt !== S) { this.made.clear(); this.madeAt = S; } }
  /** Floors, walls and props: made to size once, and copied from then on. */
  piece(s, x, y) {
    if (!this.byHand) { super.piece(s, x, y); return; } const { ctx, madeAt: S, tx, ty } = this; let m = this.made.get(s);
    if (!m) { m = makeCanvas(s.w * S, s.h * S); const g = m.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(s.c, 0, 0, s.w * S, s.h * S); this.made.set(s, m); }
    if (!this.many) ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(m, Math.round((x - s.ox) * S) + tx, Math.round((y - s.oy) * S) + ty); if (!this.many) ctx.setTransform(S, 0, 0, S, tx, ty);
  }
  /** Nothing but pieces from here on, or no longer. */
  pieces(on) { if (!this.byHand) return; this.many = on; if (on) this.ctx.setTransform(1, 0, 0, 1, 0, 0); else this.ctx.setTransform(this.madeAt, 0, 0, this.madeAt, this.tx, this.ty); }
  /** The colour of the lamps goes into the small picture of the darkness, so both are laid over the screen in one go. Smoothing that is slow too, so it is smoothed at half size and then doubled. */
  darken(c, glows) {
    if (!this.byHand) { super.darken(c, glows); return; } const { lctx: l, hctx: g, half: H, ctx, tx, ty, madeAt: S, canvas: { width, height } } = this, z = this.zoom / this.coarse, X = c.width / 2, Y = c.height / 2;
    l.setTransform(1, 0, 0, 1, 0, 0); for (const [x, y, r, z0, color] of glows) { const q = r * 34 * z, s = glowSprite(color), u = (isoX(x, y) - this.cam.x) * z + X - q, v = (isoY(x, y) - z0 - this.cam.y) * z + Y - q * 0.62; for (const [how, a] of COLOUR) { l.globalCompositeOperation = how; l.globalAlpha = a; l.drawImage(s, u, v, q * 2, q * 1.24); } } l.globalAlpha = 1;
    g.globalCompositeOperation = 'copy'; g.drawImage(c, 0, 0, width / 2, height / 2);
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.imageSmoothingEnabled = false; ctx.drawImage(H, 0, 0, H.width * 2, H.height * 2); ctx.imageSmoothingEnabled = true; ctx.setTransform(S, 0, 0, S, tx, ty);
  }
}
