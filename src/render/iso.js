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

export function makeCanvas(w, h) { const c = document.createElement('canvas'); c.width = Math.ceil(w); c.height = Math.ceil(h); return c; }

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
