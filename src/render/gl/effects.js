// Smoke, fire, sparks and plasma as sorted 3D Gaussians, plus the lights and ground shapes that go with them.
// Reads the game's effect list and never changes anything the rules depend on.
import { lin, rgb } from './core.js';
import { pulse } from '../../game/traps.js';
import { beaconHue } from '../../data/supplies.js';
import { grated, lane } from '../../game/kettle.js';

const { sin, cos, max, min, abs, random: R, PI } = Math, PX = 1 / 39.2, hyp = Math.hypot, rr = (a, b) => a + R() * (b - a), clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const HOT = (c) => { const v = lin(c); return v[0] > v[2] * 2.2 && v[0] > v[1] * 1.1; }, TOX = (c) => { const v = lin(c); return v[1] > v[2] * 2.5 && v[1] >= v[0] * 0.8; };
const scale = (c, k) => [c[0] * k, c[1] * k, c[2] * k];

export class Effects {
  constructor() { this.sp = new Float32Array(16 * 6000); this.n = 0; this.parts = []; this.lights = []; this.ground = []; this.shocks = []; this.stamps = []; this.amount = 1; this.emit = new Map(); this.emitO = new WeakMap(); this.meteors = []; this.fights = null; this.air = false; this.blasts = []; this.hots = []; }
  /** Pushes the air aside, and leaves smoke in it. Only where there is air that moves (air.js). */
  puff(x, y, r, out, smoke) { if (this.air && this.blasts.length < 40) this.blasts.push({ x, y, r, out, smoke }); }
  /** The air shimmers over this. r: how wide. */
  hot(x, y, z, r) { if (this.air) this.hots.push([x, y, z, r]); }
  reset() { this.parts.length = this.blasts.length = 0; this.shocks.length = 0; this.stamps.length = 0; this.emit.clear(); }

  /** One Gaussian. axis stretches it, b is its thickness. lit: 0 gives light, 1 receives it. */
  splat(x, y, z, b, c, a, o = {}) {
    if (this.n >= 6000 || a < 0.004) return; const s = this.sp, i = this.n++ * 16; s[i] = x; s[i + 1] = y; s[i + 2] = z; s[i + 3] = 0; s[i + 4] = o.ax || 0; s[i + 5] = o.ay || 0; s[i + 6] = o.az || 0; s[i + 7] = b; s[i + 8] = c[0]; s[i + 9] = c[1]; s[i + 10] = c[2]; s[i + 11] = a; s[i + 12] = o.lit || 0; s[i + 13] = o.seed || 0; s[i + 14] = o.noise || 0; s[i + 15] = o.soft || 0.25;
  }
  light(x, y, z, r, c, k, fog = 1) { this.lights.push({ x, y, z, r, c: [c[0] * k, c[1] * k, c[2] * k], fog }); }
  part(o) { if (this.parts.length < 2200) this.parts.push({ t: 0, vx: 0, vy: 0, vz: 0, drag: 0, g: 0, r1: o.r0, a: 1, seed: R(), noise: 0, lit: 0, ...o }); }
  shape(type, x, y, z, r, c, a, p1 = 0, p2 = 0, p3 = 0) { this.ground.push([x, y, z, r, c[0], c[1], c[2], a, type, p1, p2, p3]); }
  /** Emits at a steady rate no matter the frame rate. */
  every(key, rate, dt, fn) { const E = typeof key === 'object' ? this.emitO : this.emit; let v = (E.get(key) ?? R()) + rate * dt * this.amount; while (v >= 1) { v -= 1; fn(); } E.set(key, v); }

  fireball(x, y, z, r, tint = [1, 0.32, 0.06]) {
    this.puff(x, y, min(1.8, r * 0.8), 1.6, 1.1); const k = this.amount; for (let i = 0; i < 9 * k + r * 5 * k; i++) { const a = R() * 6.28, u = R(), v = r * (0.5 + R()); this.part({ x: x + cos(a) * r * 0.15, y: y + sin(a) * r * 0.15, z: z + 0.1 + R() * 0.3, vx: cos(a) * v * 1.9, vy: sin(a) * v * 1.9, vz: u * r * 1.9, drag: 4.2, r0: r * 0.17, r1: r * 0.42, life: rr(0.28, 0.6), c: tint, c1: [tint[0] * 0.35, tint[1] * 0.08, 0.0], a: 1.5, noise: 0.75, hot: 1 }); }
    for (let i = 0; i < 6 * k + r * 3 * k; i++) { const a = R() * 6.28, v = r * rr(0.3, 1); this.part({ x: x + cos(a) * r * 0.3, y: y + sin(a) * r * 0.3, z: z + 0.25 + R() * 0.4, vx: cos(a) * v, vy: sin(a) * v, vz: rr(0.5, 1.3), drag: 1.6, r0: r * 0.2, r1: r * 0.62, life: rr(0.9, 1.9), c: [0.05, 0.045, 0.042], a: 0.5, noise: 0.62, lit: 1, wait: 0.1 }); }
    for (let i = 0; i < 14 * k; i++) { const a = R() * 6.28, v = r * rr(1.4, 4); this.part({ x, y, z: z + 0.2, vx: cos(a) * v, vy: sin(a) * v, vz: rr(1.5, 4.5), g: 9, drag: 0.6, r0: 0.012, life: rr(0.35, 0.95), c: [1, 0.55, 0.16], a: 3, streak: 0.045, bounce: 1 }); }
  }
  shock(x, y, r) { this.puff(x, y, min(2.6, r * 0.7), 5, 0.25); this.shocks.push({ x, y, r, t: 0 }); if (this.shocks.length > 6) this.shocks.shift(); }

  /** Things that burn, drip or smoke all the time. */
  ambient(G, dt, near) {
    const L = G.level, t = G.time, deep = L.zone === 1, office = L.zone === 2;
    for (const o of L.objs) {
      if (!near(o, 13)) continue; const key = o;
      if (o.type === 'fabricator') { this.every(key, 9, dt, () => this.part({ x: o.x + rr(-0.05, 0.12), y: o.y + rr(-0.05, 0.12), z: 0.68, vx: rr(-0.15, 0.15), vy: rr(-0.15, 0.15), vz: rr(0.5, 1.2), r0: 0.011, life: rr(0.6, 1.4), c: [1, 0.42, 0.1], a: 2.4, wob: 1 })); this.every(o.x + 900, 2.5, dt, () => this.part({ x: o.x - 0.2, y: o.y + 0.24, z: 1.1, vx: 0.1, vy: -0.05, vz: 0.5, r0: 0.07, r1: 0.3, life: 2.4, c: [0.09, 0.085, 0.08], a: 0.35, lit: 1, noise: 0.6 })); } else if (o.type === 'lamp') this.every(key, 1.6, dt, () => this.part({ x: o.x + rr(-0.9, 0.9), y: o.y + rr(-0.9, 0.9), z: rr(0.3, 1.6), vx: rr(-0.08, 0.08), vy: rr(-0.08, 0.08), vz: rr(-0.06, 0.05), r0: 0.0085, life: rr(2, 4), c: [1, 0.8, 0.5], a: 0.42, fade: 1, wob: 0.4 }));
      else if (o.type === 'stove') this.every(key, 3, dt, () => this.part({ x: o.x + rr(-0.1, 0.1), y: o.y + rr(-0.1, 0.1), z: 1.02, vx: 0.05, vy: -0.05, vz: rr(0.25, 0.5), r0: 0.06, r1: 0.24, life: rr(1.4, 2.4), c: [0.34, 0.32, 0.3], a: 0.32, lit: 1, noise: 0.5, fade: 1 }));
      else if (o.type === 'crystal') this.every(key, 2.2, dt, () => this.part({ x: o.x + rr(-0.3, 0.3), y: o.y + rr(-0.3, 0.3), z: rr(0.1, 0.8), vz: rr(0.08, 0.25), r0: 0.011, life: rr(1.2, 2.6), c: lin(o.hue || '#6fd8ff'), a: 1.5, fade: 1, wob: 0.5 }));
      else if (o.type === 'timber') this.every(key, 1.1, dt, () => { const a = R() * 6.28, d = Math.sqrt(R()) * 1.9; this.part({ x: o.x + cos(a) * d, y: o.y + sin(a) * d, z: 1.7, vz: -0.2, g: 1.5, r0: 0.012, life: rr(1, 1.4), c: [0.5, 0.43, 0.35], a: 0.8, lit: 1 }); }); // it is holding, but only just
      else if (o.type === 'lode') this.every(key, 1.7, dt, () => this.part({ x: o.x + rr(-0.45, 0.45), y: o.y + rr(-0.45, 0.45), z: rr(0.2, 0.8), vz: rr(0.06, 0.22), r0: 0.011, life: rr(1.4, 2.8), c: [0.45, 1, 0.62], a: 1.3, fade: 1, wob: 0.6 }));
      else if (o.type === 'main') this.every(key, 1.3, dt, () => this.part({ x: o.x + rr(-0.4, 0.4), y: o.y + rr(-0.4, 0.4), z: rr(0.6, 0.85), vx: 0.05, vy: -0.05, vz: rr(0.25, 0.5), r0: 0.06, r1: 0.3, life: rr(1.6, 2.6), c: [0.3, 0.4, 0.34], a: 0.22, lit: 1, noise: 0.5, fade: 1 })); // warm, down here
      else if (o.type === 'glowsac' || o.type === 'spine') this.every(key, o.type === 'spine' ? 0.8 : 2.4, dt, () => this.part({ x: o.x + rr(-0.4, 0.4), y: o.y + rr(-0.4, 0.4), z: rr(0.1, 0.5), vz: rr(0.1, 0.3), r0: 0.012, life: rr(1.6, 3), c: [1, 0.35, 0.16], a: 1.1, fade: 1, wob: 0.8 }));
      else if (o.type === 'crack') this.every(key, 1.6, dt, () => this.part({ x: o.x + rr(-0.4, 0.4), y: o.y + rr(-0.4, 0.4), z: 0.6, vz: -0.1, g: 1.2, r0: 0.012, life: rr(0.7, 1.1), c: [0.5, 0.43, 0.35], a: 0.9, lit: 1 })); // dust trickles out of the cracks
      else if (o.type === 'down') this.every(key, 3, dt, () => this.part({ x: o.x + rr(-0.45, 0.45), y: o.y + rr(-0.45, 0.45), z: 0.02, vx: rr(-0.1, 0.1), vy: rr(-0.1, 0.1), vz: rr(0.1, 0.3), r0: 0.16, r1: 0.36, life: 2.4, c: [0.11, 0.09, 0.07], a: 0.3, lit: 1, noise: 0.55, fade: 1 }));
      else if (o.type === 'bulb' || o.type === 'coral') this.every(key, o.type === 'bulb' ? 2.6 : 1.1, dt, () => this.part({ x: o.x + rr(-0.45, 0.45), y: o.y + rr(-0.45, 0.45), z: rr(0.2, 0.9), vz: rr(0.06, 0.22), r0: 0.011, life: rr(1.8, 3.4), c: [0.3, 1, 0.8], a: 1.2, fade: 1, wob: 0.9 }));
      else if (o.type === 'valve' || o.type === 'pipe') this.every(key, 1.3, dt, () => this.drip(o.x + rr(-0.15, 0.2), o.y + rr(-0.15, 0.2), o.type === 'valve' ? 0.42 : 0.5));
      else if (o.type === 'heater') this.every(key, 3, dt, () => this.part({ x: o.x + rr(-0.12, 0.12), y: o.y + rr(-0.12, 0.12), z: 0.8, vx: 0.03, vy: -0.03, vz: rr(0.4, 0.8), r0: 0.011, life: rr(0.8, 1.6), c: [1, 0.5, 0.15], a: 1.3, fade: 1, wob: 0.8 }));
      else if (o.type === 'portal') this.portal(o, t, dt, key);
      else if (o.type === 'corpse') this.every(key, 4, dt, () => this.part({ x: o.x + rr(-0.35, 0.35), y: o.y + rr(-0.35, 0.35), z: 0.1, vz: rr(0.35, 0.8), r0: 0.013, life: rr(1, 2), c: [0.45, 0.68, 1], a: 1.6, fade: 1 }));
    }
    if (L.psi >= 0) this.boil(G, L, t, dt);
    // Dust drifting through the light
    if (!L.town) this.every('dust', 5, dt, () => this.part({ x: G.p.x + rr(-6, 6), y: G.p.y + rr(-6, 6), z: rr(0.2, 1.7), vx: rr(-0.1, 0.1), vy: rr(-0.1, 0.1), vz: rr(-0.05, 0.03), r0: 0.0085, life: rr(3, 6), c: deep ? [0.5, 0.75, 0.68] : office ? [0.75, 0.76, 0.7] : [0.75, 0.7, 0.6], a: 0.5, fade: 1, wob: 0.3, lit: 1 }));
    if (!this.air) this.every('haze', L.town ? 1.4 : 2.2, dt, () => this.part({ x: G.p.x + rr(-9, 9), y: G.p.y + rr(-9, 9), z: rr(0.05, 0.3), vx: rr(0.05, 0.22), vy: rr(-0.1, 0.05), r0: 0.7, r1: 1.5, flat: 1, life: rr(5, 8), c: L.town ? [0.1, 0.085, 0.09] : deep ? [0.06, 0.085, 0.082] : [0.075, 0.07, 0.068], a: L.town ? 0.12 : deep ? 0.24 : office ? 0.05 : 0.17, fade: 1, lit: 1, noise: 0.42, soft: 0.6 }));
  }
  /** What comes up through the grating: a wisp here and there, then more, and then all of it. */
  boil(G, L, t, dt) {
    const k = L.psi / 100, full = L.steam > 0, warn = L.whistle > 0, S = [0.42, 0.46, 0.45], at = (r, fn) => { for (let i = 0; i < 4; i++) { const a = R() * 6.28, d = Math.sqrt(R()) * r, x = G.p.x + cos(a) * d * 1.25, y = G.p.y + sin(a) * d * 1.25, j = (y | 0) * L.w + (x | 0); if (L.tiles[j] && L.seen[j] && grated(L, x, y)) { fn(x, y); return; } } };
    this.every('boil', full ? 460 : warn ? 90 : 3 + 26 * k * k, dt, () => at(9, (x, y) => full ? this.part({ x, y, z: 0.04, vx: rr(-0.4, 0.4), vy: rr(-0.4, 0.4), vz: rr(1.8, 3.6), drag: 1.5, r0: 0.16, r1: rr(0.5, 0.95), life: rr(0.8, 1.4), c: [0.56, 0.62, 0.61], a: 0.34, lit: 1, noise: 0.5 }) : this.part({ x, y, z: 0.03, vx: rr(-0.08, 0.08), vy: rr(-0.08, 0.08), vz: warn ? rr(0.9, 1.7) : rr(0.2, 0.5) + k * 0.4, drag: 0.8, r0: 0.06, r1: warn ? 0.34 : 0.3, life: warn ? 0.8 : rr(1.2, 2.2), c: S, a: warn ? 0.24 : 0.1 + k * 0.08, lit: 1, noise: 0.52, fade: 1 })));
    if (full) { this.light(G.p.x, G.p.y, 1.7, 11, [0.86, 0.96, 0.93], 2.6, 0.4); this.every('boil2', 60, dt, () => at(8, (x, y) => this.part({ x, y, z: 0.1, vx: rr(-1, 1), vy: rr(-1, 1), vz: rr(2, 4), g: 7, r0: 0.013, life: 0.7, c: [0.7, 0.8, 0.78], a: 1, streak: 0.03 }))); }
    for (const o of L.objs) if (o.type === 'relief' && o.jet > 0) { // both ways along the wall
      const q = lane(L, o); for (const s of [-1, 1]) { const len = s < 0 ? q.back : q.on; if (len < 1) continue; this.every(o.x * 7 + o.y * 131 + s, 95, dt, () => { const v = rr(11, 15), y = rr(-0.12, 0.12); this.part({ x: q.x + (o.dir ? y : s * 0.5), y: q.y + (o.dir ? s * 0.5 : y), z: 0.7 + rr(-0.05, 0.05), vx: (o.dir ? rr(-0.7, 0.7) : s * v), vy: (o.dir ? s * v : rr(-0.7, 0.7)), vz: rr(-0.7, 0.5), drag: 0.5, r0: 0.08, r1: 0.55, life: min(0.75, len / v * 1.12), c: [0.5, 0.55, 0.54], a: 0.34, lit: 1, noise: 0.5 }); }); }
    }
    for (const m of L.mons) if (m.life > 0 && !m.hidden && (m.def.whistles || m.def.scalds || m.def.governs) && Math.abs(m.x - G.p.x) < 11 && Math.abs(m.y - G.p.y) < 11 && L.seen[(m.y | 0) * L.w + (m.x | 0)]) { // steam gets out of them too
      const w = m.state === 'wind' || m.state === 'aim' ? 1 : 0, z = m.def.size, f = m.def.whistles ? 0.3 : m.def.scalds ? -0.14 : -0.15; this.every(m, (m.state === 'sleep' ? 0.6 : 3) + w * 22, dt, () => this.part({ x: m.x + cos(m.face) * f * z, y: m.y + sin(m.face) * f * z, z: z * (m.def.whistles ? 0.62 : m.def.scalds ? 0.84 : 1.1), vx: cos(m.face) * f * 1.6, vy: sin(m.face) * f * 1.6, vz: 0.5 + w * 1.3, drag: 0.9, r0: 0.035, r1: 0.2, life: rr(0.6, 1.2), c: S, a: 0.24, lit: 1, noise: 0.5, fade: 1 }));
    }
  }
  /** One drop of water, falling. */
  drip(x, y, z) { this.part({ x, y, z, vz: 0, g: 8, r0: 0.014, life: 0.32 + z * 0.25, c: [0.42, 0.7, 0.68], a: 0.9, streak: 0.03 }); }
  portal(o, t, dt, key) {
    const [hi, lo] = beaconHue(o.seat).map(lin), tone = (p, k, w = 0) => c.map((v) => (v ** p + (1 - v ** p) * w) * k), c = hi.map((v, i) => v * 0.35 + lo[i] * 0.65), pale = tone(1, 1, 0.45), core = tone(1.5, 0.6), heart = tone(1.5, 0.4), spark = tone(1, 1, 0.3), n = 26; for (let i = 0; i < n; i++) { const a = (i / n) * 6.28 + t * 1.8, w = 0.34 + sin(a * 3 + t * 5) * 0.025, X = cos(a) * w, z = 0.76 + sin(a) * 0.66, a2 = a + 0.2, X2 = cos(a2) * w, z2 = 0.76 + sin(a2) * 0.66, d = 0.7071; this.splat(o.x + X * d, o.y - X * d, z, 0.04, i % 5 ? c : pale, 0.95, { ax: (X2 - X) * d, ay: -(X2 - X) * d, az: z2 - z }); }
    for (let i = 0; i < 7; i++) { const a = t * (1.1 + i * 0.13) + i * 0.9, q = 0.05 + (i / 7) * 0.2; this.splat(o.x + cos(a) * q * 0.7, o.y - cos(a) * q * 0.7, 0.76 + sin(a) * q * 2, 0.15, core, 0.5, { noise: 0.5, seed: i / 7 }); } this.splat(o.x, o.y, 0.76, 0.36, heart, 0.55, { az: 0.5 });
    this.every(key, 18, dt, () => { const a = R() * 6.28, X = cos(a) * 0.36 * 0.7071; this.part({ x: o.x + X, y: o.y - X, z: 0.76 + sin(a) * 0.66, vx: rr(-0.3, 0.3), vy: rr(-0.3, 0.3), vz: rr(-0.1, 0.5), r0: 0.013, life: rr(0.4, 1.1), c: spark, a: 2.4, streak: 0.06 }); });
    this.light(o.x + 0.2, o.y + 0.2, 0.8, 4.6, c, 13 + sin(t * 9) * 1.5, 1.3);
  }

  /** Turns the game's own effects into splats for this frame. */
  gather(G, dt, seen, S) {
    const L = G.level, t = G.time;
    for (const f of G.fx) {
      const fresh = !f._gl; f._gl = 1; const k = f.t / f.life, vis = seen(f); if (!vis && f.k !== 'beam') continue; const c = lin(f.color || '#ffffff'); if (this.fights?.take(f, fresh, k, c)) continue;
      if (f.k === 'p') {
        const s = (f.size * PX) * 0.75, z = f.z * PX + 0.03; if (f.glow) { const vz = f.vz * PX, q = 0.035; this.splat(f.x, f.y, z, s * (1 - k * 0.6) * 0.62, [c[0] + 0.12, c[1] + 0.06, c[2] + 0.04], 3 * (1 - k * k), { ax: f.vx * q, ay: f.vy * q, az: vz * q }); } else { const q = 0.02; this.splat(f.x, f.y, z, s * (1 - k * 0.5) * 0.8, c, 1.5 * (1 - k * k), { lit: 1, ax: f.vx * q, ay: f.vy * q, az: f.vz * PX * q, soft: 0.1 }); }
      } else if (f.k === 'smoke') { const s = f.size * PX, z = f.z * PX, sd = f._s ??= R(); this.splat(f.x, f.y, z + 0.1, s * (0.95 + k * 1.6), scale(c, 0.8), 0.62 * (1 - k) * min(1, k * 8 + 0.3), { lit: 1, noise: 0.55, seed: sd, soft: 0.35 }); } else if (f.k === 'ring') {
        const e = 1 - (1 - k) ** 3; this.shape(0, f.x, f.y, 0.05, max(0.05, f.r * e), c, (1 - k) * (f.thick ? 2.2 : 1.5), k, f.thick ? 1 : 0.4); if (fresh && f.thick && f.r > 1.4) { this.shock(f.x, f.y, f.r); const dusty = !HOT(f.color) || f.r > 3; const col = f.color === '#9be4ff' ? [0.4, 0.62, 0.75] : TOX(f.color) ? [0.3, 0.42, 0.05] : [0.16, 0.14, 0.12]; if (dusty) for (let i = 0; i < 16 * this.amount; i++) { const a = (i / 16) * 6.28 + R(); this.part({ x: f.x + cos(a) * 0.4, y: f.y + sin(a) * 0.4, z: 0.1, vx: cos(a) * f.r * 2.3, vy: sin(a) * f.r * 2.3, vz: rr(0.1, 0.5), drag: 3, r0: 0.16, r1: 0.5, life: rr(0.6, 1.2), c: col, a: 0.42, lit: 1, noise: 0.55 }); } }
      } else if (f.k === 'flash') {
        const r = f.r; this.light(f.x + 0.15, f.y + 0.15, 0.7, max(2.2, r * 2.4), c, (1 - k) * (7 + r * 7), 0.7); this.splat(f.x, f.y, 0.4, r * 0.34 * (0.6 + 0.5 * k), c, (1 - k) ** 2 * 1.5, { soft: 0.5 });
        if (fresh && r >= 1.8 && f.life >= 0.29 && f.life < 0.42) { if (HOT(f.color) || f.color === '#ffd9a0') { this.fireball(f.x, f.y, 0.1, r * 0.62); this.shock(f.x, f.y, r * 1.1); } else if (TOX(f.color)) this.cloud(f.x, f.y, r * 0.6, [0.32, 0.5, 0.06]); else if (f.color === '#c9a2ff') this.arcs(f.x, f.y, r * 0.7, [0.62, 0.4, 1]); }
      } else if (f.k === 'swing') { const dur = k; this.shape(4, f.x, f.y, 0.52, f.reach, scale(lin(f.color), 1), (1 - dur) * 1.5, f.dir - f.arc / 2, max(0.05, f.arc * min(1, k * 1.8 + 0.15)), R()); } else if (f.k === 'beam' && f.as !== 'links') this.beam(f, k, c);
    }
    for (const b of L.projs) if (seen(b)) this.proj(b, t, dt);
    for (const a of L.areas) if (seen(a)) this.area(a, t, dt);
    for (const o of L.traps) if (seen(o)) this.hazard(o, t, dt);
    this.fights?.update(G, dt, seen); for (const s of this.shocks) s.t += dt; this.shocks = this.shocks.filter((s) => s.t < 0.45);
    this.simulate(dt, t);
  }
  cloud(x, y, r, c) { for (let i = 0; i < 16 * this.amount; i++) { const a = R() * 6.28, v = r * rr(0.6, 2.4); this.part({ x, y, z: rr(0.2, 0.5), vx: cos(a) * v, vy: sin(a) * v, vz: rr(0.1, 0.8), drag: 3, r0: r * 0.2, r1: r * 0.55, life: rr(0.7, 1.6), c, a: 0.5, lit: 1, noise: 0.6 }); } for (let i = 0; i < 12; i++) { const a = R() * 6.28; this.part({ x, y, z: 0.4, vx: cos(a) * rr(1, 4), vy: sin(a) * rr(1, 4), vz: rr(1, 3.5), g: 9, r0: 0.024, life: 0.8, c: scale(c, 1.6), a: 1.6, streak: 0.03 }); } }
  arcs(x, y, r, c) { for (let i = 0; i < 7; i++) { const a = R() * 6.28; this.bolt(x, y, 0.3, x + cos(a) * r, y + sin(a) * r, rr(0, 0.7), c, 0.02, R() * 99, 0.1, 1.4); } }
  bolt(x0, y0, z0, x1, y1, z1, c, w, seed, jag, a) {
    const d = hyp(x1 - x0, y1 - y0, z1 - z0), n = max(3, min(26, Math.round(d / 0.24))); let px = x0, py = y0, pz = z0;
    for (let i = 1; i <= n; i++) { const q = i / n, j = i === n ? 0 : jag, s = (m) => sin(seed * m + i * 12.9898 * m) * j, X = x0 + (x1 - x0) * q + s(1.1), Y = y0 + (y1 - y0) * q + s(1.7), Z = z0 + (z1 - z0) * q + s(2.3), o = { ax: (X - px) * 0.36, ay: (Y - py) * 0.36, az: (Z - pz) * 0.36 }, mx = (X + px) / 2, my = (Y + py) / 2, mz = (Z + pz) / 2; this.splat(mx, my, mz, w * 3.6, c, a * 0.5, o); this.splat(mx, my, mz, w, [c[0] * 0.5 + 0.8, c[1] * 0.5 + 0.8, c[2] * 0.5 + 0.8], a * 2.2, o); px = X; py = Y; pz = Z; }
  }
  beam(f, k, c) { if (!f._puff) { f._puff = 1; this.puff(f.x, f.y, 0.34, 0.8, 0.14); } const j = f.jag ? 0.05 + f.jag * 0.012 : 0, w = max(0.012, f.w * 0.0068), a = 1 - k; this.bolt(f.x, f.y, f.z * PX + 0.12, f.x1, f.y1, f.z1 * PX + 0.12, c, w, f.seed + Math.floor(f.t * 40) * 7, j, a * 1.5); const n = max(1, Math.round(hyp(f.x1 - f.x, f.y1 - f.y) / 1.6)); for (let i = 0; i <= n; i++) { const q = i / n; this.light(f.x + (f.x1 - f.x) * q, f.y + (f.y1 - f.y) * q, 0.65, 2.6, c, a * 9, 0.7); } this.splat(f.x1, f.y1, f.z1 * PX + 0.1, 0.16, c, a * 1.6); }

  proj(b, t, dt) {
    const z = (b.z + (b.h || 0)) * PX + 0.1, c = lin(b.color), v = hyp(b.vx || 0, b.vy || 0) || 1, ux = (b.vx || 0) / v, uy = (b.vy || 0) / v; b._s ??= R(); if (!b._puff) { b._puff = 1; this.puff(b.x, b.y, 0.32, 0.6, 0.1); }
    if (b.look === 'anchor') { this.light(b.x, b.y, z + 0.2, 1.8, [1, 0.85, 0.55], 2, 0.3); this.every(b, 30, dt, () => this.part({ x: b.x, y: b.y, z, vx: rr(-0.5, 0.5), vy: rr(-0.5, 0.5), vz: rr(0, 1), g: 6, r0: 0.014, life: 0.45, c: [0.4, 0.66, 0.64], a: 0.9 })); return; }
    if (b.look === 'memo') { if (R() < dt * 5) this.part({ x: b.x, y: b.y, z, vx: rr(-0.2, 0.2), vy: rr(-0.2, 0.2), vz: -0.1, g: 0.5, r0: 0.02, life: 0.8, c: [0.8, 0.78, 0.7], a: 0.8, lit: 1 }); this.light(b.x, b.y, z + 0.2, 1.6, [1, 0.95, 0.8], 2, 0.2); return; } // the page itself is a model
    if (b.look === 'steam') { for (let i = 0; i < 4; i++) { const q = i / 4; this.splat(b.x - ux * q * 0.5, b.y - uy * q * 0.5, z, 0.1 + q * 0.06, [0.75, 0.82, 0.8], 0.9 * (1 - q), { noise: 0.5, seed: (t * 2 + q + b._s) % 1, ax: ux * 0.08, ay: uy * 0.08 }); } this.every(b, 38, dt, () => this.part({ x: b.x, y: b.y, z, vx: ux * 1.2 + rr(-0.4, 0.4), vy: uy * 1.2 + rr(-0.4, 0.4), vz: rr(0.1, 0.6), drag: 2, r0: 0.09, r1: 0.32, life: rr(0.3, 0.6), c: [0.42, 0.46, 0.45], a: 0.3, lit: 1, noise: 0.5 })); this.light(b.x, b.y, z + 0.2, 2, [1, 0.9, 0.75], 2.5, 0.5); return; }
    if (b.lob) { this.every(b, 40, dt, () => this.part({ x: b.x, y: b.y, z, r0: 0.03, r1: 0.1, life: 0.5, vz: 0.1, c: [0.16, 0.15, 0.14], a: 0.4, lit: 1, noise: 0.4 })); this.light(b.x, b.y, z, 1.4, [1, 0.4, 0.15], 2, 0.5); return; }
    const tail = (n, len, w, col, a, noise = 0) => { for (let i = 0; i < n; i++) { const q = i / n; this.splat(b.x - ux * len * q, b.y - uy * len * q, z, w * (1 - q * 0.7), col, a * (1 - q) ** 1.5, { ax: ux * len * 0.5 / n, ay: uy * len * 0.5 / n, noise, seed: (b._s + q * 0.7 + t * 1.5) % 1 }); } };
    if (b.look === 'ball') { // lightning that has rolled itself up: it reaches for the floor as it goes
      const p = 0.5 + 0.5 * sin(t * 21 + b._s * 9); this.splat(b.x, b.y, z, 0.3, c, 0.75, { noise: 0.4, seed: (t * 1.7 + b._s) % 1 }); this.splat(b.x, b.y, z, 0.15 + p * 0.03, [0.82, 0.85, 1], 2.6); for (let i = 0; i < 5; i++) { const a = R() * 6.28, q = rr(0.25, 0.55); this.bolt(b.x, b.y, z, b.x + cos(a) * q, b.y + sin(a) * q, i < 2 ? 0.03 : z + rr(-0.3, 0.35), c, 0.011, R() * 99, 0.08, 1.4); }
      this.every(b, 26, dt, () => this.part({ x: b.x, y: b.y, z, vx: rr(-1, 1), vy: rr(-1, 1), vz: rr(-0.4, 1), g: 3, r0: 0.013, life: rr(0.2, 0.5), c: [0.7, 0.8, 1], a: 2 })); this.light(b.x, b.y, z + 0.25, 4.6, c, 17 + p * 5, 1); return;
    }
    const big = b.team === 'p' ? clamp(b.r / (b.look === 'fire' ? 0.22 : 0.2), 1, 2.2) : 1;
    if (b.look === 'fire') { for (let i = 0; i < 6; i++) { const q = i / 6; this.splat(b.x - ux * q * 0.5 * big + sin(t * 31 + i * 9) * 0.03, b.y - uy * q * 0.5, z + sin(t * 23 + i * 7) * 0.035 + q * 0.06, 0.17 * big * (1 - q * 0.6), i < 2 ? [1, 0.55, 0.18] : [1, 0.2, 0.03], 1.7 * (1 - q), { noise: 0.5, seed: (t * 2 + q + b._s) % 1, ax: ux * 0.06, ay: uy * 0.06 }); } this.splat(b.x, b.y, z, 0.07 * big, [1, 0.85, 0.5], 3); this.every(b, 55, dt, () => this.part({ x: b.x - ux * 0.2, y: b.y - uy * 0.2, z, vx: rr(-0.4, 0.4), vy: rr(-0.4, 0.4), vz: rr(0.1, 0.9), r0: 0.02, r1: 0.05, life: rr(0.25, 0.6), c: [1, 0.35, 0.06], a: 1.8, noise: 0.3 })); this.light(b.x, b.y, z + 0.25, 4.2 * (0.6 + 0.4 * big), [1, 0.42, 0.12], 17 * big, 1.1); } else if (b.look === 'ice') { tail(5, 0.6 * big, 0.055 * big, c, 1.6); this.splat(b.x, b.y, z, 0.035 * big, [0.85, 0.97, 1], 4, { ax: ux * 0.16 * big, ay: uy * 0.16 * big }); this.every(b, 40, dt, () => this.part({ x: b.x, y: b.y, z, vx: rr(-0.3, 0.3), vy: rr(-0.3, 0.3), vz: rr(-0.2, 0.2), r0: 0.03, r1: 0.1, life: 0.5, c: [0.4, 0.6, 0.75], a: 0.35, noise: 0.4, lit: 1 })); this.light(b.x, b.y, z + 0.2, 2.8, c, 9); } else if (b.look === 'spark') { for (let i = 0; i < 3; i++) { const a = R() * 6.28; this.bolt(b.x, b.y, z, b.x + cos(a) * 0.24, b.y + sin(a) * 0.24, z + rr(-0.15, 0.2), c, 0.0095, R() * 99, 0.05, 1.2); } this.splat(b.x, b.y, z, 0.075, [0.9, 0.8, 1], 2.4); this.light(b.x, b.y, z + 0.2, 2.8, c, 10); } else if (b.look === 'acid') { for (let i = 0; i < 4; i++) { const q = i / 4; this.splat(b.x - ux * q * 0.3, b.y - uy * q * 0.3, z + sin(t * 17 + i * 3) * 0.03, 0.105 * (1 - q * 0.6), c, 1.1 * (1 - q), { noise: 0.25, seed: (b._s + q) % 1 }); } this.splat(b.x, b.y, z, 0.045, [0.9, 1, 0.55], 2); this.every(b, 26, dt, () => this.part({ x: b.x, y: b.y, z, vx: rr(-0.3, 0.3), vy: rr(-0.3, 0.3), vz: 0, g: 6, r0: 0.018, life: 0.5, c, a: 1.4 })); this.light(b.x, b.y, z + 0.2, 2.5, c, 7); } else { const e = b.look === 'bolt'; tail(e ? 5 : 4, e ? 0.5 : 0.75, e ? 0.042 : 0.02, c, e ? 1.9 : 2.2); this.splat(b.x, b.y, z, e ? 0.028 : 0.0125, [1, 0.96, 0.85], 5, { ax: ux * 0.13, ay: uy * 0.13 }); this.light(b.x, b.y, z + 0.15, 1.9, c, e ? 6 : 3.4, 0.4); }
  }
  /** A fire in an old drum. */
  drum(o, t, dt) {
    this.hot(o.x, o.y, 0.7, 0.3);
    this.every(o, 26, dt, () => { const a = R() * 6.28, d = R() * 0.13; this.part({ x: o.x + cos(a) * d, y: o.y + sin(a) * d, z: 0.58, vx: rr(-0.06, 0.06), vy: rr(-0.06, 0.06), vz: rr(0.7, 1.25), drag: 0.6, r0: rr(0.07, 0.12), r1: 0.02, life: rr(0.3, 0.6), c: [1, rr(0.3, 0.48), 0.06], a: 0.85, noise: 0.45 }); });
    this.every(o.x * 31 + o.y, 4, dt, () => this.part({ x: o.x + rr(-0.1, 0.1), y: o.y + rr(-0.1, 0.1), z: 0.8, vx: rr(-0.1, 0.25), vy: rr(-0.15, 0.1), vz: rr(0.7, 1.5), r0: 0.0105, life: rr(0.9, 1.7), c: [1, 0.45, 0.12], a: 2, fade: 1, wob: 1.4 })); this.splat(o.x, o.y, 0.66, 0.2, [1, 0.42, 0.08], 0.5, { soft: 0.4 });
  }
  /** Ground that always hurts. Spikes are models, so there is only dust to add when they come up. */
  hazard(o, t, dt) {
    if (o.off || o.hush) return;
    if (o.kind === 'fire') { this.area(o._a ||= { x: o.x, y: o.y, r: o.r, t: 1e6, life: 2e6, el: 'heat' }, t, dt); return; }
    if (o.kind === 'gas') { this.area(o._a ||= { x: o.x, y: o.y, r: o.r, t: 1e6, life: 2e6, el: 'toxin' }, t, dt); return; }
    if (o.kind === 'live') { this.live(o, t, dt); return; } if (o.kind === 'steam') { this.steam(o, t, dt); return; }
    if (o.kind === 'shredder' && o._go > 0.1) { const r = o.r; this.every(o, 7 * o._go, dt, () => this.part({ x: o.x + rr(-r, r) * 0.6, y: o.y + rr(-r, r) * 0.6, z: 0.08, vx: rr(-0.3, 0.3), vy: rr(-0.3, 0.3), vz: rr(0.7, 1.7), g: 3, drag: 1, r0: 0.014, life: rr(0.7, 1.2), c: [0.85, 0.83, 0.74], a: 1.1, lit: 1, streak: 0.05 })); return; } // confetti, of a sort
    if (o.kind !== 'ice') return;
    const at = () => { const g = R() * 6.28, q = Math.sqrt(R()) * o.r * 0.95; return [o.x + cos(g) * q, o.y + sin(g) * q]; };
    this.shape(9, o.x, o.y, 0.035, o.r * 1.04, [1, 1, 1], 0.8, 1); this.light(o.x + 0.1, o.y + 0.1, 0.5, o.r * 2 + 0.8, [0.3, 0.68, 1], 4 + sin(t * 1.3 + o.x) * 0.6, 0.8);
    this.every(o, 5 * o.r, dt, () => { const [x, y] = at(); this.part({ x, y, z: 0.05, vx: rr(-0.12, 0.12), vy: rr(-0.12, 0.12), vz: rr(0.03, 0.14), r0: 0.16, r1: 0.42, life: rr(1.6, 2.8), c: [0.32, 0.48, 0.6], a: 0.24, lit: 1, noise: 0.5, fade: 1 }); });
    this.every(o.x + o.y * 91, 9 * o.r, dt, () => { const [x, y] = at(); this.part({ x, y, z: rr(0.02, 0.5), vz: rr(-0.05, 0.12), r0: 0.0105, life: rr(0.7, 1.6), c: [0.55, 0.85, 1], a: 1.8, fade: 1, wob: 0.6 }); });
  }
  /** A cable in the water. It spits, hums louder, then everything around it is live. */
  live(o, t, dt) {
    const k = pulse(o, t), a = o.beat * 6, c = cos(a), n = sin(a), x = o.x + 0.4 * c - 0.15 * n, y = o.y + 0.4 * n + 0.15 * c, z = 0.27, hot = k.out ? 1 : k.warn ? 0.15 + 0.5 * k.rise : 0, B = [0.45, 0.75, 1];
    this.every(o, 3 + hot * 34, dt, () => this.part({ x, y, z, vx: rr(-1.3, 1.3), vy: rr(-1.3, 1.3), vz: rr(0.4, 2.2), g: 8, r0: 0.0105, life: rr(0.25, 0.6), c: [0.7, 0.88, 1], a: 2.6, streak: 0.04, bounce: 1 })); if (R() < 0.05 + hot * 0.5) { const g = R() * 6.28, d = rr(0.12, 0.3); this.bolt(x, y, z, x + cos(g) * d, y + sin(g) * d, rr(0.02, 0.4), B, 0.008, R() * 99, 0.05, 1.1); }
    if (k.warn) { this.shape(5, o.x, o.y, 0.045, o.r, [0.3, 0.72, 1], 0.5 + k.rise * 0.5); this.shape(12, o.x, o.y, 0.04, o.r, B, 0.7 * k.rise, 0.5); } if (k.out) { this.shape(12, o.x, o.y, 0.045, o.r * 1.03, B, 1.5, 1); for (let i = 0; i < 3; i++) { const g = R() * 6.28, d = o.r * rr(0.5, 0.98); this.bolt(x, y, z, o.x + cos(g) * d, o.y + sin(g) * d, 0.04, B, 0.012, R() * 99, 0.11, 1.2); } }
    this.light(x, y, 0.55, 1.6 + hot * 2.6, B, 1.2 + hot * (10 + R() * 5), 0.8);
  }
  /** A vent that breathes: wisps, a hiss, then a column of steam. */
  steam(o, t, dt) {
    const k = pulse(o, t); if (k.out) this.hot(o.x, o.y, 0.5, 0.5); if (k.out && !o._puff) this.puff(o.x, o.y, o.r, 4, 0.2); o._puff = k.out; const S = [0.3, 0.35, 0.345], puff = (r, v, q, life, a) => this.part({ x: o.x + rr(-0.26, 0.26), y: o.y + rr(-0.26, 0.26), z: 0.06, vx: rr(-q, q), vy: rr(-q, q), vz: v * rr(0.75, 1.15), drag: 1.5, r0: r, r1: r * 4, life: life * rr(0.8, 1.2), c: S, a, lit: 1, noise: 0.52 });
    this.every(o, k.out ? 46 : k.warn ? 14 : 2, dt, () => (k.out ? puff(0.12, 4, o.r * 0.8, 0.85, 0.2) : k.warn ? puff(0.05, 1.8, 0.12, 0.55, 0.18) : puff(0.06, 0.45, 0.06, 1.7, 0.1)));
    if (k.warn) this.shape(5, o.x, o.y, 0.045, o.r, [1, 0.72, 0.42], 0.5 + k.rise * 0.5); if (k.out) { this.shape(5, o.x, o.y, 0.045, o.r, [1, 0.8, 0.6], 0.5); this.every(o.x + o.y * 53, 20, dt, () => this.part({ x: o.x + rr(-0.3, 0.3), y: o.y + rr(-0.3, 0.3), z: 0.1, vx: rr(-1, 1), vy: rr(-1, 1), vz: rr(1.5, 3.5), g: 7, r0: 0.013, life: 0.6, c: [0.6, 0.72, 0.7], a: 1, streak: 0.03 })); } this.light(o.x + 0.1, o.y + 0.1, 0.5, 2.2, [1, 0.8, 0.62], k.out ? 3.5 : k.warn ? 2 : 0.6, 0.6);
  }
  area(a, t, dt) {
    if (a.marker) {
      const k = 1 - a.t / a.life, c = lin(a.color); this.shape(1, a.x, a.y, 0.045, a.r, c, 1.1, k); this.light(a.x, a.y, 0.35, a.r * 1.7, c, 3 + k * 6, 0.3);
      if (a.meteor) { const h = a.t * 15.8, x = a.x + h * 0.21, y = a.y - h * 0.21, z = h + 0.2; this.meteors.push([x, y, z]); for (let i = 0; i < 12; i++) { const q = i / 12; this.splat(x + q * 0.45, y - q * 0.45, z + q * 1.9, 0.34 * (1 - q * 0.55), i < 3 ? [1, 0.6, 0.2] : [1, 0.22, 0.03], 1.7 * (1 - q), { noise: 0.55, seed: (t * 2.4 + q) % 1, az: 0.16 }); } this.light(x, y, max(0.6, z * 0.6), 7, [1, 0.42, 0.12], 26, 1); this.every(a, 60, dt, () => this.part({ x, y, z: z + 0.4, vx: rr(-0.5, 0.5), vy: rr(-0.5, 0.5), vz: rr(0, 1), r0: 0.12, r1: 0.4, life: rr(0.6, 1.2), c: [0.06, 0.05, 0.045], a: 0.5, lit: 1, noise: 0.6 })); }
      return;
    }
    if (a.foam) { const f = min(1, a.t); this.shape(3, a.x, a.y, 0.03, a.r, [0.62, 0.7, 0.74], 0.5 * f, f); this.every(a, 5 * f, dt, () => { const g = R() * 6.28, q = Math.sqrt(R()) * a.r; this.part({ x: a.x + cos(g) * q, y: a.y + sin(g) * q, z: 0.12, vz: rr(0.05, 0.2), r0: 0.05, r1: 0.16, life: rr(0.8, 1.6), c: [0.6, 0.68, 0.7], a: 0.3, lit: 1, noise: 0.4, fade: 1 }); }); return; }
    if (a.el === 'cryo') { // ice on the floor: cold mist, and now and then a glint
      const f = min(1, a.t * 1.5) * min(1, (a.life - a.t) * 5 + 0.2), n = a.r * a.r; this.shape(9, a.x, a.y, 0.035, a.r, [1, 1, 1], 0.5 * f, 1); this.light(a.x, a.y, 0.5, a.r * 1.7 + 0.8, [0.3, 0.68, 1], 4 * f, 0.6);
      this.every(a, 1.6 * n * f, dt, () => { const g = R() * 6.28, q = Math.sqrt(R()) * a.r * 0.9; this.part({ x: a.x + cos(g) * q, y: a.y + sin(g) * q, z: 0.08, vx: rr(-0.15, 0.15), vy: rr(-0.15, 0.15), vz: rr(0.02, 0.12), r0: 0.12, r1: 0.34, life: rr(0.9, 1.8), c: [0.45, 0.6, 0.7], a: 0.24, lit: 1, noise: 0.5, fade: 1 }); }); this.every(a.x + a.y * 77, 1.3 * n * f, dt, () => { const g = R() * 6.28, q = Math.sqrt(R()) * a.r * 0.9; this.part({ x: a.x + cos(g) * q, y: a.y + sin(g) * q, z: 0.05, vz: 0.05, r0: 0.014, life: 0.5, c: [0.8, 0.95, 1], a: 2.4, fade: 1 }); }); return;
    }
    if (a.el === 'haven') { // the ground somebody has said they will hold
      const f = min(1, a.t * 1.5) * min(1, (a.life - a.t) * 4 + 0.1), n = a.r * a.r; this.shape(5, a.x, a.y, 0.045, a.r, [1, 0.62, 0.2], (0.5 + 0.12 * sin(t * 2.4)) * f); this.shape(6, a.x, a.y, 0.035, a.r, [1, 0.55, 0.16], 0.13 * f); this.light(a.x, a.y, 0.8, a.r * 1.5 + 1, [1, 0.68, 0.3], 5 * f, 0.15);
      this.every(a, 1.1 * n * f, dt, () => { const g = R() * 6.28, q = (0.75 + 0.25 * R()) * a.r; this.part({ x: a.x + cos(g) * q, y: a.y + sin(g) * q, z: 0.03, vz: rr(0.25, 0.6), r0: 0.013, life: rr(0.8, 1.5), c: [1, 0.66, 0.25], a: 1.5, fade: 1, wob: 0.6 }); }); return;
    }
    const f = min(1, a.t * 2) * min(1, (a.life - a.t) * 5 + 0.2), hot = a.el === 'heat', n = a.r * a.r; this.shape(hot ? 2 : 3, a.x, a.y, 0.035, a.r, hot ? [1, 0.3, 0.05] : [0.34, 0.62, 0.06], hot ? 0.95 : 0.75, f, this.fights && !hot ? 1 : 0);
    const at = () => { const g = R() * 6.28, q = Math.sqrt(R()) * a.r * 0.92; return [a.x + cos(g) * q, a.y + sin(g) * q]; };
    if (hot) { this.folk?.burn(a.x, a.y, a.r * 1.15, dt * 0.5); this.hot(a.x, a.y, 0.35, max(0.35, a.r * 0.75) * f + 0.01); this.every(a, 22 * n * f, dt, () => { const [x, y] = at(); this.part({ x, y, z: 0.03, vx: rr(-0.1, 0.1), vy: rr(-0.1, 0.1), vz: rr(0.7, 1.7), r0: rr(0.07, 0.13), r1: 0.03, up: 0.09, life: rr(0.3, 0.7), c: [1, 0.38, 0.07], c1: [0.8, 0.08, 0.01], a: 1.2, noise: 0.42 }); }); this.every(a.x + a.y * 77, 2.2 * n * f, dt, () => { const [x, y] = at(); this.part({ x, y, z: 0.6, vz: rr(0.5, 1), r0: 0.14, r1: 0.42, life: rr(0.9, 1.6), c: [0.05, 0.045, 0.04], a: 0.32, lit: 1, noise: 0.6 }); }); this.light(a.x + 0.1, a.y + 0.1, 0.6, a.r * 2.5 + 1, [1, 0.36, 0.08], (9 + sin(t * 17 + a.x) * 1.6 + sin(t * 29) * 1.1) * f, 1); } else { this.every(a, 5 * n * f, dt, () => { const [x, y] = at(); this.part({ x, y, z: rr(0.08, 0.35), vx: rr(-0.15, 0.15), vy: rr(-0.15, 0.15), vz: rr(0.03, 0.2), r0: 0.2, r1: 0.45, life: rr(1, 2), c: [0.24, 0.4, 0.05], a: 0.33, lit: 1, noise: 0.52, fade: 1 }); }); this.light(a.x, a.y, 0.5, a.r * 2 + 0.8, [0.45, 0.85, 0.12], (this.fights ? 2.4 : 4.5) * f, 0.9); }
  }

  simulate(dt, time) {
    let j = 0; const P = this.parts;
    for (let i = 0; i < P.length; i++) {
      const p = P[i]; if (p.wait > 0) { p.wait -= dt; P[j++] = p; continue; } p.t += dt; if (p.t >= p.life) continue; P[j++] = p;
      if (p.drag) { const d = Math.exp(-p.drag * dt); p.vx *= d; p.vy *= d; p.vz *= d; } p.vz -= p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.wob) { p.x += sin(time * 1.7 + p.seed * 50) * dt * 0.12 * p.wob; p.y += cos(time * 1.3 + p.seed * 70) * dt * 0.12 * p.wob; }
      if (p.z < 0.02 && p.g) { p.z = 0.02; p.vz *= p.bounce ? -0.35 : 0; p.vx *= 0.6; p.vy *= 0.6; }
      const k = p.t / p.life, r = p.r0 + (p.r1 - p.r0) * (p.lit ? 1 - (1 - k) ** 2 : k), a = p.a * (p.fade ? sin(k * PI) : p.lit ? min(1, k * 9) * (1 - k) ** 1.2 : 1 - k * k), c = p.c1 ? [p.c[0] + (p.c1[0] - p.c[0]) * k, p.c[1] + (p.c1[1] - p.c[1]) * k, p.c[2] + (p.c1[2] - p.c[2]) * k] : p.c, s = p.streak || 0;
      if (p.flat) this.splat(p.x, p.y, p.z, r * 0.42, c, a, { ax: r * 0.7, ay: -r * 0.7, lit: p.lit, noise: p.noise, seed: p.seed, soft: p.soft || 0.4 }); else this.splat(p.x, p.y, p.z, r, c, a, { ax: p.vx * s, ay: p.vy * s, az: p.vz * s + (p.up || 0), lit: p.lit, noise: p.noise, seed: (p.seed + (p.lit ? 0 : p.t * 0.5)) % 1, soft: p.soft || (p.lit ? 0.3 : 0.15) });
    }
    P.length = j;
  }
  begin() { this.n = this.hots.length = 0; this.lights.length = 0; this.ground.length = 0; this.meteors.length = 0; }
  /** Far to near, so smoke layers correctly. */
  sorted() {
    const n = this.n, s = this.sp; if (!this.key || this.key.length < n) { this.key = new Float32Array(6000); this.ord = Array.from({ length: 6000 }, (_, i) => i); this.out = new Float32Array(16 * 6000); }
    const K = this.key, o = this.idx = new Uint32Array(n); for (let i = 0; i < n; i++) { o[i] = i; K[i] = (s[i * 16] + s[i * 16 + 1]) * 0.61237 + s[i * 16 + 2] * 0.5; } o.sort((a, b) => K[a] - K[b]); for (let i = 0; i < n; i++) this.out.set(s.subarray(o[i] * 16, o[i] * 16 + 16), i * 16); return this.out;
  }
}
