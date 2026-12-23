// Short-lived visuals. Gameplay never depends on anything in here.
// In co-op, G.wire passes each one on to the teammates on the same floor.
import { TAU } from '../core/util.js';
const R = Math.random;
const MAX = 700;

export function burst(G, x, y, color, n = 8, o = {}) {
  G.wire?.('burst', x, y, color, n, o);
  for (let i = 0; i < n && G.fx.length < MAX; i++) {
    const a = o.dir !== undefined ? o.dir + (R() - 0.5) * (o.spread ?? 1) : R() * TAU, v = (o.speed ?? 2.5) * (0.4 + R() * 0.8);
    G.fx.push({ k: 'p', x, y, z: o.z ?? 14, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: (o.up ?? 60) * (0.3 + R()), g: o.g ?? 220, t: 0, life: (o.life ?? 0.5) * (0.6 + R() * 0.7), color, size: (o.size ?? 2.5) * (0.6 + R() * 0.8), glow: o.glow });
  }
}
export const ring = (G, x, y, r, color, life = 0.35, o = {}) => { G.wire?.('ring', x, y, r, color, life, o); G.fx.push({ k: 'ring', x, y, r, color, t: 0, life, ...o }); };
export const flash = (G, x, y, r, color, life = 0.25) => { G.wire?.('flash', x, y, r, color, life); G.fx.push({ k: 'flash', x, y, r, color, t: 0, life }); };
export const swing = (G, x, y, dir, reach, color = '#ffffff', life = 0.18, arc = 1.9) => { G.wire?.('swing', x, y, dir, reach, color, life, arc); G.fx.push({ k: 'swing', x, y, dir, reach, color, arc, t: 0, life }); };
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
