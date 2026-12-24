// Floors, walls and props, drawn once at double size and reused.
import { RNG } from '../core/util.js';
import { makeCanvas, shade, rgba } from './iso.js';

const S = 2; // sprites are stored at 2x for sharp screens
export const WALL_H = 50, LOW_H = 11;
const cache = new Map();
const memo = (key, make) => { let v = cache.get(key); if (!v) cache.set(key, v = make()); return v; };
const sprite = (w, h, ox, oy, paint) => { const c = makeCanvas(w * S, h * S), g = c.getContext('2d'); g.scale(S, S); g.translate(ox, oy); paint(g); return { c, w, h, ox, oy }; };
export const drawSprite = (ctx, s, x, y) => ctx.drawImage(s.c, x - s.ox, y - s.oy, s.w, s.h);

const diamond = (g, y = 0, k = 1) => { g.beginPath(); g.moveTo(0, y - 16 * k); g.lineTo(32 * k, y); g.lineTo(0, y + 16 * k); g.lineTo(-32 * k, y); g.closePath(); };
// Point on a tile from tile coordinates (0..1, 0..1)
const pt = (u, v) => [(u - v) * 32, (u + v) * 16 - 16];
const line = (g, u0, v0, u1, v1) => { g.beginPath(); g.moveTo(...pt(u0, v0)); g.lineTo(...pt(u1, v1)); g.stroke(); };
const quad = (g, u0, v0, u1, v1) => { g.beginPath(); g.moveTo(...pt(u0, v0)); g.lineTo(...pt(u1, v0)); g.lineTo(...pt(u1, v1)); g.lineTo(...pt(u0, v1)); g.closePath(); };

// 0 rock, 1 metal, 2 rails, 3 hive, 4 dirt, 5 hazard stripes, and in the waterworks 6 tile, 7 grating, 8 wet brick, 9 weed
const BASE = ['#4a4037', '#3d464f', '#4a4037', '#4b2f3e', '#5d4a39', '#3d464f', '#6f8078', '#38474a', '#4d413a', '#33523d'];

export const floorSprite = (kind, variant, dir = 0) => memo(`f${kind}.${variant}.${dir}`, () => sprite(66, 34, 33, 17, (g) => {
  const r = new RNG(kind * 1000 + variant * 77 + 5);
  const base = shade(BASE[kind], r.range(-0.1, 0.04));
  diamond(g, 0, 1.015); g.fillStyle = base; g.fill(); g.save(); g.clip();
  const speck = (n, light, dark, size) => { for (let i = 0; i < n; i++) { const [x, y] = pt(r.next(), r.next()); g.fillStyle = r.chance(0.5) ? rgba(shade(base, light), 0.5) : rgba(shade(base, -dark), 0.5); g.beginPath(); g.ellipse(x, y, r.range(0.6, size), r.range(0.4, size * 0.5), 0, 0, 7); g.fill(); } };
  if (kind === 1 || kind === 5) {
    g.strokeStyle = shade(base, -0.45); g.lineWidth = 1.4; line(g, 0, 0, 1, 0); line(g, 0, 0, 0, 1);
    g.strokeStyle = rgba(shade(base, 0.35), 0.35); g.lineWidth = 0.8; line(g, 0, 0.03, 1, 0.03); line(g, 0.03, 0, 0.03, 1);
    if (variant % 4 === 0) { g.strokeStyle = shade(base, -0.3); line(g, 0.5, 0, 0.5, 1); }
    if (variant % 4 === 1) for (let i = 0.2; i < 0.9; i += 0.14) { g.strokeStyle = shade(base, -0.35); g.lineWidth = 1.6; line(g, 0.2, i, 0.8, i); }
    for (const [u, v] of [[0.09, 0.09], [0.91, 0.09], [0.09, 0.91], [0.91, 0.91]]) { const [x, y] = pt(u, v); g.fillStyle = shade(base, 0.22); g.fillRect(x - 0.8, y - 0.5, 1.6, 1); }
    speck(12, 0.2, 0.4, 2);
    if (kind === 5) for (let i = -1; i < 2; i += 0.34) { g.beginPath(); g.moveTo(...pt(i, 0)); g.lineTo(...pt(i + 0.17, 0)); g.lineTo(...pt(i + 1.17, 1)); g.lineTo(...pt(i + 1, 1)); g.closePath(); g.fillStyle = 'rgba(214,160,40,.34)'; g.fill(); }
  } else if (kind === 6) {
    for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) { quad(g, a / 2, b / 2, a / 2 + 0.5, b / 2 + 0.5); g.fillStyle = r.chance(0.07) ? '#26302d' : (a + b) % 2 ? shade('#33605a', r.range(-0.18, 0.06)) : shade(base, r.range(-0.12, 0.08)); g.fill(); g.strokeStyle = 'rgba(12,20,18,.6)'; g.lineWidth = 1; g.stroke(); }
    speck(9, 0.12, 0.45, 2.6);
    if (variant % 4 === 0) { g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = 0.8; line(g, r.next(), 0.05, r.next(), 0.95); }
  } else if (kind === 7) {
    g.fillStyle = '#10181a'; quad(g, 0.05, 0.05, 0.95, 0.95); g.fill(); g.strokeStyle = shade(base, 0.12); g.lineWidth = 1.5;
    for (let i = 0.05; i < 1; i += 0.128) line(g, 0.05, i, 0.95, i);
    g.lineWidth = 2; for (const i of [0.05, 0.5, 0.95]) line(g, i, 0.05, i, 0.95);
    speck(5, 0.1, 0.4, 2);
  } else if (kind === 8) {
    for (let v = 0; v < 4; v++) for (let u = -1; u < 2; u++) { const u0 = u * 0.5 + (v % 2) * 0.25; quad(g, u0, v / 4, u0 + 0.5, v / 4 + 0.25); g.fillStyle = shade(base, r.range(-0.2, 0.1)); g.fill(); g.strokeStyle = 'rgba(8,10,10,.6)'; g.lineWidth = 1; g.stroke(); }
    speck(8, 0.18, 0.4, 2.4);
  } else if (kind === 9) {
    speck(26, 0.18, 0.45, 5); g.lineCap = 'round';
    for (let i = 0; i < 4; i++) { g.strokeStyle = rgba(i % 2 ? '#5fa873' : '#1c3527', 0.5); g.lineWidth = r.range(1, 2.4); g.beginPath(); g.moveTo(...pt(r.next(), 0)); g.quadraticCurveTo(...pt(r.next(), r.next()), ...pt(r.next(), 1)); g.stroke(); }
  } else if (kind === 3) {
    speck(18, 0.16, 0.45, 5);
    g.lineCap = 'round';
    for (let i = 0; i < 3; i++) { g.strokeStyle = rgba('#b0506a', 0.4); g.lineWidth = r.range(1, 2.6); g.beginPath(); const [x0, y0] = pt(r.next(), 0), [x1, y1] = pt(r.next(), 1), [cx, cy] = pt(r.next(), r.next()); g.moveTo(x0, y0); g.quadraticCurveTo(cx, cy, x1, y1); g.stroke(); }
  } else {
    speck(26, 0.2, 0.4, 3.4);
    if (variant % 5 === 0) { g.strokeStyle = rgba('#000000', 0.35); g.lineWidth = 1; g.beginPath(); g.moveTo(...pt(r.next(), 0.1)); g.lineTo(...pt(r.next(), 0.5)); g.lineTo(...pt(r.next(), 0.9)); g.stroke(); }
    if (kind === 2) for (const d of dir === 3 ? [1, 2] : [dir || 1]) {
      const L = (a, b, c, e) => (d === 1 ? line(g, a, b, c, e) : line(g, b, a, e, c));
      g.strokeStyle = '#33261b'; g.lineWidth = 4; for (let i = 0.12; i < 1; i += 0.25) L(i, 0.16, i, 0.84);
      for (const v of [0.3, 0.7]) { g.strokeStyle = '#1b1c1f'; g.lineWidth = 3; L(0, v, 1, v); g.strokeStyle = '#8d9298'; g.lineWidth = 1.3; L(0, v - 0.015, 1, v - 0.015); }
    }
  }
  g.restore();
}));

/** Wall looks: 0 rock, 1 metal panels, 2 hive, 3 glazed tile, 4 brick, 10-12 town buildings. */
export const wallSprite = (style, low, variant) => memo(`w${style}.${low}.${variant}`, () => {
  const H = style >= 10 ? 58 : low ? LOW_H : WALL_H;
  return sprite(66, H + 34, 33, H + 17, (g) => {
    const r = new RNG(style * 991 + variant * 131 + 3);
    const base = { 0: '#57493e', 1: '#4b5763', 2: '#5a3345', 3: '#8a9c92', 4: '#69483b', 10: '#6b5a44', 11: '#4c5d68', 12: '#74503c' }[style];
    const face = (left) => { g.beginPath(); const s = left ? -1 : 1; g.moveTo(s * 32.4, -H); g.lineTo(0, 16.4 - H); g.lineTo(0, 16.4); g.lineTo(s * 32.4, 0); g.closePath(); };
    for (const left of [true, false]) {
      const s = left ? -1 : 1, tone = left ? -0.12 : -0.42;
      face(left); const gr = g.createLinearGradient(0, -H, 0, 16); gr.addColorStop(0, shade(base, tone + 0.06)); gr.addColorStop(1, shade(base, tone - 0.3)); g.fillStyle = gr; g.fill();
      g.save(); g.clip();
      // Points on the face: a runs 0..1 along it, z is height
      const P = (a, z) => [s * 32 * (1 - a), 16 * a - z];
      if (style === 0 || style === 2) {
        for (let i = 0; i < 9; i++) { const a = r.next(), z = r.range(0, H), w = r.range(0.1, 0.3), h = r.range(5, 14); g.beginPath(); g.moveTo(...P(a, z)); g.lineTo(...P(a + w, z + r.range(-3, 3))); g.lineTo(...P(a + w * 0.8, z - h)); g.lineTo(...P(a - w * 0.2, z - h * 0.8)); g.closePath(); g.fillStyle = r.chance(0.5) ? rgba(shade(base, tone + 0.2), 0.45) : 'rgba(0,0,0,.22)'; g.fill(); }
        if (style === 2) for (let i = 0; i < 3; i++) { g.strokeStyle = rgba('#c25a78', 0.35); g.lineWidth = r.range(1.5, 3.5); g.lineCap = 'round'; const a = r.next(); g.beginPath(); g.moveTo(...P(a, 0)); g.quadraticCurveTo(...P(a + r.range(-0.4, 0.4), H / 2), ...P(a + r.range(-0.2, 0.2), H)); g.stroke(); }
        if (style === 0 && !low && variant === 2) { g.fillStyle = 'rgba(120,220,255,.75)'; for (let i = 0; i < 4; i++) { const [x, y] = P(r.range(0.2, 0.8), r.range(8, 36)); g.beginPath(); g.moveTo(x, y - 4); g.lineTo(x + 2, y); g.lineTo(x, y + 3); g.lineTo(x - 2, y); g.fill(); } }
      } else if (style === 3 || style === 4) {
        const rows = style === 3 ? 6.2 : 5, n = style === 3 ? 4 : 3, face2 = (a0, z0, a1, z1) => { g.beginPath(); g.moveTo(...P(a0, z0)); g.lineTo(...P(a1, z0)); g.lineTo(...P(a1, z1)); g.lineTo(...P(a0, z1)); g.closePath(); };
        for (let j = 0; j * rows < H; j++) for (let i = -1; i < n; i++) {
          const a0 = (i + (j % 2) * 0.5) / n, band = style === 3 && !low ? (j < 2 ? '#2d4f4a' : j === 3 ? '#a8742c' : null) : null;
          face2(a0, j * rows, a0 + 1 / n, (j + 1) * rows); g.fillStyle = shade(band || base, tone + r.range(-0.12, 0.08) - (1 - j * rows / H) * 0.12); g.fill(); g.strokeStyle = 'rgba(8,12,12,.45)'; g.lineWidth = 0.8; g.stroke();
        }
        if (!low) {
          if (variant < 2) for (const [z, c] of [[H * 0.8, variant ? '#4f7f6a' : '#b98a3c']]) { g.lineCap = 'butt'; g.strokeStyle = shade(c, tone - 0.25); g.lineWidth = 5; g.beginPath(); g.moveTo(...P(0, z)); g.lineTo(...P(1, z)); g.stroke(); g.strokeStyle = shade(c, tone + 0.3); g.lineWidth = 1.4; g.beginPath(); g.moveTo(...P(0, z + 1.2)); g.lineTo(...P(1, z + 1.2)); g.stroke(); }
          if (variant === 2 && style === 3) { const [x, y] = P(0.5, H * 0.56); g.fillStyle = '#2f3a3a'; g.beginPath(); g.ellipse(x, y, 7, 8.4, s * 0.2, 0, 7); g.fill(); g.fillStyle = '#6fe8d4'; g.beginPath(); g.ellipse(x, y, 4.6, 6, s * 0.2, 0, 7); g.fill(); }
          for (let i = 0; i < 3; i++) { const [x, y] = P(r.next(), r.range(6, H)); g.fillStyle = 'rgba(40,90,62,.3)'; g.fillRect(x, y, r.range(1.5, 4), r.range(6, 18)); }
        }
      } else {
        g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 1.2;
        for (const a of [0, 0.5]) { g.beginPath(); g.moveTo(...P(a, 0)); g.lineTo(...P(a, H)); g.stroke(); }
        if (!low) {
          g.beginPath(); g.moveTo(...P(0, H * 0.62)); g.lineTo(...P(1, H * 0.62)); g.stroke();
          const strip = style === 1 ? (variant === 1 ? 'rgba(110,220,255,.8)' : null) : null;
          if (strip) { g.strokeStyle = strip; g.lineWidth = 2; g.beginPath(); g.moveTo(...P(0.1, H * 0.74)); g.lineTo(...P(0.9, H * 0.74)); g.stroke(); }
          if (style >= 10 && variant < 2) { g.fillStyle = variant ? '#ffcf7a' : '#ffe2a8'; g.beginPath(); g.moveTo(...P(0.25, 36)); g.lineTo(...P(0.72, 36)); g.lineTo(...P(0.72, 22)); g.lineTo(...P(0.25, 22)); g.closePath(); g.fill(); g.strokeStyle = '#201a14'; g.lineWidth = 1.5; g.stroke(); }
          for (let i = 0; i < 4; i++) { const [x, y] = P(r.next(), r.range(0, H * 0.6)); g.fillStyle = 'rgba(150,90,40,.25)'; g.fillRect(x, y, r.range(1, 3), r.range(3, 12)); }
        }
      }
      g.restore();
    }
    diamond(g, -H, 1.015); g.fillStyle = shade(base, low ? 0.02 : style >= 10 ? 0.12 : -0.05); g.fill();
    g.save(); g.clip();
    for (let i = 0; i < 10; i++) { const [x, y] = pt(r.next(), r.next()); g.fillStyle = r.chance(0.5) ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.16)'; g.beginPath(); g.ellipse(x, y - H, r.range(2, 8), r.range(1, 4), 0, 0, 7); g.fill(); }
    if (style >= 10 && variant === 3) { g.fillStyle = shade(base, -0.4); g.beginPath(); g.ellipse(0, -H, 10, 5, 0, 0, 7); g.fill(); }
    g.restore();
    g.strokeStyle = rgba(shade(base, 0.4), 0.3); g.lineWidth = 1; g.beginPath(); g.moveTo(-32, -H); g.lineTo(0, 16 - H); g.lineTo(32, -H); g.stroke();
  });
});

// ---------- props ----------

const box = (g, w, h, c, y = 0, d = w) => { // iso box centred on the tile, half-width w and half-depth d in pixels
  const hx = w, hy = d / 2;
  g.beginPath(); g.moveTo(-hx, y); g.lineTo(0, y + hy); g.lineTo(0, y + hy - h); g.lineTo(-hx, y - h); g.closePath(); g.fillStyle = shade(c, -0.18); g.fill();
  g.beginPath(); g.moveTo(hx, y); g.lineTo(0, y + hy); g.lineTo(0, y + hy - h); g.lineTo(hx, y - h); g.closePath(); g.fillStyle = shade(c, -0.45); g.fill();
  g.beginPath(); g.moveTo(-hx, y - h); g.lineTo(0, y + hy - h); g.lineTo(hx, y - h); g.lineTo(0, y - hy - h); g.closePath(); g.fillStyle = shade(c, 0.14); g.fill();
  g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = 1; g.beginPath(); g.moveTo(-hx, y); g.lineTo(-hx, y - h); g.lineTo(0, y - hy - h); g.lineTo(hx, y - h); g.lineTo(hx, y); g.lineTo(0, y + hy); g.closePath(); g.moveTo(0, y + hy); g.lineTo(0, y + hy - h); g.lineTo(-hx, y - h); g.moveTo(0, y + hy - h); g.lineTo(hx, y - h); g.stroke();
};
const cyl = (g, r, h, c, y = 0) => {
  const gr = g.createLinearGradient(-r, 0, r, 0); gr.addColorStop(0, shade(c, -0.1)); gr.addColorStop(0.35, shade(c, 0.22)); gr.addColorStop(1, shade(c, -0.55));
  g.fillStyle = gr; g.beginPath(); g.ellipse(0, y, r, r / 2, 0, 0, Math.PI); g.lineTo(-r, y - h); g.ellipse(0, y - h, r, r / 2, 0, Math.PI, 0, true); g.closePath(); g.fill(); g.strokeStyle = 'rgba(0,0,0,.5)'; g.lineWidth = 1; g.stroke();
  g.beginPath(); g.ellipse(0, y - h, r, r / 2, 0, 0, 7); g.fillStyle = shade(c, 0.1); g.fill(); g.stroke();
};
const poly = (g, pts, c, st) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fillStyle = c; g.fill(); if (st) { g.strokeStyle = st; g.lineWidth = 1; g.stroke(); } };
const DARK = 'rgba(0,0,0,.55)';

const PROPS = {
  crate(g, r) { const c = r.pick(['#8c6f45', '#6d7a52', '#5b6b78']); box(g, 17, 22, c); g.strokeStyle = 'rgba(0,0,0,.3)'; g.lineWidth = 2; g.beginPath(); g.moveTo(-17, -11); g.lineTo(0, -2.5); g.lineTo(17, -11); g.stroke(); g.fillStyle = '#d6a028'; g.beginPath(); g.moveTo(-13, -15); g.lineTo(-6, -11.5); g.lineTo(-6, -7.5); g.lineTo(-13, -11); g.fill(); },
  barrel(g) { cyl(g, 11, 25, '#a63d2a'); g.strokeStyle = '#e8b23a'; g.lineWidth = 3; g.beginPath(); g.ellipse(0, -11, 11, 5.5, 0, 0, Math.PI); g.stroke(); g.fillStyle = '#1c1512'; g.beginPath(); g.arc(3, -26, 2, 0, 7); g.fill(); },
  rock(g, r) { const n = r.int(2, 3); for (let i = 0; i < n; i++) { const x = r.range(-9, 9), y = r.range(-3, 6), s = r.range(8, 14), c = shade('#5f5246', r.range(-0.15, 0.08)); poly(g, [[x - s, y], [x - s * 0.7, y - s * 0.8], [x, y - s * 1.25], [x + s * 0.8, y - s * 0.7], [x + s, y], [x + s * 0.3, y + s * 0.4], [x - s * 0.5, y + s * 0.35]], shade(c, -0.3), DARK); poly(g, [[x - s * 0.7, y - s * 0.8], [x, y - s * 1.25], [x + s * 0.8, y - s * 0.7], [x + s * 0.1, y - s * 0.4]], shade(c, 0.12)); poly(g, [[x - s, y], [x - s * 0.7, y - s * 0.8], [x + s * 0.1, y - s * 0.4], [x - s * 0.1, y + s * 0.36], [x - s * 0.5, y + s * 0.35]], shade(c, -0.08)); } },
  lamp(g) { cyl(g, 6, 4, '#3d4247'); g.fillStyle = '#2b2f33'; g.fillRect(-1.8, -40, 3.6, 38); g.fillStyle = '#4b5157'; g.fillRect(-1.8, -40, 1.4, 38); poly(g, [[-7, -40], [7, -40], [4, -47], [-4, -47]], '#4b5157', DARK); g.fillStyle = '#fff0c4'; g.fillRect(-5.5, -40, 11, 4); },
  crystal(g, r, o) { const c = o.hue; for (const [x, h, w, l] of [[-9, 20, 5, -4], [8, 24, 5, 4], [0, 36, 7, 0]]) { poly(g, [[x - w, 2], [x - w + l, -h * 0.7], [x + l * 1.4, -h], [x + w + l, -h * 0.7], [x + w, 2], [x, 6]], shade(c, -0.35), rgba('#000000', 0.4)); poly(g, [[x - w, 2], [x - w + l, -h * 0.7], [x + l * 1.4, -h], [x + l * 0.5, -h * 0.55], [x, 6]], shade(c, 0.2)); } },
  glowsac(g) { for (const [x, y, s] of [[-8, 0, 8], [8, -1, 7], [0, 3, 11]]) { const gr = g.createRadialGradient(x - 2, y - s, 1, x, y - s * 0.7, s * 1.2); gr.addColorStop(0, '#ffd9a0'); gr.addColorStop(0.5, '#d86a4a'); gr.addColorStop(1, '#4a1e2a'); g.fillStyle = gr; g.beginPath(); g.ellipse(x, y - s * 0.7, s, s * 1.15, 0, 0, 7); g.fill(); g.strokeStyle = DARK; g.stroke(); } },
  spine(g, r) { for (let i = 0; i < 4; i++) { const x = r.range(-12, 12), l = r.range(-10, 10), h = r.range(18, 38), y = r.range(-2, 5); poly(g, [[x - 4, y], [x + l, y - h], [x + 4, y + 1]], shade('#7a4658', r.range(-0.3, 0.05)), DARK); } },
  cart(g) { box(g, 20, 5, '#33363a', 3, 15); box(g, 19, 17, '#6a5138', -3, 15); g.fillStyle = '#1d1712'; g.beginPath(); g.ellipse(0, -20, 14, 6, 0, 0, 7); g.fill(); for (const [x, y, c] of [[-6, -21, '#5e6a72'], [3, -23, '#6fd8ff'], [7, -19, '#58504a'], [-1, -19, '#4a5560']]) { g.fillStyle = c; g.beginPath(); g.arc(x, y, 3.6, 0, 7); g.fill(); } },
  console(g) { box(g, 15, 21, '#46525e', 0, 13); poly(g, [[-13, -20], [-2, -14.5], [-2, -26], [-13, -31]], '#0d1f28', DARK); poly(g, [[-11.5, -20.5], [-3.5, -16.5], [-3.5, -24.5], [-11.5, -28.5]], '#3fd0ff'); g.fillStyle = '#ff5c4a'; g.fillRect(6, -14, 2.5, 2); g.fillStyle = '#7dffb0'; g.fillRect(10, -16, 2.5, 2); },
  chest(g, r, o) { box(g, 18, 14, '#5b6470', 2, 13); if (o.open) { g.fillStyle = '#0a0b0d'; g.beginPath(); g.ellipse(0, -12, 13, 5, 0, 0, 7); g.fill(); poly(g, [[-18, -12], [0, -19], [0, -31], [-18, -25]], '#4a525d', DARK); poly(g, [[0, -19], [18, -12], [18, -25], [0, -31]], '#363c45', DARK); } else { box(g, 18, 6, '#77828f', -12, 13); g.fillStyle = '#ffcf5a'; g.fillRect(-3, -9, 6, 6); g.fillStyle = '#5a3d10'; g.fillRect(-1, -7.5, 2, 3); } },
  pump(g) { box(g, 25, 5, '#33383d', 6, 25); cyl(g, 13, 34, '#3f7f8c', -6); box(g, 13, 17, '#6a7078', 6, 13); g.fillStyle = '#0c1216'; g.beginPath(); g.arc(9, -3, 7, 0, 7); g.fill(); g.strokeStyle = '#a2a7ac'; g.lineWidth = 2; g.stroke(); g.fillStyle = '#ffb347'; g.beginPath(); g.arc(-3, -20, 4, 0, 7); g.fill(); },
  haul(g, r, o) { PROPS.cart(g, r, o); g.fillStyle = '#2b2f33'; g.fillRect(-1, -37, 2, 12); g.fillStyle = '#ffb347'; g.fillRect(-3, -42, 6, 6); },
  box(g) { box(g, 13, 5, '#33383d', 2, 12); box(g, 10, 11, '#f2641c', -2, 9); g.fillStyle = '#f3efe4'; g.fillRect(-7, -8, 2, 7); g.fillRect(5, -8, 2, 7); g.strokeStyle = '#16181a'; g.lineWidth = 2; g.beginPath(); g.moveTo(-4, -17); g.lineTo(-4, -20); g.lineTo(4, -20); g.lineTo(4, -17); g.stroke(); },
  stash(g) { box(g, 21, 40, '#4b6472', 2, 15); g.strokeStyle = 'rgba(0,0,0,.5)'; g.beginPath(); g.moveTo(-10.5, 5.6); g.lineTo(-10.5, -33); g.stroke(); g.fillStyle = '#7de0ff'; g.fillRect(-8, -17, 2, 7); g.fillRect(-14.5, -20, 2, 7); poly(g, [[-18, -29], [-3, -22], [-3, -26], [-18, -33]], '#d6a028'); },
  board(g) { for (const x of [-19, 19]) { g.fillStyle = '#4a321d'; g.fillRect(x - 2, -44, 4, 46); } g.fillStyle = '#6b4a2c'; g.fillRect(-22, -46, 44, 31); g.fillStyle = '#a5774a'; g.fillRect(-19, -43, 38, 25); g.fillStyle = '#c9972e'; g.fillRect(-7, -42, 17, 23); g.fillStyle = '#1a1d20'; g.fillRect(-4.5, -39.5, 12, 18); g.fillStyle = '#e9e2cf'; for (const [x, y, w, h] of [[-17, -41, 8, 8], [-17, -30, 7, 9], [12, -40, 6, 8], [12, -29, 6, 7]]) g.fillRect(x, y, w, h); poly(g, [[-25, -46], [25, -46], [20, -51], [-20, -51]], '#5b646d', DARK); },
  maptable(g) { box(g, 20, 15, '#6b4a2c', 2, 17); poly(g, [[-15, -15], [0, -8], [15, -15], [0, -22]], '#123242', DARK); g.strokeStyle = '#6fe0ff'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(-9, -15); g.lineTo(-2, -12); g.lineTo(2, -16); g.lineTo(9, -14); g.stroke(); for (const [x, c] of [[-16, '#e6dcc0'], [-12, '#d8c9a0']]) { g.fillStyle = c; g.fillRect(x, -30, 3.5, 20); } g.fillStyle = '#ff5c4a'; g.fillRect(1, -18, 2.5, 2.5); },
  clockdesk(g) { box(g, 21, 16, '#5f4630', 2, 15); g.fillStyle = '#2c4438'; g.fillRect(-13, -44, 17, 27); g.fillStyle = '#f2e6c4'; g.beginPath(); g.arc(-4.5, -35, 6, 0, 7); g.fill(); g.strokeStyle = '#1a1d20'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(-4.5, -39.5); g.lineTo(-4.5, -35); g.lineTo(-1.5, -33.5); g.stroke(); g.fillStyle = '#16181a'; g.fillRect(-9, -26, 9, 2); g.fillStyle = '#4a321d'; g.fillRect(8, -32, 12, 18); g.fillStyle = '#e6dcc0'; for (const [x, y] of [[9.5, -30], [14, -31], [9.5, -23], [14, -24]]) g.fillRect(x, y, 3.6, 5); },
  drillrig(g) { box(g, 19, 16, '#d6a028', 4, 14); g.fillStyle = '#16181a'; for (let i = 0; i < 4; i++) g.fillRect(-16 + i * 5, -1 + i * 2, 2.5, 6); g.fillStyle = '#3f464d'; g.fillRect(-9, -62, 4, 52); g.fillRect(7, -62, 4, 52); g.fillRect(-11, -65, 24, 5); poly(g, [[-3.5, -56], [5.5, -56], [3.5, -22], [1, -14], [-1.5, -22]], '#9aa0a8', DARK); g.strokeStyle = '#5b636b'; g.lineWidth = 1.5; for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(-3, -50 + i * 7); g.lineTo(5, -53 + i * 7); g.stroke(); } g.fillStyle = '#ff5c4a'; g.beginPath(); g.arc(1, -69, 3, 0, 7); g.fill(); },
  stove(g) { cyl(g, 14, 22, '#3a3d42', 0); g.fillStyle = '#ff8a3c'; g.fillRect(-7, -13, 11, 7); g.fillStyle = '#2b2f33'; for (let i = 0; i < 3; i++) g.fillRect(-4 + i * 3.4, -13, 1.2, 7); g.fillStyle = '#2b2f33'; g.fillRect(9, -58, 5, 36); cyl(g, 9, 9, '#7d5a3a', -22); g.fillStyle = '#c98b4a'; g.beginPath(); g.ellipse(0, -31, 7.5, 3.4, 0, 0, 7); g.fill(); g.strokeStyle = '#b9bfc4'; g.lineWidth = 2; g.beginPath(); g.moveTo(2, -31); g.lineTo(8, -43); g.stroke(); },
  bench(g) { box(g, 21, 16, '#5a4a38', 2, 15); for (const [x, y, s] of [[-9, -20, 5], [-1, -17, 5], [7, -20, 5]]) { g.fillStyle = '#d9d3c4'; g.fillRect(x - s, y - 6, s * 1.8, 11); g.fillStyle = ['#7dffb0', '#ffd76a', '#c98bff'][(x + 9) % 3]; g.fillRect(x - 2.5, y - 3, 4, 4); } g.strokeStyle = '#8a9198'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(15, -14); g.lineTo(17, -36); g.lineTo(8, -42); g.stroke(); g.fillStyle = '#9dffc8'; g.beginPath(); g.arc(6, -42, 4, 0, 7); g.fill(); },
  fabricator(g) { box(g, 23, 20, '#5d5648', 2, 17); box(g, 13, 13, '#403c35', -18, 10); g.fillStyle = '#ff9d5c'; g.beginPath(); g.ellipse(0, -31, 8, 4, 0, 0, 7); g.fill(); g.fillStyle = '#26282b'; g.fillRect(9, -50, 4, 30); poly(g, [[-4, -47], [13, -52], [13, -47], [-3, -42]], '#6d747c', DARK); poly(g, [[-4, -45], [-1, -44], [-3, -36]], '#c8d2da'); },
  valve(g) { box(g, 15, 4, '#2c3436', 4, 15); cyl(g, 7, 27, '#b08a3e', 1); cyl(g, 9, 4, '#8a6a30', -23); g.strokeStyle = '#3a1512'; g.lineWidth = 5; g.beginPath(); g.ellipse(0, -36, 11, 6, 0, 0, 7); g.stroke(); g.strokeStyle = '#c0392b'; g.lineWidth = 3; g.stroke(); g.lineWidth = 2; g.beginPath(); g.moveTo(-10, -36); g.lineTo(10, -36); g.moveTo(0, -41); g.lineTo(0, -28); g.stroke(); },
  pipe(g) { box(g, 14, 4, '#2c3436', 4, 14); cyl(g, 9, 32, '#a06a3a', 1); cyl(g, 11.5, 5, '#4f7f6a', -29); g.fillStyle = '#0a0f10'; g.beginPath(); g.ellipse(0, -34, 7.5, 3.8, 0, 0, 7); g.fill(); g.fillStyle = '#d6a848'; g.beginPath(); g.arc(-3, -14, 3.6, 0, 7); g.fill(); g.strokeStyle = DARK; g.lineWidth = 1; g.stroke(); },
  locker(g, r) { const c = shade('#5d8580', r.range(-0.12, 0.06)); box(g, 15, 44, c, 3, 14); g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(-7.5, 6.6); g.lineTo(-7.5, -37); g.stroke(); g.strokeStyle = 'rgba(0,0,0,.5)'; for (const x of [-13, -6]) for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(x, -31 + i * 3 + (x + 13) * 0.45); g.lineTo(x + 4, -29.2 + i * 3 + (x + 13) * 0.45); g.stroke(); } g.fillStyle = 'rgba(150,84,38,.45)'; g.fillRect(-12, -6, 4, 9); g.fillRect(5, -12, 3, 11); },
  coral(g, r) { g.lineCap = 'round'; for (let i = 0; i < 5; i++) { const x = r.range(-9, 9), l = r.range(-9, 9), h = r.range(12, 28), c = shade('#3f9c8e', r.range(-0.25, 0.12)); for (const [w, col] of [[6.6, '#0b1412'], [4.6, c]]) { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(x * 0.5, 3); g.quadraticCurveTo(x, -h * 0.4, x + l, -h); g.stroke(); } g.fillStyle = '#b8fff0'; g.beginPath(); g.arc(x + l, -h - 1, 2.3, 0, 7); g.fill(); } },
  bulb(g) { g.lineCap = 'round'; for (const [x, h, s] of [[-10, 20, 5], [9, 25, 5.4], [0, 37, 7], [2, 12, 3.6]]) { g.strokeStyle = '#234f45'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, 3); g.quadraticCurveTo(x * 0.3, -h * 0.5, x, -h); g.stroke(); const gr = g.createRadialGradient(x - 1.5, -h - 2, 0.5, x, -h, s * 1.1); gr.addColorStop(0, '#f2fffb'); gr.addColorStop(0.5, '#7dffe0'); gr.addColorStop(1, '#1f7a68'); g.fillStyle = gr; g.beginPath(); g.arc(x, -h, s, 0, 7); g.fill(); } },
  lift(g) { box(g, 31, 5, '#59626b', 6, 31); poly(g, [[-22, 1], [0, 12], [22, 1], [0, -10]], '#15181b'); g.strokeStyle = '#d6a028'; g.lineWidth = 2; g.beginPath(); g.moveTo(-26, 1); g.lineTo(0, 14); g.lineTo(26, 1); g.lineTo(0, -12); g.closePath(); g.stroke(); for (const [x, y] of [[-28, 1], [28, 1], [0, -13]]) { g.fillStyle = '#3f464d'; g.fillRect(x - 2.5, y - 62, 5, 62); g.fillStyle = '#6c757d'; g.fillRect(x - 2.5, y - 62, 1.8, 62); } poly(g, [[-30, -61], [0, -75], [30, -61], [0, -47]], '#4c555d', DARK); poly(g, [[-30, -61], [0, -47], [0, -42], [-30, -56]], '#353c42'); poly(g, [[30, -61], [0, -47], [0, -42], [30, -56]], '#262b30'); g.fillStyle = '#7de0ff'; g.fillRect(-3, -47, 6, 3); },
  down(g) { poly(g, [[-30, 0], [0, 15], [30, 0], [0, -15]], '#08090b', '#d6a028'); for (let i = 0; i < 5; i++) { const k = i / 5; poly(g, [[-27 + i * 5, 0 + i * 2.6], [-19 + i * 5, -4 + i * 2.6], [-2 + i * 5, 4.6 + i * 2], [-10 + i * 5, 8.6 + i * 2]], shade('#59626b', -0.15 - k * 0.65)); } },
  up(g) { for (let i = 0; i < 5; i++) { g.save(); g.translate(i * 4 - 8, -i * 2 + 6); box(g, 17 - i, 5 + i * 5.5, shade('#5b646d', i * 0.06), 0, 17 - i); g.restore(); } g.fillStyle = '#7dffb0'; poly(g, [[-20, -8], [-15, -16], [-10, -8]], '#7dffb0'); },
  sealed(g) { box(g, 28, 62, '#4a4239', 0, 12); poly(g, [[-22, 1], [-4, 9], [-4, -40], [-22, -48]], '#2b2f34', DARK); g.strokeStyle = '#d6a028'; g.lineWidth = 3; for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(-21, -6 - i * 15); g.lineTo(-5, -10 - i * 13); g.stroke(); } g.fillStyle = '#ff3b30'; g.beginPath(); g.arc(-13, -52, 3, 0, 7); g.fill(); },
  corpse(g) { g.fillStyle = 'rgba(94,20,20,.7)'; g.beginPath(); g.ellipse(0, 2, 20, 9, 0, 0, 7); g.fill(); g.lineCap = 'round'; for (const [a, b, c, d, w, col] of [[-13, 3, 6, -3, 11, '#566a7a'], [6, -3, 16, 2, 6, '#3f4d59'], [4, 0, 13, 7, 6, '#3f4d59'], [-6, -1, 0, -10, 5, '#3f4d59']]) { g.strokeStyle = '#15181b'; g.lineWidth = w + 2.5; g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke(); g.strokeStyle = col; g.lineWidth = w; g.stroke(); } g.fillStyle = '#7a8a98'; g.beginPath(); g.arc(-17, 4, 6, 0, 7); g.fill(); g.strokeStyle = '#15181b'; g.lineWidth = 1.2; g.stroke(); },
};
export function propSprite(o) {
  const v = Math.floor((o.seed || 0) * 4);
  return memo(`p${o.type}.${v}.${o.hue || ''}.${o.open ? 1 : 0}`, () => sprite(72, 104, 36, 82, (g) => { (PROPS[o.type] || PROPS.crate)(g, new RNG(v * 97 + 11), o); }));
}
export const hasProp = (t) => Boolean(PROPS[t]);
/** Light given off by props: [colour, radius in tiles, height in pixels]. */
export const PROP_LIGHT = { lamp: ['#ffd9a0', 4.2, 38], glowsac: ['#ff8a5c', 3, 8], bulb: ['#5fe8cc', 3.4, 26], coral: ['#5fd0be', 1.7, 12], console: ['#5cc8ff', 2, 22], lift: ['#9fe0ff', 3.6, 40], stash: ['#7de0ff', 1.8, 14], board: ['#ffd98a', 1.8, 40], maptable: ['#6fe0ff', 1.6, 18], clockdesk: ['#ffe2a8', 1.8, 34], drillrig: ['#ffb347', 1.8, 60], stove: ['#ff8a3c', 2.2, 12], bench: ['#9dffc8', 1.6, 38], fabricator: ['#ff9d5c', 2.6, 30], up: ['#7dffb0', 2.2, 14], down: ['#ffcf7a', 2.2, 4], sealed: ['#ff5c4a', 2.4, 50], chest: ['#ffcf5a', 1.6, 6], corpse: ['#9fc4ff', 2.6, 6], portal: ['#7fd8ff', 4, 24] };
