// Short-lived visuals. Gameplay never depends on anything in here.
// In co-op, G.wire passes each one on to the teammates on the same floor.
// as: the skill an effect belongs to. Only Ultra looks at it (render/gl/looks.js); every other setting draws the same thing either way. 'tell': this one tells the player something, so it stays a ring. to: which way that skill points.
import { TAU } from '../core/util.js';
import { HEAT } from '../data/hewer.js';
import { isRock } from './path.js';
const R = Math.random;
const MAX = 700;

export function burst(G, x, y, color, n = 8, o = {}) {
  G.wire?.('burst', x, y, color, n, o);
  for (let i = 0; i < n && G.fx.length < MAX; i++) {
    const a = o.dir !== undefined ? o.dir + (R() - 0.5) * (o.spread ?? 1) : R() * TAU, v = (o.speed ?? 2.5) * (0.4 + R() * 0.8);
    G.fx.push({ k: 'p', x, y, z: o.z ?? 14, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: (o.up ?? 60) * (0.3 + R()), g: o.g ?? 220, t: 0, life: (o.life ?? 0.5) * (0.6 + R() * 0.7), color, size: (o.size ?? 2.5) * (0.6 + R() * 0.8), glow: o.glow, as: i ? undefined : o.as, to: o.to });
  }
}
export const ring = (G, x, y, r, color, life = 0.35, o = {}) => { G.wire?.('ring', x, y, r, color, life, o); G.fx.push({ k: 'ring', x, y, r, color, t: 0, life, ...o }); };
export const flash = (G, x, y, r, color, life = 0.25, as) => { G.wire?.('flash', x, y, r, color, life, as); G.fx.push({ k: 'flash', x, y, r, color, t: 0, life, as }); };
export const swing = (G, x, y, dir, reach, color = '#ffffff', life = 0.18, arc = 1.9, as) => { G.wire?.('swing', x, y, dir, reach, color, life, arc, as); G.fx.push({ k: 'swing', x, y, dir, reach, color, arc, t: 0, life, as }); if (as === 'cut' || as === 'cutB' || as === 'heavy') sparks(G, x + Math.cos(dir) * reach * 0.7, y + Math.sin(dir) * reach * 0.7, dir + (as === 'cut' ? 0.5 : as === 'cutB' ? -0.5 : 0), HEAT.indexOf(color), as === 'heavy' ? 2.5 : 1); };
/** Off the point of a pick. Cold steel gives none, and the hotter it is the more there are, and the further they go. Everybody's own game adds them, so nothing more is sent. */
function sparks(G, x, y, dir, h, k) { if (h < 1) return; for (let i = 0; i < (1 + h * 2) * k && G.fx.length < MAX * 0.6; i++) { const a = dir + (R() + R() - 1) * 0.8, v = (1.6 + h * 1.5) * (0.5 + R()); G.fx.push({ k: 'p', x, y, z: 14 + R() * 6, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: 20 + R() * 45, g: 220, t: 0, life: (0.16 + h * 0.09) * (0.6 + R() * 0.8), color: HEAT[h], size: 1.5 + h * 0.35, glow: true }); } }
export const beam = (G, x0, y0, x1, y1, color, life = 0.18, o = {}) => { G.wire?.('beam', x0, y0, x1, y1, color, life, o); G.fx.push({ k: 'beam', x: x0, y: y0, x1, y1, color, t: 0, life, seed: R() * 1000, jag: 8, w: 2, z: 16, z1: 16, ...o }); };
export const smoke = (G, x, y, n = 4, color = '#555') => { G.wire?.('smoke', x, y, n, color); for (let i = 0; i < n && G.fx.length < MAX; i++) G.fx.push({ k: 'smoke', x: x + (R() - 0.5) * 0.6, y: y + (R() - 0.5) * 0.6, z: 6 + R() * 10, vz: 14 + R() * 16, t: 0, life: 0.6 + R() * 0.7, color, size: 6 + R() * 9 }); };
export function float(G, x, y, text, color = '#fff', size = 13) {
  if (G.floats.length > 70) G.floats.shift();
  G.floats.push({ x: x + (R() - 0.5) * 0.4, y: y + (R() - 0.5) * 0.4, z: 44, text, color, size, t: 0, life: 0.85 });
}
export function decal(G, x, y, c, s = 0.7) {
  G.wire?.('decal', x, y, c, s);
  const d = G.level.decals;
  if (d.length > 260) d.splice(0, 40);
  d.push({ x, y, c, s, a: R() * TAU });
}
/** Somebody reached a new level: a ring at their feet, and light that rises around them and goes where they go. Every computer does this for itself, so it is not passed on. p: their body. */
export function glory(G, p) { const { wire } = G; G.wire = null; ring(G, p.x, p.y, 1.3, '#e8b93c', 0.6, { as: 'glad' }); flash(G, p.x, p.y, 1.5, '#d9a648', 0.5); G.wire = wire; p.risen = GLORY; p.riseT = 0; }
const GLORY = 1.15;
export function tickGlory(G, p, dt) {
  if (!(p.risen > 0)) return; p.risen -= dt; p.riseT -= dt; const { wire } = G; G.wire = null;
  while (p.riseT <= 0 && G.fx.length < MAX) { p.riseT += 0.028; const a = R() * TAU, d = 0.3 + R() * 0.28; G.fx.push({ k: 'p', x: p.x + Math.cos(a) * d, y: p.y + Math.sin(a) * d, z: 1 + R() * 12, vx: Math.cos(a + 1.6) * 0.35, vy: Math.sin(a + 1.6) * 0.35, vz: 46 + R() * 44, g: 12, t: 0, life: 0.5 + R() * 0.45, color: R() < 0.3 ? '#fff6d8' : '#ffd65c', size: 1.5 + R() * 1.5, glow: true }); }
  if ((p.riseN = (p.riseN || 0) + 1) % 14 === 0) flash(G, p.x, p.y, 0.9, '#c9963c', 0.36); G.wire = wire;
}
/** Where the shards of midnight are that circle somebody: n of them, all the same way apart. Everybody works it out from the same clock. */
export const shardAt = (G, p, i, n) => { const a = G.time * SHARD.turn + (i / n) * TAU; return { x: p.x + Math.cos(a) * SHARD.r, y: p.y + Math.sin(a) * SHARD.r, a }; };
export const SHARD = { r: 2.1, turn: 2.6 };
/** They are only light: a bright point, and what it leaves behind. */
export function tickShards(G, p, dt) {
  if (!(p.shards > 0) || p.dead || G.level.town || G.level.arena) return; p.shardT = (p.shardT || 0) - dt; if (p.shardT > 0) return; p.shardT = 0.026;
  for (let i = 0; i < p.shards && G.fx.length < MAX * 0.8; i++) { const { x, y, a } = shardAt(G, p, i, p.shards); for (const [c, s, l] of [['#ffffff', 3, 0.07], ['#9fd0ff', 2.2, 0.26]]) G.fx.push({ k: 'p', x, y, z: 15 + Math.sin(a * 2 + i) * 3, vx: 0, vy: 0, vz: 0, g: 0, t: 0, life: l, color: c, size: s, glow: true }); }
}
/** What scenery is made of: the colour of its dust and splinters. */
export const STUFF = { stone: '#8d7f6e', metal: '#8f969c', wood: '#a8834f', bone: '#c9b8a0', glass: '#bfe8ff', flesh: '#b0503c' };
const STUFFS = Object.keys(STUFF);
export const stuffOf = (i) => STUFFS[i] || 'stone';
/** Bits knocked off a wall or a piece of scenery. Some of them stay on the floor for good. */
export function chips(G, x, y, stuff = 'stone', n = 3) {
  G.wire?.('chips', x, y, STUFFS.indexOf(stuff), n);
  const L = G.level, bits = L.bits ||= [], c = STUFF[stuff];
  for (let i = 0; i < n * 2 + 2 && G.fx.length < MAX; i++) { const a = R() * TAU, v = 0.8 + R() * 2; G.fx.push({ k: 'p', x, y, z: 12 + R() * 14, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: 30 + R() * 70, g: 260, t: 0, life: 0.35 + R() * 0.4, color: c, size: 1.4 + R() * 2 }); }
  for (let i = 0; i < Math.ceil(n / 3); i++) G.fx.length < MAX && G.fx.push({ k: 'smoke', x: x + (R() - 0.5) * 0.3, y: y + (R() - 0.5) * 0.3, z: 8 + R() * 8, vz: 8 + R() * 10, t: 0, life: 0.5 + R() * 0.4, color: c, size: 3 + R() * 3 });
  for (let i = 0; i < n; i++) { const a = R() * TAU, d = 0.12 + R() * 0.45, q = { x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, a: R() * TAU, s: 0.35 + R() * 0.5, m: stuff, v: R(), from: [x, y], born: G.time }; if (R() < 0.45 && !isRock(L, q.x, q.y)) bits.push(q); }
  if (bits.length > 150) bits.splice(0, 30);
}
/** The ground shakes for everyone on the floor. */
export const quake = (G, v) => { G.wire?.('shake', v); G.shake = Math.max(G.shake, v); };
export function updateFx(G, dt) {
  for (const f of G.fx) {
    f.t += dt;
    if (f.k === 'p') { f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt; f.vz -= f.g * dt; if (f.z < 0) { f.z = 0; f.vz *= -0.3; f.vx *= 0.5; f.vy *= 0.5; } }
    else if (f.k === 'smoke') f.z += f.vz * dt;
  }
  for (const f of G.floats) { f.t += dt; f.z += 34 * dt; }
  G.fx = G.fx.filter((f) => f.t < f.life);
  G.floats = G.floats.filter((f) => f.t < f.life);
}
