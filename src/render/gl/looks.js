// How every skill looks on Ultra. The game labels an effect with the skill it belongs to (`as`), and the look of that name takes the place of
// the plain ring or flash that the other settings draw. A look is told once, when its effect begins: S is the Fights it builds with
// (fights.js), f the effect, c its colour. Nothing in here may look like a warning: those are the round markers in effects.js, and stay as they are.
import { HEAT } from '../../data/hewer.js';
const { sin, cos, max, min, random: R, PI } = Math, TAU = PI * 2, rr = (a, b) => a + R() * (b - a), SCRAP = ['scrap', 'bolts'];
/** What flies about when stone breaks. */
export const STONES = ['rock0', 'rock1', 'rock2'];
const EARTH = [0.2, 0.175, 0.15], VIOLET = [0.5, 0.3, 1], ICE = [0.42, 0.78, 1], WARM = [1, 0.66, 0.3], TEAL = [0.25, 0.85, 1], SLIME = [0.3, 0.46, 0.05];

/** Bits of light that rise round somebody in a coil. */
const rise = (S, x, y, c, n, high = 1.5, r = 0.4) => { for (let i = 0; i < n * S.fx.amount; i++) { const u = R(), a = i * 0.9, v = high * rr(0.9, 1.5); S.fx.part({ x: x + cos(a) * r, y: y + sin(a) * r, z: 0.05 + u * 0.25, vx: -sin(a) * 1.3, vy: cos(a) * 1.3, vz: v, drag: 1.1, r0: rr(0.012, 0.02), life: rr(0.5, 1), c, a: 2.2, streak: 0.03, wait: u * 0.25 }); } };
/** Everything loose near by is drawn to one point. */
const suck = (S, x, y, r, n, c, t = 0.28, z = 0.5) => { for (let i = 0; i < n * S.fx.amount; i++) { const a = R() * TAU, d = r * rr(0.5, 1), h = rr(-0.45, 0.8), k = 1 / t; S.fx.part({ x: x + cos(a) * d, y: y + sin(a) * d, z: max(0.05, z + h), vx: -cos(a) * d * k, vy: -sin(a) * d * k, vz: -h * k, r0: rr(0.012, 0.022), life: t, c, a: 1.9, streak: 0.013, fade: 1 }); } };
/** Tongues of fire that run outwards along the floor and lick upwards. */
const flames = (S, x, y, r, n, o = {}) => { for (let i = 0; i < n * S.fx.amount; i++) { const a = R() * TAU, v = r * rr(1.2, 3.2); S.fx.part({ x: x + cos(a) * 0.1, y: y + sin(a) * 0.1, z: rr(0.05, 0.3), vx: cos(a) * v, vy: sin(a) * v, vz: rr(0.5, 1.7) * (o.up || 1), drag: 3.6, r0: rr(0.05, 0.09), r1: rr(0.12, 0.24) * (o.size || 1), up: 0.06, life: rr(0.25, 0.6), c: [1, rr(0.34, 0.62), rr(0.06, 0.18)], c1: [0.55, 0.05, 0], a: 1.25, noise: rr(0.45, 0.62) }); } };
/** The floor jumps: stones hop up out of it, all the way out to r. */
const hop = (S, x, y, r, n, up = 1) => { for (let i = 0; i < n; i++) { const a = R() * TAU, d = r * Math.sqrt(R()); S.throw(x + cos(a) * d, y + sin(a) * d, 0.02, 1, STONES[i % 3], [0.05, 0.13], { dir: a, spread: 0.6, v: [0.2, 1.2], up: [1.4 * up, 3.1 * up] }); } };
const clap = (S, x, y, r, c, k = 1) => { if (S.beat - (S.clapped ?? -9) < 0.12) k *= 0.5; else S.clapped = S.beat; /* many at once would burn out to white */ S.mark('volt', x, y, 0, r * 1.15, c, k, { life: 0.46, fast: 5 }); S.wave(x, y, r, c, 0.45 * k, 0.32, k); S.arcsRound(x, y, 0.55, Math.round(4 + r * 1.6), r * 0.85, c, { w: 0.013 * k, side: 1 }); S.spray(x, y, 0.4, 8 + r * 3, 'volt', c, { v: [r, r * 2.6], up: [0.4, 3], life: [0.25, 0.6] }); S.flash(x, y, 0.9, r * 2.6, c, 9 + r * 2); };
const slam = (S, x, y, r, k = 1) => { S.mark('crack', x, y, 0, r * 0.98, [1, 0.9, 0.8], 0.8 * k, { life: 2.6, fast: 14, fade: 1.6, dir: 1 }); S.wave(x, y, r * 1.05, WARM, 0.85 * k, 0.36, 1.1 * k); S.dust(x, y, r, 24 * k, EARTH, { up: 1.5 }); hop(S, x, y, r * 0.85, Math.round(13 * k)); S.spray(x, y, 0.1, 12 * k, 'hot', null, { v: [r * 0.8, r * 2.2], up: [1, 4] }); S.flash(x, y, 0.7, r * 2.3, WARM, 13 * k, 0.2); };
/** The path a shot has burned through the air: a thread of light with a coil round it that opens and drifts away. */
const rail = (S, f, c) => {
  const dx = f.x1 - f.x, dy = f.y1 - f.y, d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d, z = 0.53, n = min(150, Math.round(d / 0.075)); S.arc(f.x, f.y, z, f.x1, f.y1, z, c, { life: 0.24, w: 0.02, jag: 0, a: 1.9 }); S.arc(f.x, f.y, z, f.x1, f.y1, z, c, { life: 0.3, w: 0.008, jag: 0.045, a: 1.1 });
  for (let i = 0; i < n; i++) { const q = (i / n) * d, a = q * 11, w = 0.055, X = -uy * cos(a), Y = ux * cos(a), Z = sin(a); S.fx.part({ x: f.x + ux * q + X * w, y: f.y + uy * q + Y * w, z: z + Z * w, vx: X * 0.5 + ux * 0.5, vy: Y * 0.5 + uy * 0.5, vz: Z * 0.5, drag: 2.2, r0: 0.017, r1: 0.007, life: rr(0.32, 0.62), c, a: 1.7 }); }
  for (let q = 0.5; q < d; q += 1.5) { S.flash(f.x + ux * q, f.y + uy * q, 0.7, 2.5, c, 11, 0.24); S.haze(f.x + ux * q, f.y + uy * q, z, 0.24, 0.45); } S.hit(f.x1 - ux * 0.05, f.y1 - uy * 0.05, z, 0.27, 1.15, 2.6); S.spray(f.x1 - ux * 0.1, f.y1 - uy * 0.1, z, 22, 'hot', null, { dir: Math.atan2(-uy, -ux), spread: 1.1, v: [1, 5], up: [0.2, 3.4], life: [0.4, 1.2], lit: 0.5 });
};

/** One pick going into something: a few sparks off dull steel, and more, faster and longer ones the hotter it is. The colour says how hot. */
const nick = (S, f, c, to) => { const x = f.x + cos(f.dir) * f.reach * 0.72, y = f.y + sin(f.dir) * f.reach * 0.72, h = max(0, HEAT.indexOf(f.color)); S.spray(x, y, 0.55, 4 + h * 4, 'hot', c, { dir: f.dir + to, spread: 0.7, v: [1.2, 3.4 + h * 1.7], up: [0.3, 1.8 + h * 0.7], life: [0.2, 0.42 + h * 0.2], lit: 0.4 }); };
export const LOOKS = {
  __proto__: null, // a name can come over the network: only the ones below count
  /** Anything that runs outwards and has no look of its own: what monsters do, and the odds and ends. */
  wave(S, f, c) { S.wave(f.x, f.y, f.r, c, 0.8, 0.4, 0.8); S.dust(f.x, f.y, f.r, 9 + f.r * 4, EARTH); S.flash(f.x, f.y, 0.8, f.r * 1.9, c, 6 + f.r * 2, 0.24); },
  /** Something good: a level, a shrine, a job done. */
  glad(S, f, c) { rise(S, f.x, f.y, c, 40, 1.9, f.r * 0.22); S.wave(f.x, f.y, f.r, c, 0.8, 0.7, 0.35); S.flash(f.x, f.y, 0.9, f.r * 1.5, c, 9, 0.7); },
  blast(S, f, c) { const [r, g, b] = c; if (b > r * 0.9 && b > g) clap(S, f.x, f.y, f.r, c); else if (g > r) { S.dust(f.x, f.y, f.r, 22, SLIME, { a: 0.5, up: 1.4 }); S.spray(f.x, f.y, 0.4, 20, 'slime', c, { v: [1, f.r * 2.2], up: [1, 4] }); S.wave(f.x, f.y, f.r, c, 0.6, 0.34); S.flash(f.x, f.y, 0.7, f.r * 2, c, 10); } else S.blast(f.x, f.y, f.r); },

  // ---------- Marine ----------
  frag(S, f) { S.blast(f.x, f.y, f.r, { sparks: 1.5, smoke: 0.9 }); S.throw(f.x, f.y, 0.25, 7, SCRAP, [0.4, 0.75], { v: [2.5, 6], up: [1.5, 4.5], hot: 1 }); },
  bomb(S, f) { S.blast(f.x, f.y, f.r * 1.05, { sparks: 0.7, smoke: 0.5, bend: 0.6 }); },
  pull(S, f, c) { S.mark('pull', f.x, f.y, 0, f.r, c, 0.9, { life: 0.3, from: 1, to: 0.08, fast: 1.6, fade: 0.4 }); suck(S, f.x, f.y, f.r, 26, [0.72, 0.6, 1], 0.24); S.bend(f.x, f.y, f.r * 0.6, -0.8); S.flash(f.x, f.y, 0.5, f.r, VIOLET, 5, 0.2); },
  rail,
  breaker(S, f) { S.wave(f.x, f.y, f.r * 1.1, WARM, 1, 0.32, 1.2); S.mark('crack', f.x, f.y, 0, f.r * 0.7, [1, 0.9, 0.8], 0.9, { life: 1.8, fast: 14, dir: 1 }); S.spray(f.x, f.y, 0.5, 38, 'hot', null, { v: [2, 8], up: [0.5, 4.5], life: [0.4, 1.2], lit: 0.5 }); S.throw(f.x, f.y, 0.3, 5, STONES, [0.05, 0.11], { v: [1.5, 4], up: [2, 4] }); S.dust(f.x, f.y, f.r, 12, EARTH); S.flash(f.x, f.y, 0.8, 5, WARM, 28, 0.24); },
  strike(S, f) { const x = f.x + cos(f.dir) * f.reach * 0.75, y = f.y + sin(f.dir) * f.reach * 0.75, all = f.arc > 5; S.spray(all ? f.x : x, all ? f.y : y, 0.55, all ? 26 : 18, 'hot', null, { dir: all ? undefined : f.dir, spread: 0.85, v: [2.5, 7], up: [0.4, 3.4], life: [0.35, 0.9], lit: 0.5 }); S.bend(all ? f.x : x, all ? f.y : y, all ? f.reach : 1, 0.45); S.flash(all ? f.x : x, all ? f.y : y, 0.7, all ? 3.6 : 2.8, WARM, 15, 0.16); if (!all) S.wave(x, y, 1.1, WARM, 0.7, 0.26, 0); else S.wave(f.x, f.y, f.reach * 1.15, WARM, 0.8, 0.26, 0); },
  ripple(S, f) { S.wave(f.x, f.y, 0.95, WARM, 0.75, 0.3, 0.35); S.mark('crack', f.x, f.y, 0, 0.62, [1, 0.85, 0.7], 0.7, { life: 1.6, fast: 14, dir: 1 }); hop(S, f.x, f.y, 0.4, 3, 1.05); S.dust(f.x, f.y, 0.7, 5, EARTH, { up: 2 }); S.spray(f.x, f.y, 0.05, 5, 'hot', null, { v: [0.5, 2], up: [2, 5] }); },
  thrust(S, f) { const a = f.to ?? R() * TAU, { fx } = S; for (let i = 0; i < 5; i++) { const b = a + rr(-0.3, 0.3), v = rr(2, 5); fx.part({ x: f.x + cos(a) * 0.25, y: f.y + sin(a) * 0.25, z: (f.z || 14) / 39 + rr(0, 0.3), vx: cos(b) * v, vy: sin(b) * v, vz: rr(-0.4, 0.4), drag: 4, r0: 0.06, r1: 0.2, life: rr(0.16, 0.36), c: [1, rr(0.45, 0.72), rr(0.12, 0.35)], c1: [0.7, 0.07, 0], a: 1.3, noise: 0.5 }); } S.spray(f.x, f.y, 0.3, 2, 'hot', null, { dir: a, spread: 0.8, v: [2, 5], up: [0, 2] }); S.haze(f.x, f.y, 0.4, 0.4, 0.4); if (R() < 0.45) S.mark('ember', f.x, f.y, 0, 0.42, [1, 1, 1], 0.8, { life: 1.1, from: 1 }); S.flash(f.x, f.y, 0.6, 3.4, [1, 0.5, 0.18], 13, 0.12); },
  slam(S, f) { slam(S, f.x, f.y, f.r); },
  after(S, f) { S.wave(f.x, f.y, f.r, WARM, 0.55, 0.42, 0.7); S.dust(f.x, f.y, f.r * 0.95, 20, EARTH, { out: f.r * 0.45, v: 0.6 }); hop(S, f.x, f.y, f.r * 0.95, 12, 0.8); },
  land(S, f) { slam(S, f.x, f.y, f.r, 0.9); flames(S, f.x, f.y, f.r * 0.8, 16); S.mark('ember', f.x, f.y, 0, f.r * 0.6, [1, 1, 1], 1, { life: 1.8, from: 1 }); S.haze(f.x, f.y, 0.4, 0.8, 0.8); },
  /** The floor splits, one step after another. Each step makes the same crack longer. */
  fault(S, f) {
    const a = f.to || 0, q = S.rift, on = q && S.beat - q.at < 0.12 && q.m.t < q.m.life; if (on) { q.at = S.beat; q.len += 0.62; const m = q.m; m.r = q.len / 2 + 0.05; m.x = q.x + cos(a) * m.r; m.y = q.y + sin(a) * m.r; m.t = 0; } else S.rift = { at: S.beat, len: 0.9, x: f.x - cos(a) * 0.4, y: f.y - sin(a) * 0.4, m: S.mark('fault', f.x, f.y, 0, 0.5, [1, 0.8, 0.6], 1, { life: 2.8, from: 1.1, to: 1.1, fade: 1.3, dir: a }) };
    S.spray(f.x, f.y, 0.03, 7, 'hot', null, { v: [0.3, 1.4], up: [2.5, 6], life: [0.5, 1.2], lit: 0.5 }); S.throw(f.x, f.y, 0.02, 2, STONES, [0.06, 0.14], { v: [0.4, 1.8], up: [1.8, 3.8], out: 0.3 }); S.dust(f.x, f.y, 0.75, 4, EARTH, { up: 2.4 }); S.flash(f.x, f.y, 0.4, 2.6, [1, 0.45, 0.14], 11, 0.4); S.haze(f.x, f.y, 0.3, 0.35, 0.9);
  },
  stims(S, f, c) { rise(S, f.x, f.y, c, 34); S.wave(f.x, f.y, 0.9, c, 0.6, 0.5, 0); S.flash(f.x, f.y, 0.9, 2.6, c, 9, 0.5); },
  overdose(S, f) { rise(S, f.x, f.y, [1, 0.8, 0.25], 52, 2.3); S.spray(f.x, f.y, 0.7, 16, 'hot', null, { v: [1, 3], up: [1, 4] }); S.wave(f.x, f.y, 1.3, WARM, 0.8, 0.4, 0.4); S.flash(f.x, f.y, 0.9, 3.4, [1, 0.8, 0.3], 14, 0.5); },
  calm(S, f) { rise(S, f.x, f.y, [0.4, 1, 0.66], 26, 0.8, 0.5); S.flash(f.x, f.y, 0.9, 2.6, [0.4, 1, 0.66], 7, 0.8); },
  rally(S, f) { for (let i = 0; i < 3; i++) S.mark('wave', f.x, f.y, 0, f.r * 1.1, WARM, 0.85 - i * 0.22, { life: 0.5, from: 0.04, to: 0.95, wait: i * 0.11 }); S.bend(f.x, f.y, f.r, 0.9); S.dust(f.x, f.y, f.r * 0.7, 16, EARTH); for (let i = 0; i < 40 * S.fx.amount; i++) { const a = R() * TAU, d = f.r * Math.sqrt(R()); S.fx.part({ x: f.x + cos(a) * d, y: f.y + sin(a) * d, z: 0.03, vz: rr(0.6, 1.8), drag: 0.8, r0: 0.014, life: rr(0.5, 1.1), c: [1, 0.68, 0.26], a: 2, streak: 0.03, wait: (d / f.r) * 0.32 }); } S.flash(f.x, f.y, 1.2, f.r * 1.8, WARM, 16, 0.5); },
  nerve(S, f) { S.mark('wave', f.x, f.y, 0, f.r * 1.05, [1, 0.3, 0.1], 0.8, { life: 0.75, from: 0.05, to: 0.96 }); S.mark('wave', f.x, f.y, 0, f.r * 1.05, [1, 0.22, 0.06], 0.6, { life: 0.75, from: 0.05, to: 0.96, wait: 0.16 }); S.bend(f.x, f.y, f.r, 0.8); S.dust(f.x, f.y, f.r * 0.6, 14, [0.16, 0.12, 0.11]); },
  plates(S, f) { S.throw(f.x, f.y, 0.7, 9, SCRAP, [0.45, 0.8], { v: [3, 6], up: [0.6, 2.6], hot: 0.7 }); S.spray(f.x, f.y, 0.7, 18, 'hot', null, { v: [2, 6], up: [0, 2.6] }); S.wave(f.x, f.y, f.r, [0.75, 0.85, 1], 0.6, 0.28, 0.8); S.flash(f.x, f.y, 0.8, 3, WARM, 11, 0.18); },

  // ---------- Hewer ----------
  /** A pick through the air and into something: a short spray of sparks where the point goes, hotter with every beat (the colour comes from the game). */
  cut(S, f, c) { nick(S, f, c, 0.5); },
  cutB(S, f, c) { nick(S, f, c, -0.5); },
  /** Both picks at once. */
  heavy(S, f, c) { const x = f.x + cos(f.dir) * f.reach * 0.8, y = f.y + sin(f.dir) * f.reach * 0.8, h = max(0, HEAT.indexOf(f.color)); S.spray(x, y, 0.4, 14 + h * 9, 'hot', c, { dir: f.dir, spread: 1, v: [2, 5 + h * 1.6], up: [0.6, 3 + h * 0.7], life: [0.3, 0.65 + h * 0.2], lit: 0.5 }); S.wave(x, y, 0.9, c, 0.6, 0.26, 0.6); S.throw(x, y, 0.1, 4, STONES, [0.05, 0.1], { v: [1.5, 4], up: [1.5, 3.4] }); S.flash(x, y, 0.5, 2.2, c, 9, 0.16); },
  /** The chain itself is a row of real links (renderer.js), so there is nothing to add to it. */
  links() {},

  // ---------- Psion ----------
  ember(S, f) { const k = f.r / 1.1; flames(S, f.x, f.y, 0.5 * k, 9 * k, { up: 1.2 }); S.mark('ember', f.x, f.y, 0, 0.5 * k, [1, 1, 1], 0.95, { life: 1.5, from: 1 }); S.flash(f.x, f.y, 0.6, 2.6 * k, [1, 0.45, 0.14], 15, 0.22); S.wave(f.x, f.y, 0.85 * k, [1, 0.5, 0.2], 0.5, 0.26, 0.3); },
  flame(S, f) { S.blast(f.x, f.y, f.r, { sparks: 0.6, smoke: 0.35 }); },
  ignite(S, f) { const r = f.r * 0.75; flames(S, f.x, f.y, r, 12 + 10 * r, { up: 1.5, size: 1.3 }); S.spray(f.x, f.y, 0.1, 10 * r, 'hot', null, { v: [0.4, 2], up: [1.5, 4.5], life: [0.6, 1.4], g: 5 }); S.mark('ember', f.x, f.y, 0, r * 1.15, [1, 1, 1], 1, { life: 5, from: 1, fade: 0.8 }); S.wave(f.x, f.y, r * 1.1, [1, 0.45, 0.16], 0.7, 0.4, 0.4); S.flash(f.x, f.y, 0.7, r * 2.6, [1, 0.42, 0.12], 14, 0.4); },
  /** A burning rock has come through the ceiling. */
  skyfall(S, f) { const { x, y, r } = f; S.mark('crack', x, y, 0, r * 0.95, [1.3, 1, 0.8], 1.15, { life: 3.4, fast: 16, fade: 1.2, dir: 1 }); S.blast(x, y, r, { up: 1.35, smoke: 1.25, sparks: 1.6, bend: 1.3, scorch: 4 }); S.throw(x, y, 0.35, 12, STONES, [0.08, 0.2], { v: [1.8, 5], up: [2.2, 5.5], hot: 1.5 }); S.wave(x, y, r * 1.8, [1, 0.6, 0.3], 0.7, 0.55, 0); S.dust(x, y, r, 18, EARTH, { up: 1.6, out: 0.6 }); S.haze(x, y, 0.5, 1.4, 1.8); },
  rock(S, f) { const { x, y, r } = f; S.mark('crack', x, y, 0, r * 0.8, [1.2, 1, 0.8], 1, { life: 2.2, fast: 16, dir: 1 }); S.blast(x, y, r, { up: 1.2, smoke: 0.7, sparks: 0.7, bend: 0.9 }); S.throw(x, y, 0.3, 4, STONES, [0.06, 0.13], { v: [1.5, 4], up: [2, 4.5], hot: 1.2 }); },
  chill(S, f) { S.mark('frost', f.x, f.y, 0, 1.5, ICE, 0.9, { life: 1.8, fast: 4, fade: 1.6 }); S.dust(f.x, f.y, 1.1, 14, [0.36, 0.52, 0.62], { a: 0.28 }); S.wave(f.x, f.y, 1.4, ICE, 0.5, 0.3, 0.3); S.flash(f.x, f.y, 0.7, 2.8, ICE, 9, 0.24); },
  /** Ice races out over the floor, and splinters of it stand up behind the edge. */
  nova(S, f) { const { x, y, r } = f, n = Math.round(r * 15); S.mark('frost', x, y, 0, r * 1.12, ICE, 1, { life: 3, from: 0.05, to: 1.02, fast: 11, fade: 1.3 }); for (let i = 0; i < n; i++) { const rim = i % 4, a = ((i + R()) / n) * TAU, d = r * (rim ? rr(0.84, 0.99) : rr(0.35, 0.75)); S.spike(x + cos(a) * d, y + sin(a) * d, rim ? rr(0.65, 1.35) : rr(0.35, 0.6), { dir: a, lean: rim ? rr(0.25, 0.7) : rr(-0.2, 0.4), wait: (d / r) * 0.16, life: rr(0.55, 1) }); } S.dust(x, y, r, 30, [0.38, 0.54, 0.64], { a: 0.26, size: 1.2 }); S.spray(x, y, 0.3, 26, 'ice', ICE, { v: [r, r * 2.2], up: [0.8, 3.4], life: [0.5, 1.1], lit: 0 }); S.wave(x, y, r * 1.05, ICE, 0.6, 0.3, 1); S.flash(x, y, 0.9, r * 1.9, ICE, 15, 0.35); },
  cold(S, f) { const n = Math.round(Math.hypot(f.x1 - f.x, f.y1 - f.y) / 0.1); for (let i = 0; i < min(90, n); i++) { const q = i / n; S.fx.part({ x: f.x + (f.x1 - f.x) * q + rr(-0.05, 0.05), y: f.y + (f.y1 - f.y) * q + rr(-0.05, 0.05), z: 0.5 + rr(-0.06, 0.06), vx: rr(-0.3, 0.3), vy: rr(-0.3, 0.3), vz: rr(-0.5, 0.1), r0: i % 3 ? 0.013 : 0.05, r1: i % 3 ? 0.008 : 0.16, life: rr(0.3, 0.7), c: i % 3 ? [0.7, 0.92, 1] : [0.36, 0.52, 0.62], a: i % 3 ? 2 : 0.3, lit: i % 3 ? 0 : 1, noise: i % 3 ? 0 : 0.5 }); } S.flash((f.x + f.x1) / 2, (f.y + f.y1) / 2, 0.7, 3, ICE, 7, 0.2); },
  barrier(S, f) { suck(S, f.x, f.y, 1.5, 34, [0.72, 0.93, 1], 0.3, 0.6); S.mark('frost', f.x, f.y, 0, 1.05, ICE, 0.95, { life: 2, fast: 5, fade: 1.5, wait: 0.12 }); for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU + rr(-0.2, 0.2); S.spike(f.x + cos(a) * 0.55, f.y + sin(a) * 0.55, rr(0.5, 0.85), { dir: a, lean: rr(0.2, 0.5), wait: 0.12 + R() * 0.08, life: rr(0.5, 0.8) }); } S.flash(f.x, f.y, 0.8, 2.6, ICE, 10, 0.4); },
  gone(S, f) { suck(S, f.x, f.y, 1, 30, [0.8, 0.66, 1], 0.2, 0.6); S.mark('pull', f.x, f.y, 0, 1.3, VIOLET, 0.9, { life: 0.26, from: 1, to: 0.05, fast: 1.5, fade: 0.4 }); for (let i = 0; i < 9; i++) S.fx.part({ x: f.x, y: f.y, z: 0.1 + i * 0.12, vz: 0.15, r0: 0.12, r1: 0.03, life: 0.34 + i * 0.02, c: [0.36, 0.2, 0.85], a: 0.8, noise: 0.45 }); S.bend(f.x, f.y, 1.3, -1.2); S.flash(f.x, f.y, 0.7, 2.6, VIOLET, 11, 0.22); },
  here(S, f) { S.mark('volt', f.x, f.y, 0, 1.15, VIOLET, 1.1, { life: 0.36, fast: 6 }); S.wave(f.x, f.y, 1.2, VIOLET, 0.6, 0.3, 0.9); S.arcsRound(f.x, f.y, 0.6, 5, 0.7, [0.62, 0.42, 1], { w: 0.009 }); S.spray(f.x, f.y, 0.5, 12, 'volt', VIOLET, { v: [1, 3.4], up: [0, 2.4] }); S.flash(f.x, f.y, 0.8, 3, VIOLET, 14, 0.24); },
  clap(S, f, c) { clap(S, f.x, f.y, f.r, c, 1.15); S.dust(f.x, f.y, f.r, 12, [0.15, 0.13, 0.19]); },
  static(S, f, c) { clap(S, f.x, f.y, max(0.9, f.r), c, 0.85); },
  charged(S, f, c) { for (let i = 0; i < 5; i++) { const a = R() * TAU, b = a + rr(0.8, 2.2), r = f.r * 0.7; S.arc(f.x + cos(a) * r, f.y + sin(a) * r, rr(0.1, 0.5), f.x + cos(b) * r, f.y + sin(b) * r, rr(0.3, 0.9), c, { life: rr(0.2, f.life), w: 0.007, jag: 0.07, wait: R() * 0.15 }); } S.flash(f.x, f.y, 0.7, 1.8, c, 5, f.life); },
  chain(S, f, c) { S.arc(f.x, f.y, 0.53, f.x1, f.y1, 0.5, c, { life: 0.26, w: 0.019, jag: 0.17, side: 3, a: 1.6 }); S.spray(f.x1, f.y1, 0.45, 9, 'volt', c, { v: [1, 4], up: [0, 3], life: [0.3, 0.7], lit: 0.5 }); S.mark('volt', f.x1, f.y1, 0, 0.95, c, 0.8, { life: 0.34, fast: 6 }); S.flash(f.x1, f.y1, 0.8, 3, c, 9, 0.2); S.flash((f.x + f.x1) / 2, (f.y + f.y1) / 2, 0.8, 2.8, c, 5, 0.2); },

  // ---------- Engineer ----------
  /** Put together from the feet up: a line of light climbs it, with sparks from the welding. */
  build(S, f) { S.mark('scan', f.x, f.y, 0, 0.85, TEAL, 1, { life: 0.75, fast: 1.2, from: 0, to: 0.72, fade: 0.5 }); for (let i = 0; i < 5; i++) { const a = R() * TAU; S.arc(f.x + cos(a) * 0.45, f.y + sin(a) * 0.45, 0.03, f.x + cos(a) * 0.1, f.y + sin(a) * 0.1, rr(0.2, 0.7), TEAL, { life: 0.12, w: 0.006, jag: 0.04, wait: i * 0.09 }); } S.spray(f.x, f.y, 0.35, 14, 'hot', null, { v: [0.6, 2.4], up: [0.6, 2.8], life: [0.4, 1] }); S.flash(f.x, f.y, 0.7, 2.6, TEAL, 5, 0.6); },
  thud(S, f) { S.wave(f.x, f.y, f.r, WARM, 0.55, 0.32, 0.6); S.dust(f.x, f.y, f.r * 0.85, 14, EARTH, { up: 1.3 }); hop(S, f.x, f.y, f.r * 0.6, 5, 0.7); },
  stamp(S, f) { slam(S, f.x, f.y, f.r, 0.55); },
  cannon(S, f) { S.flash(f.x, f.y, 0.7, 4, WARM, 22, 0.1); S.spray(f.x, f.y, 0.5, 5, 'hot', null, { v: [1, 4], up: [0, 1.5], life: [0.15, 0.4] }); S.fx.part({ x: f.x, y: f.y, z: 0.5, vz: 0.3, r0: 0.08, r1: 0.42, life: 0.8, c: [0.22, 0.21, 0.2], a: 0.4, lit: 1, noise: 0.55 }); },
  shell(S, f) { S.blast(f.x, f.y, f.r, { up: 1.5, sparks: 0.8, dirt: [0.11, 0.095, 0.08] }); S.throw(f.x, f.y, 0.1, 5, STONES, [0.05, 0.12], { v: [0.8, 3], up: [2.4, 5] }); },
  mine(S, f) { S.blast(f.x, f.y, f.r, { up: 2, sparks: 1.2, dirt: [0.13, 0.11, 0.09] }); S.throw(f.x, f.y, 0.1, 6, [...STONES, ...SCRAP], [0.07, 0.15], { v: [0.6, 2.6], up: [3, 6.5], hot: 0.7 }); S.mark('crack', f.x, f.y, 0, f.r * 0.75, [1, 0.9, 0.8], 0.8, { life: 1.8, fast: 16, dir: 1 }); },
  gas(S, f) { S.dust(f.x, f.y, 1.7, 24, SLIME, { a: 0.42, up: 1.6, size: 1.15 }); for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + R(); S.spray(f.x, f.y, 0.15, 6, 'slime', [0.4, 0.75, 0.12], { dir: a, spread: 0.3, v: [1.5, 4], up: [0.6, 2] }); } S.flash(f.x, f.y, 0.5, 2.6, [0.5, 0.9, 0.2], 7, 0.4); },
  overclock(S, f) { rise(S, f.x, f.y, [1, 0.6, 0.18], 16, 1.3, 0.32); S.arcsRound(f.x, f.y, 0.5, 3, 0.45, [1, 0.6, 0.2], { w: 0.007, life: 0.3, high: 1 }); S.haze(f.x, f.y, 0.6, 0.35, 0.9); S.flash(f.x, f.y, 0.7, 2.4, [1, 0.6, 0.2], 10, 0.45); },
  overload(S, f, c) { clap(S, f.x, f.y, f.r, c, 1); S.spray(f.x, f.y, 0.5, 14, 'hot', null, { v: [1, 4], up: [1, 3.6] }); },
  patch(S, f) { rise(S, f.x, f.y, [0.4, 1, 0.66], 18, 1.1, 0.34); S.mark('scan', f.x, f.y, 0, 0.8, [0.3, 1, 0.6], 0.9, { life: 0.6, fast: 1.2, to: 0.72, fade: 0.5 }); S.spray(f.x, f.y, 0.4, 8, 'hot', null, { v: [0.5, 2], up: [0.5, 2.5] }); S.flash(f.x, f.y, 0.7, 2.2, [0.4, 1, 0.66], 8, 0.5); },
  spike(S, f, c) { S.arc(f.x, f.y, (f.z || 16) / 39 + 0.12, f.x1, f.y1, (f.z1 || 16) / 39 + 0.12, c, { life: 0.22, w: 0.013, jag: 0.14, side: 2, a: 1.4 }); S.spray(f.x1, f.y1, 0.45, 5, 'volt', c, { v: [0.8, 3], up: [0, 2.4], life: [0.25, 0.6] }); S.flash(f.x1, f.y1, 0.8, 2.5, c, 10, 0.18); },
  bolt(S, f, c) { S.arc(f.x, f.y, 1.1, f.x1, f.y1, 0.45, c, { life: 0.34, w: 0.03, jag: 0.2, side: 5, a: 1.8 }); clap(S, f.x1, f.y1, 1.2, c, 1.1); },
  fence(S, f, c) { for (const z of [0.25, 0.62]) S.arc(f.x, f.y, z, f.x1, f.y1, z, c, { life: f.life, w: 0.009, jag: 0.1, side: 2, a: 1.05 }); const d = Math.hypot(f.x1 - f.x, f.y1 - f.y); for (let q = 0.5; q < d; q += 1.4) S.flash(f.x + ((f.x1 - f.x) * q) / d, f.y + ((f.y1 - f.y) * q) / d, 0.6, 2.2, c, 5, f.life); },
};
/** These add to what every setting draws. All others replace it. */
export const ADDS = new Set(['strike', 'cut', 'cutB', 'heavy']);
