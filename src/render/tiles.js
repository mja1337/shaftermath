// Floors, walls and props, drawn once at double size and reused.
import { RNG } from '../core/util.js';
import { makeCanvas, shade, rgba } from './iso.js';
import { shrineOf } from '../data/shrines.js';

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

// 0 rock, 1 metal, 2 rails, 3 hive, 4 dirt, 5 hazard stripes, and in the waterworks 6 tile, 7 grating, 8 wet brick, 9 weed. Head Office has 13 carpet, 14 lino, 15 parquet. Under the Lid, 16 is patched street and 17 is mud
const BASE = ['#4a4037', '#3d464f', '#4a4037', '#4b2f3e', '#5d4a39', '#3d464f', '#6f8078', '#38474a', '#4d413a', '#33523d', '', '', '', '#4a5666', '#8f8b7a', '#6e4a2e', '#3f434b', '#443d35'];
/** What the ground of the slums is drawn as: earth is mud, and the dirt of the town is street. */
export const UNDER = { 0: 17, 4: 16 };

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
  } else if (kind === 13) { // carpet tiles, laid every other way round
    for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) { const odd = (a + b) % 2, c = r.chance(0.12) ? '#5d5a4e' : shade(base, odd ? 0.06 : -0.06); quad(g, a / 2, b / 2, a / 2 + 0.5, b / 2 + 0.5); g.fillStyle = c; g.fill(); g.strokeStyle = rgba(shade(c, 0.22), 0.28); g.lineWidth = 0.8; for (let i = 0.06; i < 0.5; i += 0.09) odd ? line(g, a / 2 + i, b / 2, a / 2 + i, b / 2 + 0.5) : line(g, a / 2, b / 2 + i, a / 2 + 0.5, b / 2 + i); }
    g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 0.8; line(g, 0.5, 0, 0.5, 1); line(g, 0, 0.5, 1, 0.5); if (variant === 3) { const [x, y] = pt(r.range(0.3, 0.7), r.range(0.3, 0.7)); g.strokeStyle = 'rgba(40,26,14,.4)'; g.lineWidth = 1.6; g.beginPath(); g.ellipse(x, y, 6, 3, 0, 0, 7); g.stroke(); }
  } else if (kind === 14) { // lino, with a worn shine
    for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) { quad(g, a / 2, b / 2, a / 2 + 0.5, b / 2 + 0.5); g.fillStyle = shade((a + b) % 2 ? '#6c7a78' : base, r.range(-0.12, 0.04)); g.fill(); g.strokeStyle = 'rgba(20,20,18,.45)'; g.lineWidth = 0.8; g.stroke(); }
    speck(8, 0.12, 0.3, 2); if (variant % 4 === 1) { g.strokeStyle = 'rgba(20,18,14,.35)'; g.lineWidth = 1.4; line(g, r.next(), 0.1, r.next(), 0.8); }
  } else if (kind === 15) { // parquet
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const odd = (i + j) % 2, u = i / 4, v = j / 4; for (let q = 0; q < 2; q++) { odd ? quad(g, u + q / 8, v, u + q / 8 + 0.125, v + 0.25) : quad(g, u, v + q / 8, u + 0.25, v + q / 8 + 0.125); g.fillStyle = shade(base, r.range(-0.16, 0.14)); g.fill(); g.strokeStyle = 'rgba(20,10,4,.45)'; g.lineWidth = 0.7; g.stroke(); } }
  } else if (kind === 16) { // street: worn, tarred over, and never quite dry
    speck(22, 0.16, 0.4, 2.6); if (variant % 3 === 0) { const a = r.range(0.1, 0.4), b = r.range(0.1, 0.4); quad(g, a, b, a + r.range(0.3, 0.5), b + r.range(0.25, 0.5)); g.fillStyle = rgba('#23262c', 0.75); g.fill(); }
    if (variant % 4 === 1) { const [x, y] = pt(r.range(0.3, 0.7), r.range(0.3, 0.7)); g.fillStyle = 'rgba(14,20,30,.7)'; g.beginPath(); g.ellipse(x, y, r.range(8, 14), r.range(3, 6), 0, 0, 7); g.fill(); g.strokeStyle = 'rgba(140,200,220,.22)'; g.lineWidth = 0.9; g.stroke(); }
    if (variant % 4 === 2) { g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = 1; g.beginPath(); g.moveTo(...pt(r.next(), 0)); g.lineTo(...pt(r.next(), 0.5)); g.lineTo(...pt(r.next(), 1)); g.stroke(); }
  } else if (kind === 17) { // mud, with bits trodden into it
    speck(28, 0.16, 0.45, 4); for (let i = 0; i < 5; i++) { const [x, y] = pt(r.next(), r.next()); g.save(); g.translate(x, y); g.rotate(r.range(-0.6, 0.6)); g.fillStyle = rgba(r.pick(['#7d8288', '#8a5636', '#5a6f74', '#2a2826']), 0.6); g.fillRect(-r.range(1, 3), -1, r.range(2, 6), r.range(1, 2)); g.restore(); }
    if (variant % 3 === 0) { g.strokeStyle = 'rgba(16,13,10,.42)'; g.lineWidth = 3; const v = r.range(0.2, 0.5); for (const d of [0, 0.3]) line(g, 0, v + d, 1, v + d + 0.04); }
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

/** Wall looks: 0 rock, 1 metal panels, 2 hive, 3 glazed tile, 4 brick, 5 office plaster, 6 panelling, 7 patched tin, 8 works concrete, 9 heaped junk, 10-12 town buildings. */
export const wallSprite = (style, low, variant) => memo(`w${style}.${low}.${variant}`, () => {
  const H = style >= 10 ? 58 : low ? LOW_H : WALL_H;
  return sprite(66, H + 34, 33, H + 17, (g) => {
    const r = new RNG(style * 991 + variant * 131 + 3);
    const base = { 0: '#57493e', 1: '#4b5763', 2: '#5a3345', 3: '#8a9c92', 4: '#69483b', 5: '#a7a48f', 6: '#6b4229', 7: '#66594a', 8: '#6c6e6a', 9: '#4d463e', 10: '#6b5a44', 11: '#4c5d68', 12: '#74503c' }[style];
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
      } else if (style === 9) { // sheets, bars and boxes, pressed together by their own weight
        for (let i = 0; i < 22; i++) { const [x, y] = P(r.next(), r.range(0, H)), w = r.range(5, 15), h = r.range(2, 8); g.save(); g.translate(x, y); g.rotate(r.range(-0.9, 0.9)); g.fillStyle = shade(r.pick(['#8b8d90', '#7a4d30', '#4f6a70', '#8a6a34', '#5a5148', '#8c8678', '#6e3530']), tone + r.range(-0.25, 0.05)); g.fillRect(-w / 2, -h / 2, w, h); g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = 0.7; g.strokeRect(-w / 2, -h / 2, w, h); g.restore(); }
        if (!low && variant === 1) { const [x, y] = P(0.5, H * 0.55); g.fillStyle = '#1a1d20'; g.fillRect(x - 5, y - 4, 10, 8); g.fillStyle = '#8fe6ff'; g.fillRect(x - 3.6, y - 2.8, 7.2, 5.6); }
      } else if (style === 7 || style === 8) {
        const part = (a0, z0, a1, z1, c) => { g.beginPath(); g.moveTo(...P(a0, z0)); g.lineTo(...P(a1, z0)); g.lineTo(...P(a1, z1)); g.lineTo(...P(a0, z1)); g.closePath(); g.fillStyle = c; g.fill(); }, tall = !low;
        if (style === 7) { // whatever could be nailed up, with somebody's window in it
          for (let i = 0; i < 4; i++) { const c = shade(r.pick(['#7a6a52', '#5f6f74', '#7d5038', '#66594a', '#6d7a5c']), tone + r.range(-0.1, 0.06)); part(i / 4, 0, i / 4 + 0.25, H, c); g.strokeStyle = 'rgba(0,0,0,.28)'; g.lineWidth = 0.8; for (let k = 1; k < 4; k++) { g.beginPath(); g.moveTo(...P(i / 4 + k / 16, 0)); g.lineTo(...P(i / 4 + k / 16, H)); g.stroke(); } }
          part(0, H - 4, 1, H, shade('#4a4038', tone)); if (tall) {
            if (variant === 0 || variant === 3) { part(0.26, H * 0.4, 0.74, H * 0.76, '#1c1712'); part(0.3, H * 0.43, 0.7, H * 0.73, variant ? '#ff9a4a' : '#ffd58a'); part(0.49, H * 0.43, 0.51, H * 0.73, '#1c1712'); }
            if (variant === 1 || variant === 4) { const c = variant === 1 ? '#ff4f9a' : '#3fe0ff'; part(0.36, H * 0.2, 0.62, H * 0.9, '#15161a'); for (let i = 0; i < 3; i++) { const z = H * (0.27 + i * 0.21); part(0.41, z, 0.57, z + 1.6, c); part(0.41, z, 0.45, z + 6.5, c); if (i % 2) part(0.41, z + 5, 0.57, z + 6.6, c); else part(0.53, z, 0.57, z + 6.5, c); } }
          }
        } else { // poured concrete, with pipes that all go down
          for (let i = 0; i < 7; i++) { const [x, y] = P(r.next(), r.range(0, H)); g.fillStyle = 'rgba(30,30,26,.22)'; g.fillRect(x, y, r.range(1.5, 4), r.range(6, 18)); }
          g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 1; for (const a of [0, 0.5]) { g.beginPath(); g.moveTo(...P(a, 0)); g.lineTo(...P(a, H)); g.stroke(); } if (tall) { part(0, H * 0.7, 1, H * 0.84, shade('#3d5a4a', tone)); part(0, H * 0.79, 1, H * 0.81, shade('#7fa890', tone)); if (variant < 2) part(0.36, H * 0.7, 0.62, H * 0.84, '#7dffa8'); if (variant === 3) { part(0.2, H * 0.36, 0.74, H * 0.6, shade('#d6a028', tone)); part(0.25, H * 0.41, 0.69, H * 0.55, '#1a1d20'); } }
        }
      } else if (style === 5 || style === 6) {
        const part = (a0, z0, a1, z1, c) => { g.beginPath(); g.moveTo(...P(a0, z0)); g.lineTo(...P(a1, z0)); g.lineTo(...P(a1, z1)); g.lineTo(...P(a0, z1)); g.closePath(); g.fillStyle = c; g.fill(); };
        if (style === 5) { // two tones of paint, a rail to stop chairs, and whatever has been pinned up
          part(0, 0, 1, low ? H : H * 0.42, shade('#5f7a78', tone)); part(0, 0, 1, 4, shade('#2f3634', tone)); if (!low) { part(0, H * 0.42, 1, H * 0.42 + 2.4, shade('#d8d2bc', tone)); part(0, H - 5, 1, H, shade('#c9c6b4', tone + 0.05));
            if (variant === 1) { part(0.2, H * 0.52, 0.8, H * 0.86, shade('#a5774a', tone)); for (const [a, z, c] of [[0.26, 0.6, '#f2eee0'], [0.45, 0.66, '#ffe27a'], [0.62, 0.58, '#cfe6f0']]) part(a, H * z, a + 0.12, H * (z + 0.17), shade(c, tone)); }
            if (variant === 3) { part(0.32, H * 0.5, 0.68, H * 0.88, shade('#22343c', tone)); part(0.36, H * 0.62, 0.64, H * 0.85, shade('#d8a24a', tone)); part(0.38, H * 0.53, 0.62, H * 0.57, shade('#f2eee0', tone)); }
            for (let i = 0; i < 2; i++) { const [x, y] = P(r.next(), r.range(H * 0.6, H)); g.fillStyle = 'rgba(90,70,40,.2)'; g.fillRect(x, y, r.range(1.5, 4), r.range(5, 14)); } }
        } else { part(0, 0, 1, 5, shade(base, tone - 0.3)); if (!low) { for (const a of [0.08, 0.54]) { part(a, 9, a + 0.38, H * 0.5, shade(base, tone - 0.12)); part(a + 0.03, 11, a + 0.35, H * 0.5 - 2, shade(base, tone + 0.1)); part(a, H * 0.58, a + 0.38, H - 5, shade(base, tone - 0.12)); part(a + 0.03, H * 0.58 + 2, a + 0.35, H - 7, shade(base, tone + 0.1)); } part(0, H * 0.52, 1, H * 0.55, shade('#c9a24a', tone)); if (variant === 2) { part(0.3, H * 0.6, 0.7, H * 0.94, shade('#c9a24a', tone)); part(0.34, H * 0.63, 0.66, H * 0.91, shade('#23201c', tone)); const [x, y] = P(0.5, H * 0.79); g.fillStyle = shade('#c9a07e', tone); g.beginPath(); g.ellipse(x, y, 3.4, 4.4, 0, 0, 7); g.fill(); } } }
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
/** A box laid along the grid, from one corner of the tile to another and between two heights. */
const slab = (g, u0, v0, u1, v1, z0, z1, c, top = 0.14) => {
  const q = (...p) => { g.beginPath(); p.forEach(([u, v, z], i) => { const [x, y] = pt(u, v); i ? g.lineTo(x, y - z) : g.moveTo(x, y - z); }); g.closePath(); g.fill(); g.stroke(); }; g.strokeStyle = 'rgba(0,0,0,.5)'; g.lineWidth = 0.8;
  g.fillStyle = shade(c, -0.18); q([u0, v1, z0], [u1, v1, z0], [u1, v1, z1], [u0, v1, z1]); g.fillStyle = shade(c, -0.45); q([u1, v0, z0], [u1, v1, z0], [u1, v1, z1], [u1, v0, z1]); g.fillStyle = shade(c, top); q([u0, v0, z1], [u1, v0, z1], [u1, v1, z1], [u0, v1, z1]);
};
/** The same, turned a quarter for things that run along y. */
const lay = (g, d) => (u0, v0, u1, v1, ...rest) => (d ? slab(g, v0, u0, v1, u1, ...rest) : slab(g, u0, v0, u1, v1, ...rest));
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
  shrine(g, r, o) { const c = shrineOf(o).color; box(g, 24, 5, '#3a3f45', 6, 24); box(g, 17, 6, '#4c535b', 1, 17); poly(g, [[-9, -4], [0, 1], [9, -4], [6, -46], [0, -50], [-6, -46]], '#59616b', DARK); poly(g, [[0, 1], [9, -4], [6, -46], [0, -50]], '#3e454d'); for (const x of [-15, 15]) { g.fillStyle = '#e8dcc0'; g.fillRect(x - 2, -10, 4, 7); g.fillStyle = o.open ? '#3a3a3a' : '#ffcf6a'; g.beginPath(); g.ellipse(x, -13, 1.8, 3.2, 0, 0, 7); g.fill(); } g.fillStyle = o.open ? '#2b3036' : c; g.beginPath(); g.moveTo(0, -42); g.lineTo(5, -30); g.lineTo(0, -16); g.lineTo(-5, -30); g.closePath(); g.fill(); g.strokeStyle = DARK; g.lineWidth = 1.2; g.stroke(); },
  haul(g, r, o) { PROPS.cart(g, r, o); g.fillStyle = '#2b2f33'; g.fillRect(-1, -37, 2, 12); g.fillStyle = '#ffb347'; g.fillRect(-3, -42, 6, 6); },
  box(g) { box(g, 13, 5, '#33383d', 2, 12); box(g, 10, 11, '#f2641c', -2, 9); g.fillStyle = '#f3efe4'; g.fillRect(-7, -8, 2, 7); g.fillRect(5, -8, 2, 7); g.strokeStyle = '#16181a'; g.lineWidth = 2; g.beginPath(); g.moveTo(-4, -17); g.lineTo(-4, -20); g.lineTo(4, -20); g.lineTo(4, -17); g.stroke(); },
  generator(g) {
    box(g, 23, 4, '#2b3034', 6, 21); box(g, 19, 20, '#d9a52a', 1, 16); const F = (a, z) => [a * 19, 1 + (1 - a) * 8 - z], S = (a, z) => [-a * 19, 1 + (1 - a) * 8 - z];
    for (let i = 0; i < 4; i++) poly(g, [F(0.24, 5 + i * 3.4), F(0.82, 5 + i * 3.4), F(0.82, 6.8 + i * 3.4), F(0.24, 6.8 + i * 3.4)], '#1a1408'); poly(g, [S(0.2, 6), S(0.82, 6), S(0.82, 16), S(0.2, 16)], '#23282c', DARK);
    const [lx, ly] = S(0.36, 12), [mx, my] = S(0.66, 9.5); g.fillStyle = '#7dffb0'; g.beginPath(); g.arc(lx, ly, 1.7, 0, 7); g.fill(); g.fillStyle = '#e8e4d2'; g.beginPath(); g.arc(mx, my, 3, 0, 7); g.fill();
    g.strokeStyle = '#1a1d20'; g.lineWidth = 3; g.beginPath(); g.moveTo(-13, -20); g.lineTo(-13, -28); g.lineTo(9, -31); g.lineTo(9, -23); g.stroke(); cyl(g, 3.4, 13, '#6d747c', -21); g.fillStyle = '#0a0b0d'; g.beginPath(); g.ellipse(0, -34, 2.2, 1.1, 0, 0, 7); g.fill();
  },
  trolley(g, r) {
    for (const [x, y] of [[-15, 3], [15, 3], [0, 10], [0, -4]]) { g.fillStyle = '#16181a'; g.beginPath(); g.arc(x, y, 3, 0, 7); g.fill(); } g.fillStyle = '#7d848a'; for (const x of [-16, 16]) g.fillRect(x - 1, -26, 2, 29);
    box(g, 18, 3, '#9aa0a4', -1, 14); box(g, 9, 7, '#b98f58', -5, 8); box(g, 18, 3, '#a8aeb2', -18, 14); box(g, 7, 9, '#b98f58', -22, 6); g.fillStyle = '#d6a028'; g.fillRect(-1, -31, 2, 7);
    for (let i = 0; i < 6; i++) { const x = r.range(-14, 12), y = -22 + r.range(-2, 2) - Math.abs(x) * 0.12; poly(g, [[x - 5, y], [x, y - 2.6], [x + 5, y], [x, y + 2.6]], i % 3 ? '#f2eee0' : '#cfe0ea', 'rgba(0,0,0,.4)'); }
    g.strokeStyle = '#c4cace'; g.lineWidth = 2.4; g.beginPath(); g.moveTo(-16, -25); g.lineTo(-18, -38); g.lineTo(-3, -45); g.lineTo(-1, -33); g.stroke();
  },
  lostbox(g) {
    box(g, 15, 15, '#b98f58', 2, 13); poly(g, [[-13.5, -13], [0, -7.5], [13.5, -13], [0, -18.5]], '#3a2817');
    g.strokeStyle = '#4f7f4a'; g.lineWidth = 2.6; g.lineCap = 'round'; for (const [x, h] of [[-9, 30], [-5, 33], [-2, 28]]) { g.beginPath(); g.moveTo(-5, -14); g.quadraticCurveTo((x - 5) / 2, -h + 4, x, -h); g.stroke(); }
    poly(g, [[1, -14], [10, -17.5], [11, -29], [2, -26]], '#6b3f28', DARK); poly(g, [[2.6, -16], [8.8, -18.4], [9.6, -26.6], [3.4, -24.4]], '#cfe0ea'); cyl(g, 3.4, 6, '#c0402e', -10); g.fillStyle = '#f2eee0'; g.fillRect(-11, -3.5, 6, 4);
    poly(g, [[-15, -13], [0, -5.5], [-3, -2.5], [-18, -10]], '#c9a06a', DARK); poly(g, [[15, -13], [0, -5.5], [3, -2.5], [18, -10]], '#a27c48', DARK);
  },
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
  desk(g, r, o) { const S = lay(g, o.dir), c = '#a8834f', w = ['#e8e4d2', '#cfe0ea', '#e8e4d2', '#ffe9a0'][r.int(0, 3)]; S(0.04, 0.2, 0.2, 0.84, 0, 15, '#6c6f68'); S(0.8, 0.2, 0.96, 0.84, 0, 15, '#6c6f68'); S(0, 0.14, 1, 0.9, 15, 18, c); S(0.32, 0.26, 0.42, 0.62, 18, 21, '#3a3f42'); S(0.18, 0.28, 0.62, 0.42, 20, 34, '#c9c4ae'); const [x, y] = pt(...(o.dir ? [0.43, 0.4] : [0.4, 0.43])); g.fillStyle = r.chance(0.6) ? '#9fe8c0' : '#26302c'; g.beginPath(); const k = o.dir ? -1 : 1; g.moveTo(x - 6 * 1, y - 23 - 3 * k); g.lineTo(x + 6, y - 23 + 3 * k); g.lineTo(x + 6, y - 31 + 3 * k); g.lineTo(x - 6, y - 31 - 3 * k); g.closePath(); g.fill(); S(0.68, 0.36, 0.9, 0.7, 18, 18 + r.int(2, 7), w); S(0.24, 0.62, 0.56, 0.74, 18, 19.5, '#d8d4c2'); },
  partition(g, r, o) { const S = lay(g, o.dir), c = r.pick(['#6f8296', '#6f8296', '#7a7f6c']); S(0, 0.42, 1, 0.58, 0, 33, c); S(0, 0.4, 1, 0.6, 33, 35.5, '#c4c6c0'); const [x, y] = o.dir ? pt(0.58, 0.5) : pt(0.5, 0.58); if (r.chance(0.55)) { g.fillStyle = r.pick(['#f2eee0', '#ffe27a', '#ffb0a0']); const k = o.dir ? -1 : 1; for (const q of [-7, 3]) { g.beginPath(); g.moveTo(x + q, y - 24 + q * 0.5 * k); g.lineTo(x + q + 5, y - 24 + (q + 5) * 0.5 * k); g.lineTo(x + q + 5, y - 16 + (q + 5) * 0.5 * k); g.lineTo(x + q, y - 16 + q * 0.5 * k); g.closePath(); g.fill(); } } },
  cabinet(g, r) { const c = shade('#8f9a90', r.range(-0.14, 0.05)), n = r.int(3, 4), h = n * 10; slab(g, 0.14, 0.14, 0.86, 0.86, 0, h, c); for (let i = 0; i < n; i++) { const [x, y] = pt(0.5, 0.86), z = i * 10; g.strokeStyle = 'rgba(0,0,0,.45)'; g.beginPath(); g.moveTo(x - 11.5, y - z - 5.8); g.lineTo(x + 11.5, y - z + 5.8); g.stroke(); g.fillStyle = '#2b3032'; g.fillRect(x - 3, y - z - 6, 6, 2); g.fillStyle = '#f2eee0'; g.fillRect(x - 2.5, y - z - 9.4, 5, 2.4); } if (r.chance(0.5)) slab(g, 0.3, 0.3, 0.7, 0.66, h, h + r.int(3, 9), '#e8e4d2'); },
  plant(g, r) { cyl(g, 8, 11, '#a5583a', 2); g.lineCap = 'round'; for (let i = 0; i < 9; i++) { const a = i * 0.7 + r.next(), l = r.range(9, 17), h = r.range(18, 36), x = Math.cos(a) * l; g.strokeStyle = shade('#4f7f4a', r.range(-0.3, 0.12)); g.lineWidth = r.range(3, 5.5); g.beginPath(); g.moveTo(0, -9); g.quadraticCurveTo(x * 0.4, -h, x, -h + 8 + Math.sin(a) * 4); g.stroke(); } },
  cooler(g) { slab(g, 0.28, 0.28, 0.72, 0.72, 0, 25, '#dfe2dc'); g.fillStyle = '#3f6fc0'; g.fillRect(-9, -9, 2.6, 4); g.fillStyle = '#c0483a'; g.fillRect(-5, -7, 2.6, 4); cyl(g, 8, 17, '#7fc0e0', -26); g.fillStyle = 'rgba(230,250,255,.5)'; g.fillRect(-5, -40, 3, 12); },
  vending(g, r) { const c = r.pick(['#c0402e', '#2f6fa8', '#c0402e']); slab(g, 0.1, 0.14, 0.9, 0.86, 0, 54, c); const F = (a, z) => [pt(0.1 + a * 0.8, 0.86)[0], pt(0.1 + a * 0.8, 0.86)[1] - z]; poly(g, [F(0.08, 16), F(0.68, 16), F(0.68, 49), F(0.08, 49)], '#14262c', DARK); for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { const [x, y] = F(0.14 + i * 0.14, 20 + j * 7.4); g.fillStyle = r.pick(['#ffd76a', '#7dffb0', '#ff8a7a', '#8fd0ff', '#f2eee0']); g.fillRect(x - 1.4, y - 4, 3, 4.6); } poly(g, [F(0.76, 22), F(0.93, 22), F(0.93, 40), F(0.76, 40)], '#e8e4d2', DARK); poly(g, [F(0.12, 4), F(0.64, 4), F(0.64, 11), F(0.12, 11)], '#14181a', DARK); },
  sofa(g, r, o) { const c = r.pick(['#7a4c3c', '#4c6a68', '#8a7238']), S = lay(g, o.dir); S(0.02, 0.1, 0.98, 0.32, 4, 25, c); S(0.02, 0.3, 0.98, 0.86, 3, 12, shade(c, 0.05)); S(0.02, 0.28, 0.16, 0.88, 3, 18, c); S(0.84, 0.28, 0.98, 0.88, 3, 18, c); },
  table(g) { slab(g, 0.3, 0.36, 0.7, 0.64, 0, 15, '#3a2216'); slab(g, 0, 0.1, 1, 0.9, 15, 19, '#6b3f28', 0.2); const [x, y] = pt(0.5, 0.62); g.fillStyle = '#e8e4d2'; g.beginPath(); g.moveTo(x - 6, y - 19); g.lineTo(x, y - 16); g.lineTo(x + 5, y - 18.5); g.lineTo(x - 1, y - 21.5); g.closePath(); g.fill(); g.fillStyle = '#9fd0e0'; g.fillRect(x + 7, y - 24, 3, 5); },
  stall(g, r, o) { const S = lay(g, o.dir), c = r.pick(['#a8402e', '#3f7a4c', '#a8402e']); S(0, 0.24, 1, 0.86, 0, 15, '#7a5636'); for (let i = 0; i < 6; i++) { const [x, y] = o.dir ? pt(r.range(0.35, 0.75), 0.1 + i * 0.15) : pt(0.1 + i * 0.15, r.range(0.35, 0.75)); g.fillStyle = r.pick(['#d8402e', '#e8b23a', '#7fae3a', '#e8e0c8']); g.beginPath(); g.arc(x, y - 17, 2.6, 0, 7); g.fill(); } for (const [a, b] of [[0.03, 0.2], [0.97, 0.2], [0.03, 0.9], [0.97, 0.9]]) S(a - 0.02, b - 0.02, a + 0.02, b + 0.02, 0, 40, '#4a3a2a'); for (let i = 0; i < 6; i++) S(i / 6, 0.08, (i + 1) / 6, 1, 40, 43, i % 2 ? '#e2dac4' : c, 0.06); },
  wagon(g, r, o) { const S = lay(g, o.dir); S(0.02, 0.2, 0.98, 0.8, 2, 7, '#23262a'); S(0, 0.14, 1, 0.86, 7, 27, '#8a4430'); S(0.05, 0.2, 0.95, 0.8, 27, 28, '#17120f', 0); for (let i = 0; i < 7; i++) { const [x, y] = o.dir ? pt(r.range(0.3, 0.7), 0.12 + i * 0.12) : pt(0.12 + i * 0.12, r.range(0.3, 0.7)); g.fillStyle = shade('#3a332d', r.range(-0.3, 0.2)); g.beginPath(); g.arc(x, y - 28, 4, 0, 7); g.fill(); } },
  conduit(g, r, o) { const S = lay(g, o.dir); S(0, 0.24, 1, 0.76, 4, 27, '#3a5a48', 0.3); for (const a of [0, 0.88]) S(a, 0.18, a + 0.12, 0.82, 0, 30, '#2c3a34'); for (const a of [0.24, 0.62]) S(a, 0.22, a + 0.14, 0.78, 5, 28.5, '#7dffa8', 0.4); },
  skip(g, r, o) { const S = lay(g, o.dir), c = r.pick(['#a8842e', '#3f6f7a', '#7a3f30']); S(0, 0.1, 1, 0.9, 0, 21, c); S(0.06, 0.16, 0.94, 0.84, 21, 22, '#17130f', 0); for (let i = 0; i < 6; i++) { const [x, y] = pt(r.range(0.2, 0.8), r.range(0.25, 0.75)); g.save(); g.translate(x, y - 23); g.rotate(r.range(-1, 1)); g.fillStyle = r.pick(['#7d8288', '#6a5138', '#1d1f22', '#8c8678']); g.fillRect(-5, -4, 10, 7); g.restore(); } },
  tyres(g, r) { for (let i = 0; i < 4; i++) { g.save(); g.translate(r.range(-2, 2), 0); cyl(g, 13, 7, '#26282b', 2 - i * 7); g.restore(); } g.fillStyle = '#0b0c0d'; g.beginPath(); g.ellipse(0, -26, 6.5, 3.2, 0, 0, 7); g.fill(); },
  firedrum(g) { cyl(g, 11, 24, '#8a4028'); g.fillStyle = '#ff8a2c'; g.beginPath(); g.ellipse(0, -24, 9, 4.4, 0, 0, 7); g.fill(); for (const [x, h, c] of [[-5, 12, '#ff6a1c'], [5, 14, '#ff6a1c'], [0, 20, '#ff9a34'], [0, 11, '#ffe08a']]) poly(g, [[x - 4, -23], [x - 2, -24 - h * 0.6], [x, -24 - h], [x + 3, -24 - h * 0.5], [x + 4, -23]], c); for (const [x, y] of [[-6, -10], [-1, -8], [5, -10]]) { g.fillStyle = '#ffb04a'; g.beginPath(); g.arc(x, y, 1.6, 0, 7); g.fill(); } },
  neon(g, r, o) { const c = o.hue || '#ff4f9a'; cyl(g, 7, 4, '#3d4247'); g.fillStyle = '#2b2f33'; g.fillRect(-1.6, -44, 3.2, 42); g.fillStyle = '#15161a'; g.fillRect(-10, -66, 20, 30); g.strokeStyle = c; g.lineWidth = 2; g.strokeRect(-8, -64, 16, 26); g.lineWidth = 1.8; g.beginPath(); g.moveTo(-4, -59); g.lineTo(4, -59); g.moveTo(0, -59); g.lineTo(0, -44); g.moveTo(-5, -52); g.lineTo(5, -52); g.moveTo(-4, -44); g.lineTo(4, -44); g.stroke(); },
  heap(g, r) { g.fillStyle = '#1f1c19'; g.beginPath(); g.ellipse(0, 1, 23, 10, 0, 0, 7); g.fill(); for (let i = 0; i < 17; i++) { const k = i / 17, x = r.range(-20, 20) * (1 - k * 0.75), y = 4 - k * 24 + r.range(-2, 2); g.save(); g.translate(x, y); g.rotate(r.range(-0.8, 0.8)); g.fillStyle = shade(r.pick(['#8b8d90', '#7a4d30', '#4f6a70', '#8a6a34', '#5a5148', '#8c8678']), r.range(-0.4, 0)); const w = r.range(8, 16), h = r.range(5, 10); g.fillRect(-w / 2, -h / 2, w, h); g.strokeStyle = DARK; g.lineWidth = 0.8; g.strokeRect(-w / 2, -h / 2, w, h); g.restore(); } },
  breach(g) { // the hole the drill was cutting
    for (let i = 0; i < 13; i++) { const a = i * 0.483, k = 6 + (i * 5) % 4; poly(g, [[Math.cos(a) * 31 - k, Math.sin(a) * 15 + 2], [Math.cos(a) * 31 - k * 0.4, Math.sin(a) * 15 - k], [Math.cos(a) * 31 + k * 0.7, Math.sin(a) * 15 - k * 0.8], [Math.cos(a) * 31 + k, Math.sin(a) * 15 + 3]], i % 3 ? '#5f4b38' : '#5b646d', DARK); }
    for (const [w, c] of [[27, '#07100b'], [21, '#0f4a2c'], [14, '#2fae68'], [7, '#a6ffc8']]) { g.fillStyle = c; g.beginPath(); g.ellipse(0, 0, w, w * 0.5, 0, 0, 7); g.fill(); }
  },
  timber(g, r, o) { box(g, 9, 3, '#4d3b28', 3, 9); g.fillStyle = '#6e5233'; g.fillRect(-5, -52, 10, 54); g.fillStyle = '#97734a'; g.fillRect(-5, -52, 5.5, 54); g.fillStyle = '#e0a020'; g.fillRect(-5.4, -26, 10.8, 4.4); g.fillStyle = '#363b41'; for (const y of [-13, -40]) g.fillRect(-5.8, y, 11.6, 2.4); g.fillStyle = '#f1ecdc'; g.fillRect(-1, -36, 6, 5); g.fillStyle = '#b83328'; g.fillRect(0, -35, 4, 1.4); g.strokeStyle = '#7d6040'; g.lineWidth = 4; const s = o.dir ? 1 : -1; for (const k of [-1, 1]) { g.beginPath(); g.moveTo(0, -38); g.lineTo(k * 11, -52 - k * s * 5.5); g.stroke(); } const S = lay(g, o.dir); S(0.06, 0.38, 0.94, 0.62, 52, 58, '#7a5c3a', 0.3); },
  lode(g, r) { for (const [x, y, s] of [[-10, 1, 15], [10, -1, 17], [0, 5, 13]]) { poly(g, [[x - s, y], [x - s * 0.8, y - s * 0.9], [x - s * 0.1, y - s * 1.5], [x + s * 0.8, y - s * 0.95], [x + s, y], [x + s * 0.3, y + s * 0.35], [x - s * 0.5, y + s * 0.32]], '#232226', DARK); poly(g, [[x - s * 0.8, y - s * 0.9], [x - s * 0.1, y - s * 1.5], [x + s * 0.8, y - s * 0.95], [x, y - s * 0.6]], '#3a393f'); } for (let i = 0; i < 13; i++) { const x = r.range(-20, 20), y = r.range(-24, 2) + Math.abs(x) * 0.25, s = r.range(1.6, 3.4); poly(g, [[x, y - s * 1.4], [x + s, y], [x, y + s], [x - s, y]], i % 5 ? '#8dffb0' : '#ffd05a'); } },
  main(g, r, o) { const S = lay(g, o.dir); S(0, 0.2, 1, 0.8, 3, 8, '#22282a'); S(0, 0.15, 1, 0.85, 8, 35, '#4d6a58', 0.3); S(0, 0.3, 1, 0.7, 35, 38, '#5d7d69', 0.3); for (const a of [0, 0.92]) S(a, 0.11, a + 0.08, 0.89, 5, 40, '#2c3a34'); for (const u of [0.3, 0.68]) { const [x, y] = o.dir ? pt(0.85, u) : pt(u, 0.85); g.fillStyle = '#b08a3e'; g.beginPath(); g.ellipse(x, y - 21, 6, 7.4, 0, 0, 7); g.fill(); g.strokeStyle = DARK; g.lineWidth = 1; g.stroke(); g.fillStyle = '#6dff9a'; g.beginPath(); g.ellipse(x, y - 21, 4, 5.2, 0, 0, 7); g.fill(); } },
  manger(g, r, o) { const S = lay(g, o.dir); S(0.04, 0.06, 0.96, 0.14, 0, 34, '#6e5233'); S(0.04, 0.2, 0.96, 0.78, 6, 19, '#97734a'); S(0.09, 0.27, 0.91, 0.71, 19, 20, '#4a3a22', 0); for (let i = 0; i < 46; i++) { const a = r.range(0.1, 0.9), b = r.range(0.28, 0.7), [x, y] = o.dir ? pt(b, a) : pt(a, b); g.strokeStyle = r.pick(['#d8b45e', '#c09a48', '#e8cc80']); g.lineWidth = 1.2; g.beginPath(); g.moveTo(x, y - 21); g.lineTo(x + r.range(-6, 6), y - 21 - r.range(1, 6)); g.stroke(); } for (let i = 0; i < 12; i++) { const x = r.range(-20, 20), y = r.range(4, 14) - Math.abs(x) * 0.3; g.strokeStyle = '#a5803c'; g.lineWidth = 1; g.beginPath(); g.moveTo(x, y); g.lineTo(x + r.range(-6, 6), y + r.range(-2, 2)); g.stroke(); } },
  shutter(g, r, o) {
    const at = (a, z) => { const [x, y] = o.dir ? pt(0.5, a) : pt(a, 0.5); return [x, y - z]; }, face = (a0, z0, a1, z1, c) => poly(g, [at(a0, z0), at(a1, z0), at(a1, z1), at(a0, z1)], c), dark = o.dir ? -0.34 : -0.1;
    if (!o.open) { for (let i = 0; i < 10; i++) { face(0, i * 4.4, 1, i * 4.4 + 4.4, shade('#9aa3aa', dark - (i % 2) * 0.12)); g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = 0.8; g.beginPath(); g.moveTo(...at(0, i * 4.4)); g.lineTo(...at(1, i * 4.4)); g.stroke(); } face(0.12, 15, 0.88, 28, shade('#d6a028', dark)); face(0.2, 18, 0.8, 20, 'rgba(20,20,20,.7)'); face(0.2, 23, 0.8, 25, 'rgba(20,20,20,.7)'); }
    for (const a of [0, 0.94]) face(a, 0, a + 0.06, 48, shade('#4a5056', dark)); face(0, 44, 1, 53, shade('#6c747b', dark)); face(0, 44, 1, 45.6, shade('#2b3034', dark));
  },
  lift(g) { box(g, 31, 5, '#59626b', 6, 31); poly(g, [[-22, 1], [0, 12], [22, 1], [0, -10]], '#15181b'); g.strokeStyle = '#d6a028'; g.lineWidth = 2; g.beginPath(); g.moveTo(-26, 1); g.lineTo(0, 14); g.lineTo(26, 1); g.lineTo(0, -12); g.closePath(); g.stroke(); for (const [x, y] of [[-28, 1], [28, 1], [0, -13]]) { g.fillStyle = '#3f464d'; g.fillRect(x - 2.5, y - 62, 5, 62); g.fillStyle = '#6c757d'; g.fillRect(x - 2.5, y - 62, 1.8, 62); } poly(g, [[-30, -61], [0, -75], [30, -61], [0, -47]], '#4c555d', DARK); poly(g, [[-30, -61], [0, -47], [0, -42], [-30, -56]], '#353c42'); poly(g, [[30, -61], [0, -47], [0, -42], [30, -56]], '#262b30'); g.fillStyle = '#7de0ff'; g.fillRect(-3, -47, 6, 3); },
  down(g) { poly(g, [[-30, 0], [0, 15], [30, 0], [0, -15]], '#08090b', '#d6a028'); for (let i = 0; i < 5; i++) { const k = i / 5; poly(g, [[-27 + i * 5, 0 + i * 2.6], [-19 + i * 5, -4 + i * 2.6], [-2 + i * 5, 4.6 + i * 2], [-10 + i * 5, 8.6 + i * 2]], shade('#59626b', -0.15 - k * 0.65)); } },
  up(g) { for (let i = 0; i < 5; i++) { g.save(); g.translate(i * 4 - 8, -i * 2 + 6); box(g, 17 - i, 5 + i * 5.5, shade('#5b646d', i * 0.06), 0, 17 - i); g.restore(); } g.fillStyle = '#7dffb0'; poly(g, [[-20, -8], [-15, -16], [-10, -8]], '#7dffb0'); },
  sealed(g) { box(g, 28, 62, '#4a4239', 0, 12); poly(g, [[-22, 1], [-4, 9], [-4, -40], [-22, -48]], '#2b2f34', DARK); g.strokeStyle = '#d6a028'; g.lineWidth = 3; for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(-21, -6 - i * 15); g.lineTo(-5, -10 - i * 13); g.stroke(); } g.fillStyle = '#ff3b30'; g.beginPath(); g.arc(-13, -52, 3, 0, 7); g.fill(); },
  corpse(g) { g.fillStyle = 'rgba(94,20,20,.7)'; g.beginPath(); g.ellipse(0, 2, 20, 9, 0, 0, 7); g.fill(); g.lineCap = 'round'; for (const [a, b, c, d, w, col] of [[-13, 3, 6, -3, 11, '#566a7a'], [6, -3, 16, 2, 6, '#3f4d59'], [4, 0, 13, 7, 6, '#3f4d59'], [-6, -1, 0, -10, 5, '#3f4d59']]) { g.strokeStyle = '#15181b'; g.lineWidth = w + 2.5; g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke(); g.strokeStyle = col; g.lineWidth = w; g.stroke(); } g.fillStyle = '#7a8a98'; g.beginPath(); g.arc(-17, 4, 6, 0, 7); g.fill(); g.strokeStyle = '#15181b'; g.lineWidth = 1.2; g.stroke(); },
};
/** What the props of a contract look like in Head Office. */
const OFFICE = { pump: 'generator', haul: 'trolley', box: 'lostbox' };
export function propSprite(o, zone = 0, as = o.type) {
  const v = Math.floor((o.seed || 0) * 4), type = (zone === 2 && OFFICE[as]) || as;
  return memo(`p${type}.${v}.${o.hue || ''}.${o.open ? 1 : 0}.${o.dir || 0}`, () => sprite(72, 104, 36, 82, (g) => { (PROPS[type] || PROPS.crate)(g, new RNG(v * 97 + 11), o); }));
}
export const hasProp = (t) => Boolean(PROPS[t]);
/** Light given off by props: [colour, radius in tiles, height in pixels]. */
export const PROP_LIGHT = { stall: ['#ffc070', 2, 34], firedrum: ['#ff8a3c', 3.6, 28], conduit: ['#6dff9a', 2.2, 18], lamp: ['#ffd9a0', 4.2, 38], glowsac: ['#ff8a5c', 3, 8], bulb: ['#5fe8cc', 3.4, 26], coral: ['#5fd0be', 1.7, 12], console: ['#5cc8ff', 2, 22], lift: ['#9fe0ff', 3.6, 40], stash: ['#7de0ff', 1.8, 14], board: ['#ffd98a', 1.8, 40], maptable: ['#6fe0ff', 1.6, 18], clockdesk: ['#ffe2a8', 1.8, 34], drillrig: ['#ffb347', 1.8, 60], stove: ['#ff8a3c', 2.2, 12], bench: ['#9dffc8', 1.6, 38], fabricator: ['#ff9d5c', 2.6, 30], up: ['#7dffb0', 2.2, 14], down: ['#ffcf7a', 2.2, 4], sealed: ['#ff5c4a', 2.4, 50], breach: ['#5dff98', 3.6, 8], chest: ['#ffcf5a', 1.6, 6], corpse: ['#9fc4ff', 2.6, 6], portal: ['#7fd8ff', 4, 24], vending: ['#ff9a7a', 2, 30], lode: ['#8dffb0', 2.2, 14], main: ['#5dff8e', 2.2, 22] };
/** A strip light on the face of a wall, half covered when that wall is cut low. on: how bright, from 0 to 1. */
export function drawStrip(ctx, x, y, dir, low, on) {
  const s = dir ? 1 : -1, z = low ? 13 : 39, P = (a, h) => [x + s * 32 * (1 - a), y + 16 * a - h], face = (a0, z0, a1, z1, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(...P(a0, z0)); ctx.lineTo(...P(a1, z0)); ctx.lineTo(...P(a1, z1)); ctx.lineTo(...P(a0, z1)); ctx.closePath(); ctx.fill(); };
  face(0.1, z - 1.6, 0.9, z + 5.6, '#2f3436'); face(0.14, z, 0.86, z + 4, on > 0.05 ? rgba('#eefaff', 0.35 + on * 0.65) : '#7f8a8c'); if (on > 0.3) face(0.14, z + 1.2, 0.86, z + 2.8, '#ffffff');
}
