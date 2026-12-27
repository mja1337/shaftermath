// World tiles to screen pixels and back, plus colour helpers.
export const TW = 64, TH = 32;
export const isoX = (x, y) => (x - y) * (TW / 2);
export const isoY = (x, y) => (x + y) * (TH / 2);
export const unIso = (sx, sy) => ({ x: sx / TW + sy / TH, y: sy / TH - sx / TW });

const cache = new Map();
const parse = (c) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
/** k < 0 darkens towards black, k > 0 lightens towards white. */
export function shade(c, k) {
  const key = c + k;
  let v = cache.get(key);
  if (!v) { const to = k < 0 ? 0 : 255, a = Math.abs(k); v = '#' + parse(c).map((n) => Math.round(n + (to - n) * a).toString(16).padStart(2, '0')).join(''); cache.set(key, v); }
  return v;
}
export function rgba(c, a) { const [r, g, b] = parse(c); return `rgba(${r},${g},${b},${a})`; }

/** Who paints: the graphics card, or with true the processor. What one has painted is slow to use for the other, so everything made from here on is for the one in charge (see flat.js). */
let hand = false; export function paintBy(on) { if (hand !== on) { hand = on; glows.clear(); } }
export function makeCanvas(w, h) { const c = document.createElement('canvas'); c.width = Math.ceil(w); c.height = Math.ceil(h); if (hand) c.getContext('2d', { willReadFrequently: true }); return c; }

const glows = new Map();
/** Soft round glow, cached per colour. */
export function glowSprite(color) {
  let c = glows.get(color);
  if (!c) {
    c = makeCanvas(128, 128);
    const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, rgba(color, 0.9)); gr.addColorStop(0.3, rgba(color, 0.4)); gr.addColorStop(1, rgba(color, 0));
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128); glows.set(color, c);
  }
  return c;
}
/** How strongly to draw the line round you that shows how near is too near. It is clear when it appears or changes size, then fades to a hint. */
export function hintOf(p, t) {
  if (!p._ring || Math.abs(p._ring.r - p.shown) > 0.3) p._ring = { r: p.shown, t }; const k = Math.min(1, Math.max(0, (t - p._ring.t - 1.2) / 1.8));
  return 0.34 - 0.24 * k * k * (3 - 2 * k);
}
