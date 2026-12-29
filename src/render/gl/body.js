// How the players stand, run, fight, flinch and fall. Everything is worked out here from where somebody was last drawn, so a friend on another computer moves just like you do.
// Lengths are in tiles before SCALE. Local space: x is where they face, y is the main hand's side, z is up.
import { mul, apply, place, bone, joint, lin } from './core.js';
import { handMat, gearLook, variant } from './rig.js';
import { CLASSES } from '../../data/classes.js';

const { sin, cos, PI, abs, max, min, hypot, atan2, sqrt, exp } = Math, TAU = PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), mix = (a, b, t) => a + (b - a) * t, ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t)), m3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
/** The short way round from angle a to angle b. */
const diff = (a, b) => { const q = (b - a) % TAU; return q > PI ? q - TAU : q < -PI ? q + TAU : q; };
const SCALE = 1.06, HIP = 0.5, WAIST = 0.062, SHOULDER = 0.262, NECK = 0.306, THIGH = 0.24, SHIN = 0.215, LEG = 0.452, ARM = 0.175, ANKLE = 0.053;

// ---------- what they wear ----------
/** Per class: [nothing worn, light, heavy] for each part. sh, hip and foot are half the distance between the two. */
const KIT = {
  marine: { sh: 0.188, hip: 0.076, foot: 0.098, hips: ['marHips', 'marHips', 'marHipsA'], chest: ['marChest', 'marChestB', 'marChestC'], head: ['marHead', 'marHelmB', 'marineHelm'], pad: [null, 'marPad', 'marPadB'], arm: ['folkUarm', 'marArm', 'marArm'], fore: ['marFore', 'marForeB', 'marForeC'], thigh: ['marThigh', 'marThighB', 'marThighB'], shin: ['marShin', 'marShinB', 'marShinC'], boot: ['marBoot', 'marBootB', 'marBootB'], pack: [null, 'marPack', 'marPack'] },
  psion: { sh: 0.15, hip: 0.06, foot: 0.075, hips: ['psiHips', 'psiHips', 'psiHips'], chest: ['psiChest', 'psiChestB', 'psiChestC'], head: ['psionHood', 'psiHelmB', 'psiHelmC'], pad: [null, 'psiPad', 'psiPadB'], arm: ['psiArm', 'psiArm', 'psiArm'], fore: ['psiFore', 'psiForeB', 'psiForeC'], thigh: ['psiThigh', 'psiThigh', 'psiThigh'], shin: ['psiShin', 'psiShinB', 'psiShinB'], boot: ['psiBoot', 'psiBootB', 'psiBootB'], pack: [null, null, null] },
  engineer: { sh: 0.17, hip: 0.073, foot: 0.09, hips: ['engiHips', 'engiHips', 'engiHips'], chest: ['engiChest', 'engiChestB', 'engiChestC'], head: ['engiHead', 'engiHelmB', 'engiHelmC'], pad: [null, 'engiPad', 'engiPadB'], arm: ['engiArm', 'engiArm', 'engiArm'], fore: ['engiFore', 'engiForeB', 'engiForeC'], thigh: ['engiThigh', 'engiThigh', 'engiThighB'], shin: ['engiShin', 'engiShin', 'engiShinB'], boot: ['engiBoot', 'engiBoot', 'engiBootB'], pack: ['engiPack', 'engiPack', 'engiPack'] },
};
const GOLD = lin('#d6a040'), GREEN = lin('#4fae6a'), DULL = lin('#7d7468'), PALE = lin('#c9d2dc');
/** A stronger, slightly darker version of a colour: under a warm lamp a pale one looks like bare metal. */
const rich = (c) => { const l = c[0] * 0.3 + c[1] * 0.55 + c[2] * 0.15; return c.map((v) => max(0.004, l + (v - l) * 1.5) * 0.95); };
const grade = (it) => (it ? (+it.base.slice(-1) > 2 ? 2 : 1) : 0);
/** Your class colour, worn down on cheap gear, deep on good gear and pale on the best. Uniques and Protocols turn it gold, sets green. */
function dye(it, c, glow) {
  if (!it) return { tint: c.map((v) => v * 0.72), glow }; const t = +it.base.slice(-1), gold = it.rarity === 'unique' || it.protocol, set = it.rarity === 'set', base = t === 1 ? m3(c, DULL, 0.16) : t === 2 ? c.map((v) => v * 1.12) : t === 3 ? c.map((v) => v * 0.78) : m3(c, PALE, 0.34);
  return { tint: gold ? m3(base, GOLD, 0.72) : set ? m3(base, GREEN, 0.6) : base, glow: gold ? lin('#ffcf5a') : set ? lin('#7dffa0') : glow };
}

// ---------- set pieces ----------
// Keys: t is the time, with the blow or the shot always landing at 0.4. z sinks the hips, x and yy move them, py and cy turn hips and chest, cp and cr tip the chest, hp and hy turn the head, j lifts them off the ground, kn kneels.
// h is the main hand, d where its weapon points and o the other hand, from between the shoulders and turning with the chest. A key keeps what it does not mention. e: i speeds up into it, o slows down into it.
const keys = (...l) => { let was = { z: 0, x: 0, yy: 0, py: 0, cy: 0, cp: 0, cr: 0, hp: 0, hy: 0, j: 0, kn: 0, h: [0.12, 0.17, -0.14], d: [0.5, 0, 0.85], o: [0.12, -0.17, -0.18] }; return l.map((k) => (was = { ...was, e: '', ...k })); };
const MOVES = {
  slash: keys({ t: 0, cy: 0.2, h: [0.1, 0.2, -0.02], d: [0.1, 0.35, 0.93], o: [0.16, -0.14, -0.14] }, { t: 0.27, cy: 0.78, py: 0.34, cp: -0.08, z: 0.02, x: -0.02, h: [-0.06, 0.27, 0.1], d: [-0.6, 0.5, 0.62], o: [0.22, -0.1, -0.08] }, { t: 0.42, e: 'i', cy: -0.12, py: 0.02, cp: 0.2, z: 0.05, x: 0.06, h: [0.32, 0.05, -0.05], d: [0.97, -0.2, 0.02], o: [0.04, -0.24, -0.12] }, { t: 0.56, e: 'o', cy: -0.72, py: -0.26, cp: 0.24, z: 0.055, x: 0.07, h: [0.19, -0.13, -0.17], d: [0.2, -0.95, -0.28], o: [-0.08, -0.26, -0.08] }, { t: 0.8, cy: -0.6, cp: 0.18, z: 0.04 }, { t: 1, cy: -0.2, py: 0, cp: 0.05, z: 0.01, x: 0, h: [0.14, 0.02, -0.14], d: [0.2, -0.7, 0.6], o: [0.05, -0.22, -0.18] }),
  back: keys({ t: 0, cy: -0.4, h: [0.14, -0.06, -0.12], d: [0.1, -0.85, 0.4], o: [0.02, -0.24, -0.16] }, { t: 0.27, cy: -0.82, py: -0.3, cp: 0.06, z: 0.03, h: [0.08, -0.14, 0.01], d: [-0.55, -0.7, 0.45], o: [-0.05, -0.25, -0.2] }, { t: 0.42, e: 'i', cy: 0.04, py: 0, cp: 0.08, z: 0.04, x: 0.06, h: [0.32, 0.09, -0.03], d: [0.96, 0.2, 0.08], o: [0.1, -0.2, -0.16] }, { t: 0.56, e: 'o', cy: 0.68, py: 0.24, cp: 0, z: 0.03, x: 0.05, h: [0.15, 0.3, 0.05], d: [0.0, 0.92, 0.45], o: [0.18, -0.13, -0.18] }, { t: 0.8, cy: 0.56 }, { t: 1, cy: 0.2, py: 0, z: 0.01, x: 0, h: [0.1, 0.22, -0.06], d: [0.1, 0.4, 0.9], o: [0.14, -0.16, -0.16] }),
  chop: keys({ t: 0, cy: 0.15, h: [0.1, 0.16, 0.02], d: [0, 0.1, 1], o: [0.16, -0.14, -0.1] }, { t: 0.27, cy: 0.42, py: 0.16, cp: -0.3, z: -0.01, x: -0.03, hp: 0.12, h: [-0.03, 0.14, 0.24], d: [-0.72, 0.08, 0.68], o: [0.22, -0.14, 0.02] }, { t: 0.42, e: 'i', cy: -0.22, py: -0.05, cp: 0.42, z: 0.085, x: 0.09, hp: -0.16, h: [0.31, 0.06, -0.12], d: [0.93, -0.06, -0.34], o: [-0.02, -0.26, -0.06] }, { t: 0.58, e: 'o', cy: -0.32, cp: 0.52, z: 0.1, h: [0.24, 0.03, -0.24], d: [0.62, -0.08, -0.78] }, { t: 0.8 }, { t: 1, cy: 0, py: 0, cp: 0.08, z: 0.02, x: 0, hp: 0, h: [0.14, 0.12, -0.12], d: [0.5, 0, 0.85], o: [0.1, -0.2, -0.16] }),
  sweep: keys({ t: 0, cy: 0.3, h: [0.12, 0.12, -0.12], d: [0.1, 0.5, 0.8] }, { t: 0.28, cy: 1.0, py: 0.42, cp: 0.05, z: 0.05, x: -0.03, h: [0.06, 0.2, -0.06], d: [-0.5, 0.85, 0.2] }, { t: 0.42, e: 'i', cy: 0.0, py: 0.05, cp: 0.2, z: 0.08, x: 0.07, h: [0.24, 0.06, -0.14], d: [0.98, 0.1, -0.06] }, { t: 0.58, e: 'o', cy: -0.85, py: -0.34, cp: 0.22, z: 0.07, h: [0.16, -0.06, -0.12], d: [0.15, -0.98, 0.1] }, { t: 0.8, cy: -0.75 }, { t: 1, cy: -0.1, py: 0, cp: 0.05, z: 0.02, x: 0, h: [0.12, 0.05, -0.14], d: [0.25, -0.4, 0.88] }),
  smash: keys({ t: 0, cy: 0.1, h: [0.12, 0.1, -0.06], d: [0, 0, 1] }, { t: 0.28, cy: 0.35, py: 0.12, cp: -0.34, z: -0.012, x: -0.04, hp: 0.14, h: [-0.02, 0.09, 0.22], d: [-0.85, 0.1, 0.5] }, { t: 0.42, e: 'i', cy: -0.08, py: 0, cp: 0.52, z: 0.12, x: 0.09, hp: -0.2, h: [0.26, 0.05, -0.14], d: [0.92, 0, -0.38] }, { t: 0.6, e: 'o', cp: 0.6, z: 0.14, h: [0.22, 0.05, -0.2], d: [0.8, 0, -0.6] }, { t: 0.82 }, { t: 1, cp: 0.08, z: 0.02, x: 0, hp: 0, h: [0.12, 0.1, -0.14], d: [0.35, -0.2, 0.9] }),
  slam: keys({ t: 0, z: 0.03 }, { t: 0.12, z: 0.12, cp: 0.3, h: [0.12, 0.14, -0.22], d: [0.6, 0, -0.5], o: [0.1, -0.16, -0.24] }, { t: 0.3, e: 'o', z: -0.02, j: 0.2, cp: -0.34, hp: 0.2, h: [-0.02, 0.09, 0.26], d: [-0.75, 0, 0.66], o: [0, -0.08, 0.24] }, { t: 0.42, e: 'i', z: 0.17, j: 0, x: 0.03, cp: 0.62, hp: -0.24, h: [0.24, 0.05, -0.2], d: [0.72, 0, -0.7], o: [0.2, -0.05, -0.2] }, { t: 0.76 }, { t: 1, z: 0.02, x: 0, cp: 0.06, hp: 0, h: [0.12, 0.14, -0.14], d: [0.5, 0, 0.85], o: [0.12, -0.16, -0.18] }),
  flick: keys({ t: 0, cy: 0.1, h: [0.1, 0.17, -0.06], d: [0.4, 0, 0.9] }, { t: 0.22, cy: 0.48, py: 0.12, cp: -0.05, h: [0.0, 0.2, 0.03], d: [0.1, 0.1, 1], o: [0.16, -0.14, -0.12] }, { t: 0.42, e: 'i', cy: -0.34, py: -0.08, cp: 0.13, x: 0.035, h: [0.34, 0.05, -0.02], d: [0.95, 0, 0.32], o: [-0.04, -0.23, -0.16] }, { t: 0.62, cy: -0.28 }, { t: 1, cy: 0, py: 0, cp: 0, x: 0, h: [0.17, 0.14, -0.12], d: [0.6, 0, 0.8], o: [0.12, -0.17, -0.16] }),
  thrust: keys({ t: 0 }, { t: 0.24, cy: 0.55, py: 0.2, cp: -0.1, z: 0.035, x: -0.03, h: [-0.03, 0.2, -0.03], d: [0.5, 0, 0.87], o: [0.04, 0.05, -0.07] }, { t: 0.42, e: 'i', cy: -0.06, py: 0, cp: 0.2, z: 0.05, x: 0.075, h: [0.34, 0.06, 0.0], d: [0.95, 0, 0.3], o: [0.33, -0.07, -0.01] }, { t: 0.66 }, { t: 1, cp: 0.02, z: 0, x: 0, h: [0.17, 0.14, -0.12], d: [0.6, 0, 0.8], o: [0.13, -0.16, -0.15] }),
  fan: keys({ t: 0 }, { t: 0.24, cy: -0.6, py: -0.2, z: 0.03, h: [0.12, -0.1, -0.02], d: [0.2, -0.6, 0.8], o: [-0.02, -0.22, -0.14] }, { t: 0.42, e: 'i', cy: 0.12, z: 0.03, cp: 0.08, x: 0.03, h: [0.33, 0.08, 0.01], d: [0.95, 0.1, 0.3] }, { t: 0.58, e: 'o', cy: 0.62, py: 0.2, h: [0.2, 0.28, 0.03], d: [0.3, 0.8, 0.5], o: [0.06, -0.22, -0.1] }, { t: 1, cy: 0, py: 0, cp: 0, z: 0, x: 0, h: [0.17, 0.14, -0.12], d: [0.6, 0, 0.8], o: [0.12, -0.17, -0.16] }),
  call: keys({ t: 0 }, { t: 0.32, e: 'o', cp: -0.24, z: -0.012, hp: -0.34, h: [0.08, 0.15, 0.3], d: [0.15, 0, 1], o: [0.08, -0.15, 0.29] }, { t: 0.46, e: 'i', cp: 0.34, z: 0.08, hp: 0.05, h: [0.28, 0.1, -0.1], d: [0.9, 0, 0.1], o: [0.28, -0.1, -0.1] }, { t: 0.66 }, { t: 1, cp: 0, z: 0, hp: 0, h: [0.17, 0.14, -0.12], d: [0.6, 0, 0.8], o: [0.12, -0.17, -0.16] }),
  nova: keys({ t: 0 }, { t: 0.27, cp: 0.38, z: 0.12, hp: 0.2, h: [0.13, -0.05, -0.13], d: [0, -0.5, 0.9], o: [0.12, 0.05, -0.16] }, { t: 0.43, e: 'i', cp: -0.26, z: -0.012, hp: -0.26, h: [0.06, 0.33, 0.04], d: [0.1, 0.95, 0.4], o: [0.06, -0.33, 0.04] }, { t: 0.7 }, { t: 1, cp: 0, hp: 0, z: 0, h: [0.17, 0.14, -0.12], d: [0.6, 0, 0.8], o: [0.12, -0.17, -0.16] }),
  guard: keys({ t: 0 }, { t: 0.28, cp: 0.2, z: 0.07, h: [0.11, 0.07, -0.18], d: [0.2, 0, 1], o: [0.11, -0.07, -0.16] }, { t: 0.42, e: 'o', cp: -0.06, z: 0.03, h: [0.25, 0.15, 0.06], d: [0.2, 0.1, 1], o: [0.25, -0.15, 0.06] }, { t: 0.7, h: [0.24, 0.2, 0.0], o: [0.24, -0.2, 0.0] }, { t: 1, cp: 0, z: 0, h: [0.17, 0.14, -0.12], d: [0.6, 0, 0.8], o: [0.12, -0.17, -0.16] }),
  lob: keys({ t: 0, h: [0.1, 0.17, -0.18], d: [0.8, 0.1, -0.5] }, { t: 0.25, cy: -0.72, py: -0.24, cp: -0.14, z: 0.03, x: -0.03, o: [-0.13, -0.24, 0.12], h: [0.16, 0.13, -0.16] }, { t: 0.42, e: 'i', cy: 0.46, py: 0.1, cp: 0.26, z: 0.03, x: 0.07, o: [0.31, -0.1, 0.05], h: [0.04, 0.22, -0.18] }, { t: 0.58, e: 'o', cy: 0.6, cp: 0.3, o: [0.24, 0.04, -0.14] }, { t: 1, cy: 0, py: 0, cp: 0, z: 0, x: 0, h: [0.1, 0.15, -0.18], o: [0.12, -0.17, -0.18] }),
  toss: keys({ t: 0, h: [0.08, 0.18, -0.2], d: [0.8, 0.1, -0.5] }, { t: 0.25, cp: 0.34, z: 0.1, hp: 0, o: [0.14, -0.1, -0.27] }, { t: 0.42, e: 'i', cp: -0.2, z: -0.012, hp: -0.36, o: [0.17, -0.12, 0.28] }, { t: 0.7 }, { t: 1, cp: 0, z: 0, hp: 0, o: [0.12, -0.17, -0.18] }),
  jab: keys({ t: 0, h: [0.06, 0.2, -0.2], d: [0.7, 0.3, -0.6] }, { t: 0.25, cp: -0.06, hp: 0.2, o: [0.16, -0.26, 0.02] }, { t: 0.4, e: 'i', cp: 0.24, z: 0.04, hp: 0.3, o: [0.1, -0.07, -0.2] }, { t: 0.55 }, { t: 0.72, e: 'o', cp: -0.24, z: 0, hp: -0.36, o: [-0.04, -0.3, -0.08], h: [-0.02, 0.29, -0.12] }, { t: 1, cp: 0, hp: 0, o: [0.12, -0.18, -0.18], h: [0.1, 0.16, -0.16] }),
  shout: keys({ t: 0 }, { t: 0.24, cp: 0.3, z: 0.08, hp: 0.2, h: [0.14, 0.1, -0.2], d: [0.5, 0, 0.8], o: [0.14, -0.1, -0.2] }, { t: 0.42, e: 'o', cp: -0.24, z: 0.0, hp: -0.36, h: [0.04, 0.3, 0.17], d: [0, 0.3, 1], o: [0.04, -0.3, 0.17] }, { t: 0.75 }, { t: 1, cp: 0, hp: 0, h: [0.12, 0.16, -0.14], d: [0.5, 0, 0.8], o: [0.12, -0.17, -0.18] }),
  tuck: keys({ t: 0 }, { t: 0.4, e: 'o', cp: 0.42, z: 0.13, hp: 0.2, h: [0.09, 0.05, -0.1], d: [0.2, -0.5, 0.8], o: [0.09, -0.05, -0.12] }, { t: 0.62, e: 'o', cp: -0.1, z: 0, hp: 0, h: [0.12, 0.25, 0.0], d: [0.4, 0.5, 0.8], o: [0.12, -0.25, 0.0] }, { t: 1, cp: 0, h: [0.17, 0.14, -0.12], d: [0.6, 0, 0.8], o: [0.12, -0.17, -0.16] }),
  brace: keys({ t: 0 }, { t: 0.34, z: 0.075, cp: 0.16, x: 0.02 }, { t: 0.75 }, { t: 1, z: 0, cp: 0, x: 0 }),
  type: keys({ t: 0 }, { t: 0.2, cp: 0.12, hp: 0.34, hy: -0.2, h: [0.2, 0.0, -0.14], d: [0.3, -0.8, -0.2], o: [0.2, -0.05, -0.15] }, { t: 0.36, h: [0.18, -0.02, -0.13] }, { t: 0.44, e: 'o', cp: -0.16, hp: -0.2, hy: 0, h: [0.12, 0.2, 0.26], d: [0.2, 0.1, 1], o: [0.1, -0.22, -0.1] }, { t: 0.72 }, { t: 1, cp: 0, hp: 0, h: [0.12, 0.17, -0.14], d: [0.5, 0, 0.85], o: [0.12, -0.17, -0.18] }),
  kneel: keys({ t: 0, kn: 1, z: 0.15, cp: 0.5, hp: 0.1, h: [0.2, 0.09, -0.2], d: [0.8, -0.1, -0.5], o: [0.22, -0.08, -0.26] }, { t: 1 }),
  dash: keys({ t: 0, cp: 0.72, z: 0.1, hp: -0.4, cy: 0.35, h: [-0.12, 0.22, -0.08], d: [-0.5, 0.4, 0.6], o: [0.24, -0.02, -0.06] }, { t: 1 }),
};
/** The gestures of the ring. The main hand stays where it was, with whatever is in it, unless a piece says own. */
export const GESTURES = {
  wave: keys({ t: 0 }, { t: 0.14, e: 'o', cr: 0.05, hy: -0.12, hp: -0.06, o: [0.06, -0.2, 0.24] }, ...[0.26, 0.38, 0.5, 0.62, 0.74].map((t, i) => ({ t, cr: i % 2 ? 0.04 : 0.08, o: i % 2 ? [0.06, -0.17, 0.27] : [0.05, -0.35, 0.21] })), { t: 1, cr: 0, hy: 0, hp: 0, o: [0.04, -0.2, -0.26] }),
  thumbs: keys({ t: 0 }, { t: 0.2, e: 'o', cp: 0.04, cy: 0.1, o: [0.1, -0.15, -0.14] }, { t: 0.36, e: 'i', cp: 0.08, cy: 0.22, hp: 0.14, o: [0.31, -0.14, 0.03] }, { t: 0.5, hp: -0.06, o: [0.29, -0.14, 0] }, { t: 0.62, hp: 0.12, o: [0.31, -0.14, 0.04] }, { t: 0.78, hp: 0 }, { t: 1, cp: 0, cy: 0, hp: 0, o: [0.04, -0.2, -0.26] }),
  here: keys({ t: 0 }, ...[0.12, 0.3, 0.48, 0.66].map((t, i) => (i % 2 ? { t, e: 'i', cy: 0.12, cp: 0.08, o: [0.05, -0.12, 0.05] } : { t, e: 'o', cy: 0.28, cp: -0.06, hp: -0.1, o: [0.16, -0.24, 0.27] })), { t: 0.82, e: 'o', cy: 0.28, o: [0.16, -0.24, 0.27] }, { t: 1, cy: 0, cp: 0, hp: 0, o: [0.04, -0.2, -0.26] }),
  help: keys({ t: 0, own: 1 }, ...[0.1, 0.24, 0.38, 0.52, 0.66, 0.8].map((t, i) => (i % 2 ? { t, z: 0.03, j: 0, h: [0.05, 0.13, 0.3], d: [0, -0.3, 1], o: [0.05, -0.13, 0.3] } : { t, z: 0, j: 0.045, cp: -0.08, hp: -0.2, h: [0.03, 0.33, 0.2], d: [0, 0.6, 0.8], o: [0.03, -0.33, 0.2] })), { t: 1, z: 0, j: 0, cp: 0, hp: 0, h: [0.12, 0.17, -0.14], d: [0.5, 0, 0.85], o: [0.04, -0.2, -0.26] }),
  bow: keys({ t: 0, own: 1 }, { t: 0.2, e: 'o', cp: -0.08, hp: -0.1, h: [0.1, 0.3, 0.05], d: [0.5, 0.6, 0.5], o: [0.18, -0.12, -0.08] }, { t: 0.42, cp: 0.92, x: -0.05, z: 0.02, hp: 0.34, h: [-0.1, 0.32, -0.02], d: [-0.5, 0.8, 0.1], o: [0.13, 0.05, -0.16] }, { t: 0.66 }, { t: 0.88, cp: 0, x: 0, z: 0, hp: 0, h: [0.12, 0.2, -0.14], d: [0.5, 0, 0.85], o: [0.1, -0.16, -0.2] }, { t: 1 }),
  laugh: keys({ t: 0 }, { t: 0.12, e: 'o', cp: -0.2, hp: -0.3, o: [0.13, -0.02, -0.22] }, ...[0.22, 0.32, 0.42, 0.52, 0.62, 0.72, 0.82].map((t, i) => ({ t, z: i % 2 ? 0 : 0.028, cp: i % 2 ? -0.22 : -0.07 + i * 0.03, hp: i % 2 ? -0.32 : -0.16, cr: i % 2 ? 0.03 : -0.03 })), { t: 1, z: 0, cp: 0, hp: 0, cr: 0, o: [0.04, -0.2, -0.26] }),
  clap: keys({ t: 0, own: 1, h: [0.16, 0.16, -0.08], d: [0.25, 0.15, 1], o: [0.16, -0.2, -0.08] }, ...[0.14, 0.24, 0.38, 0.48, 0.62, 0.72].map((t, i) => (i % 2 ? { t, hp: 0.06, o: [0.17, -0.25, -0.04] } : { t, e: 'i', hp: 0.14, h: [0.2, 0.08, -0.06], o: [0.2, 0.025, -0.06] })), { t: 0.86, hp: 0.05 }, { t: 1, hp: 0, h: [0.12, 0.17, -0.14], d: [0.5, 0, 0.85], o: [0.04, -0.2, -0.26] }),
  taunt_marine: keys({ t: 0, own: 1 }, { t: 0.16, e: 'o', cp: -0.16, z: 0.02, hp: -0.12, h: [0.02, 0.36, -0.06], d: [0.3, 0.8, 0.4], o: [0.02, -0.36, -0.06] }, { t: 0.34 }, ...[0.44, 0.52, 0.6, 0.68].map((t, i) => (i % 2 ? { t, cp: -0.12, o: [0.22, -0.1, -0.04] } : { t, e: 'i', cp: 0.02, o: [0.125, 0.04, -0.07] })), { t: 0.82, cp: -0.14, o: [0.24, -0.22, 0] }, { t: 1, cp: 0, z: 0, hp: 0, h: [0.12, 0.17, -0.14], d: [0.5, 0, 0.85], o: [0.04, -0.2, -0.26] }),
  taunt_psion: keys({ t: 0, own: 1 }, { t: 0.3, e: 'o', j: 0.17, cp: -0.14, hp: 0.16, h: [0.1, 0.32, -0.08], d: [0.2, 0.3, 1], o: [0.1, -0.32, -0.08] }, { t: 0.5, j: 0.2, hp: 0.2, cr: 0.05 }, { t: 0.7, j: 0.16, cr: -0.05, o: [0.3, -0.12, -0.02] }, { t: 0.84, e: 'i', j: 0, z: 0.05, cp: 0.05, cr: 0 }, { t: 1, z: 0, cp: 0, hp: 0, h: [0.12, 0.17, -0.14], d: [0.5, 0, 0.85], o: [0.04, -0.2, -0.26] }),
  taunt_engineer: keys({ t: 0 }, { t: 0.12, e: 'o', hy: 0.5, hp: 0.2, cy: 0.1, o: [0.13, 0.13, 0.06] }, ...[0.2, 0.28, 0.36, 0.44, 0.52].map((t, i) => ({ t, o: i % 2 ? [0.12, 0.13, 0.07] : [0.18, 0.2, 0.0] })), { t: 0.66, e: 'o', hy: 0, hp: -0.12, cp: -0.08, cr: 0.08, o: [0.18, -0.3, -0.04] }, { t: 0.84 }, { t: 1, cp: 0, cr: 0, cy: 0, hp: 0, o: [0.04, -0.2, -0.26] }),
};
/** Which set piece goes with a skill. Plain attacks take turns, so nobody swings the same way twice running. */
const SKILL = { rail: 'brace', slam: 'slam', grenade: 'lob', gas: 'lob', drone: 'toss', stims: 'jab', rally: 'shout', overclock: 'type', repair: 'type', immolate: 'nova', flare: 'call', shard: 'fan', nova: 'nova', barrier: 'guard', blink: 'tuck', ember: 'thrust', spark: 'flick', chain: 'thrust', walker: 'kneel', turret: 'kneel', flamer: 'kneel', pylon: 'kneel', mine: 'kneel', fix: 'kneel' };
const SWINGS = { hammer: ['sweep', 'smash'], strike: ['chop', 'smash'], any: ['slash', 'back', 'slash', 'chop'] }, GUNS = { rifle: 1, shotgun: 1, pistol: 1 }, KICK = { rifle: 1.15, shotgun: 2.3, pistol: 1.4 };
function moveFor(b, act, wt) {
  const s = SKILL[act.id]; if (s && !(act.look === 'swing' && s !== 'slam')) return s; if (act.look === 'swing') { const l = wt === 'hammer' ? SWINGS.hammer : SWINGS.any; return act.id === 'strike' ? SWINGS.strike[wt === 'hammer' ? 1 : 0] : l[b.turnNo % l.length]; }
  return act.look === 'shoot' ? (GUNS[wt] ? null : 'flick') : GUNS[wt] ? 'lob' : 'thrust';
}
const NUM = ['z', 'x', 'yy', 'py', 'cy', 'cp', 'cr', 'hp', 'hy', 'j', 'kn'], VEC = ['h', 'd', 'o'];
function sample(l, t) {
  let i = 0; while (i < l.length - 2 && t > l[i + 1].t) i++; const a = l[i], c = l[i + 1], u = clamp((t - a.t) / (c.t - a.t), 0, 1), k = c.e === 'i' ? u * u : c.e === 'o' ? 1 - (1 - u) * (1 - u) : ease(u), q = {};
  for (const n of NUM) q[n] = mix(a[n], c[n], k); for (const n of VEC) q[n] = m3(a[n], c[n], k); return q;
}

// ---------- the body from one frame to the next ----------
/** A weight on a spring: x is how far out it is, v how fast it moves. */
const spring = (s, to, k, c, dt) => { for (let n = dt > 0.02 ? 3 : 2, h = dt / n; n--;) { s.v += ((to - s.x) * k - s.v * c) * h; s.x += s.v * h; } return s.x; }, rest = (x = 0) => ({ x, v: 0 });
const bodies = new WeakMap();
const fresh = () => ({ time: -1, vx: 0, vy: 0, v: 0, mv: 0, ph: 0, rel: 0, hip: 0, back: false, on: false, f: [{ t: 1 }, { t: 1 }], leanF: rest(), leanS: rest(), kick: rest(), hitF: rest(), hitS: rest(), sagZ: rest(), aim: 0, hot: 0, idle: 0, dead: 0, turnNo: 0, act: null, q: null, tails: null, whip: [rest(), rest()], boom: null, go: 1, spin: 0, motes: 0, was: {} });
/** One foot of a run, along the way they are going: on the ground it moves back just as fast as the body moves on, so it never slides. Returns how far ahead it is, how high, how far it is tipped, and whether it is down. */
function footfall(ph, S, D, lift, run) {
  let u = (ph / TAU) % 1; if (u < 0) u += 1; const A = (D * S) / 2, off = -0.035 * run;
  if (u < D) { const t = u / D; return [A * (1 - 2 * t) + off, 0, t > 0.55 ? ((t - 0.55) / 0.45) ** 2 * 0.72 : t < 0.2 ? -(0.2 - t) * 1.7 : 0, true]; }
  const v = (u - D) / (1 - D); return [mix(-A, A, ease(v)) + off + sin(PI * v) * 0.03 * run, lift * sin(PI * v ** 0.86) ** 0.9, mix(0.72 + 0.5 * run * sin(PI * min(1, v * 1.6)), -0.34, ease(min(1, v * 1.12))), false];
}
/** Moves the body on: how fast it goes, where each foot is, and everything that swings behind. */
function live(b, p, time, K, gun) {
  const X = p.x || 0, Y = p.y || 0, first = b.time < 0; let dt = clamp(time - b.time, 0, 0.05); b.time = time; if (first) dt = 0; b.dt = dt;
  let dx = X - (b.x ?? X), dy = Y - (b.y ?? Y); const jump = first || hypot(dx, dy) > 1.4; if (p.x === undefined) { const d = clamp(((p.walk || 0) - (b.walk ?? p.walk ?? 0)) / 3.4, -0.2, 0.2); dx = d * cos(p.face); dy = d * sin(p.face); } b.walk = p.walk || 0; b.x = X; b.y = Y;
  if (jump) { Object.assign(b, { vx: 0, vy: 0, v: 0, mv: 0, on: false, face: p.face, dead: 0, q: null, tails: null, boom: null }); dx = dy = 0; }
  const turn = diff(b.face, p.face); b.face += turn * (p.dead ? 0 : 1 - exp(-dt * 24)); b.lag = turn; const w = dt > 0 ? clamp((turn * (1 - exp(-dt * 24))) / dt, -9, 9) : 0; b.spin = mix(b.spin, w, min(1, dt * 12));
  if (dt > 0) { const k = 1 - exp(-dt * 18), ox = b.vx, oy = b.vy; b.vx = mix(b.vx, dx / dt, k); b.vy = mix(b.vy, dy / dt, k); b.ax = mix(b.ax || 0, (b.vx - ox) / dt, min(1, dt * 14)); b.ay = mix(b.ay || 0, (b.vy - oy) / dt, min(1, dt * 14)); }
  const v = b.v = hypot(b.vx, b.vy), c = cos(b.face), n = sin(b.face), lx = b.lx = (b.vx * c + b.vy * n), ly = b.ly = (-b.vx * n + b.vy * c), af = ((b.ax || 0) * c + (b.ay || 0) * n), as = (-(b.ax || 0) * n + (b.ay || 0) * c); b.af = af; b.as = as;
  const going = !p.dead && v > (b.on ? 0.35 : 0.5), run = b.run = clamp((v - 0.9) / 2.6, 0, 1); b.mv = mix(b.mv, going ? clamp(v / 1.5, 0.35, 1) : 0, 1 - exp(-dt * 13));
  spring(b.leanF, clamp(lx * 0.042 + af * 0.0075, -0.34, 0.42), 130, 17, dt); spring(b.leanS, clamp(ly * 0.036 + as * 0.006 + b.spin * lx * 0.006, -0.3, 0.3), 130, 17, dt); spring(b.kick, 0, 620, 30, dt); spring(b.hitF, 0, 210, 15, dt); spring(b.hitS, 0, 210, 15, dt); spring(b.sagZ, 0, 260, 20, dt);
  // Which way the legs run. Past a right angle they run backwards, so the knees never point away from the fight
  const world = (l) => [X + (l[0] * c - l[1] * n) * SCALE, Y + (l[0] * n + l[1] * c) * SCALE], local = (x, y) => [((x - X) * c + (y - Y) * n) / SCALE, (-(x - X) * n + (y - Y) * c) / SCALE], S = mix(0.92, 1.66, run), D = mix(0.58, 0.31, run), lift = mix(0.06, 0.135, run), sides = [-1, 1];
  if (going) {
    const rel = atan2(ly, lx), far = abs(rel); b.back = far > (b.back ? 1.6 : 2.0); const g = b.back ? diff(PI, rel) : rel, was = b.on, k = was ? 1 - exp(-dt * 13) : 1; b.rel = was ? b.rel + diff(b.rel, rel) * (1 - exp(-dt * 20)) : rel; b.hip += (clamp(g * 0.62, -0.9, 0.9) - (was ? b.hip : 0)) * k * (was ? 1 : 0.5);
    if (!was) { const along = sides.map((s, i) => { const l = local(b.f[i].x ?? X, b.f[i].y ?? Y); return l[0] * cos(rel) + l[1] * sin(rel); }), rear = along[0] < along[1] ? 0 : 1; b.ph = D * TAU - (rear ? PI : 0); b.go = 0; } // the foot that is behind goes first
    b.ph += (hypot(dx, dy) / SCALE / S) * TAU; b.go = min(1, b.go + dt / 0.16);
  } else b.hip += (0 - b.hip) * (1 - exp(-dt * 10));
  b.feet = sides.map((s, i) => {
    const f = b.f[i]; if (f.x === undefined || jump) { const at = world([s > 0 ? -0.03 : 0.035, s * K.foot]); Object.assign(f, { x: at[0], y: at[1], z: 0, a: b.face + s * 0.24, p: 0, t: 1 }); }
    if (going) {
      const [fx, fz, fp, down] = footfall(b.ph + (s > 0 ? PI : 0), S, D, lift, run), ch = cos(b.hip), sh = sin(b.hip), wd = s * K.foot * mix(0.92, 0.66, run), l = [fx * cos(b.rel) - wd * sh, fx * sin(b.rel) + wd * ch, fz], pitch = fp * cos(b.rel - b.hip), yaw = b.hip + s * 0.1;
      if (!b.on) { const o = local(f.x, f.y); f.off = [o[0] - l[0], o[1] - l[1], f.z - l[2], diff(yaw, f.a - b.face), f.p - pitch]; }
      const k = 1 - ease(b.go), q = f.off || [0, 0, 0, 0, 0], out = { x: l[0] + q[0] * k, y: l[1] + q[1] * k, z: max(0, l[2] + q[2] * k + (k > 0 && !down ? 0.02 * k : 0)), a: yaw + q[3] * k, p: pitch + q[4] * k, down }, at = world([out.x, out.y]); Object.assign(f, { x: at[0], y: at[1], z: out.z, a: b.face + out.a, p: out.p, t: 1 }); return out;
    }
    // Standing: a foot stays exactly where it is until the body has gone or turned too far from it, and then takes a step
    const st = 0.3 + 0.7 * b.aim, home = world([(s > 0 ? -0.062 : 0.06) * st, s * K.foot * (1.04 + 0.1 * st)]), ha = b.face + (s > 0 ? 0.5 : -0.12) * (0.5 + 0.5 * st), other = b.f[1 - i];
    if (b.on && f.z > 0.012) Object.assign(f, { t: 0, fx: f.x, fy: f.y, fz: f.z, fa: f.a, fp: f.p }); // stopped in the middle of a stride
    if (f.t >= 1 && other.t >= 0.8 && (hypot(f.x - home[0], f.y - home[1]) > 0.075 || abs(diff(f.a, ha)) > 0.52)) Object.assign(f, { t: 0, fx: f.x, fy: f.y, fz: f.z, fa: f.a, fp: f.p });
    if (f.t < 1) { f.t = min(1, f.t + dt / 0.19); const k = ease(f.t); f.x = mix(f.fx, home[0], k); f.y = mix(f.fy, home[1], k); f.a = f.fa + diff(f.fa, ha) * k; f.z = f.fz * (1 - k) + sin(PI * f.t) * 0.042; f.p = f.fp * (1 - k) + sin(PI * f.t) * 0.22; } else { f.z *= exp(-dt * 20); f.p *= exp(-dt * 20); }
    const l = local(f.x, f.y); return { x: l[0], y: l[1], z: f.z, a: diff(b.face, f.a), p: f.p, down: f.t >= 1 };
  });
  b.on = going;
  b.idle = going || p.act || p.mote || p.dead || p.hurt > 0 || abs(b.lag) > 0.3 ? 0 : b.idle + dt; b.dead = p.dead ? b.dead + dt : max(0, min(b.dead, 0.66) - dt * 1.3);
  // A fresh blow, a fresh shot and a fresh action
  if (p.hurt > 0.12 && !(b.was.hurt > 0.12 && b.was.hurt >= p.hurt)) { const a = p.hitA === undefined || p.hitA === null ? 0 : p.hitA - b.face, k = (p.act ? 6 : 10.5) * max(0.25, 1 - 3 * hypot(b.hitF.x, b.hitS.x)); b.hitF.v -= cos(a) * k; b.hitS.v -= sin(a) * k; b.sagZ.v += 0.7; } b.was.hurt = p.hurt;
  const act = p.act; if (act && (!b.act || act.t < b.was.t - 0.07 || act.id !== b.act.id || act.look !== b.act.look)) { b.turnNo++; b.shots = 0; b.move = undefined; } b.act = act; b.was.t = act ? act.t : 0;
  if (act && gun && act.look === 'shoot') { b.hot = 1.3; const at = act.fireAt ?? act.dur * 0.15, n = act.id === 'burst' ? 3 : 1, due = act.t < at ? 0 : min(n, 1 + Math.floor((act.t - at) / 0.075)); if (due > (b.shots || 0)) { b.shots = due; b.side = b.side === 0 ? 1 : 0; b.kick.v += KICK[gun] * (act.id === 'rail' ? 34 : n > 1 ? 13 : 17); } } else if (act) b.hot = 1; else b.hot = max(0, b.hot - dt);
  const want = p.dead ? 0 : act && act.look === 'shoot' ? 1 : b.hot > 0 ? 0.85 : 0; b.aim = mix(b.aim, want, 1 - exp(-dt * (want > b.aim ? 22 : 5.5)));
}

// ---------- where the hands are when nothing special is going on ----------
/** Returns main hand, weapon direction and other hand, from between the shoulders: at rest, on the run (both turn with the chest) and ready to fight (which does not). */
function hold(wt, two, b, time, K, o) {
  const w = K.sh / 0.17, sw = cos(b.ph), br = sin(time * 1.9) * 0.004, m = b.mv, bump = sin(b.ph * 2) * 0.012 * m;
  const free = (s) => { const q = sw * s; return [mix(0.02, 0.035 + 0.15 * q, m), s * mix(0.2, 0.185 - 0.05 * max(0, q), m) * w, mix(-0.29, -0.235 + 0.085 * max(0, q) - 0.02 * max(0, -q), m) + br]; };
  const along = (h, d, k) => { const l = hypot(...d); return [h[0] + (d[0] / l) * k, h[1] + (d[1] / l) * k, h[2] + (d[2] / l) * k]; };
  if (wt === 'rifle' || wt === 'shotgun') {
    const h0 = [0.1, 0.11, -0.185 + br], d0 = [0.84, -0.42, -0.4], h1 = [0.1 + sw * 0.022, 0.12, -0.17 + bump], d1 = [0.6, -0.66 + sw * 0.05, 0.36 + bump * 2], h = m3(h0, h1, m), d = m3(d0, d1, m), H = [0.115, 0.085, -0.068], D = [1, -0.03, 0]; return [h, d, along(h, d, 0.19), H, D, along(H, D, 0.2)];
  }
  if (wt === 'pistol') { const h = m3([0.07, 0.17, -0.25 + br], [0.12 + sw * 0.05, 0.16, -0.17 + bump], m), H = [0.28, 0.045, -0.05], D = m3([0.75, 0, -0.65], [0.8, -0.2, 0.55], m); if (o.pair) return [h, D, m3([0.07, -0.17, -0.25 + br], [0.12 - sw * 0.05, -0.16, -0.17 + bump], m), [0.27, 0.12, -0.05], [1, 0, 0], [0.27, -0.12, -0.05]]; return [h, D, free(-1), H, [1, 0, 0], o.shield ? [0.18, -0.14, -0.14] : [0.255, -0.01, -0.066]]; }
  if (wt === 'hammer') { const h = m3([0.1, 0.13, -0.17 + br], [0.12, 0.13, -0.16 + bump], m), d = m3([-0.42, 0.24, 0.87], [-0.6, 0.3 + sw * 0.06, 0.74], m), H = [0.14, 0.1, -0.17], D = [0.3, -0.35, 0.88]; return [h, d, m3(along(h, d, -0.1), free(-1), m * 0.75), H, D, along(H, D, -0.115)]; }
  if (wt === 'blade' || wt === 'tool') { const h = m3([0.05, 0.215, -0.265 + br], [0.0 + sw * 0.05, 0.22, -0.2 + bump], m), d = m3([0.72, 0.3, -0.6], [-0.3, 0.42, 0.62 + sw * 0.1], m); return [h, d, o.shield ? [0.13, -0.17, -0.16 + bump] : free(-1), [0.16, 0.17, -0.12], [0.42, 0.05, 0.9], o.shield ? [0.18, -0.13, -0.12] : [0.13, -0.17, -0.15]]; }
  if (wt === 'focus') { const f = sin(time * 1.7) * 0.012; return [m3([0.16, 0.155, -0.13 + f], [0.13 + sw * 0.05, 0.17, -0.13 + bump], m), [0.55, 0.05, 0.85], o.shield ? [0.13, -0.16, -0.17 + bump] : free(-1), [0.2, 0.14, -0.09 + f], [0.7, 0, 0.75], o.shield ? [0.18, -0.12, -0.13] : [0.16, -0.16, -0.12 - f]]; }
  return [free(1), [1, 0, 0], free(-1), [0.17, 0.1, -0.08], [1, 0, 0], [0.19, -0.09, -0.07]];
}

const flip = (M) => { M[1] = -M[1]; M[5] = -M[5]; M[9] = -M[9]; return M; }, side = (M, s) => (s < 0 ? flip(M) : M), way = (X, v) => [X[0] * v[0] + X[1] * v[1] + X[2] * v[2], X[4] * v[0] + X[5] * v[1] + X[6] * v[2], X[8] * v[0] + X[9] * v[1] + X[10] * v[2]], sum = (a, c) => [a[0] + c[0], a[1] + c[1], a[2] + c[2]];
/** A two-part limb, mirrored on the left. Returns the elbow or the knee. */
function limb(R, up, low, a, c, l1, l2, pole, s, o1, o2) { const j = joint(a, c, l1, l2, pole); R.add(up, side(bone(a, j, l1, pole), s), o1); const L = side(bone(j, c, l2, pole), s); R.add(low, L, o2); return [j, L]; }

/**
 * Draws a player. o.mv is ignored: how fast they go is measured. o.body: where to remember things, for somebody who is not a player. Returns { T, headM, hand, dir, weapon } for whatever is hung on them.
 */
export function hero(R, G, o = {}) {
  const p = G.p, cls = G.hero.cls, C = CLASSES[cls], K = KIT[cls]; let b = o.body || bodies.get(p); if (!b || b.time === undefined) { b = Object.assign(o.body || {}, fresh()); if (!o.body) bodies.set(p, b); }
  // The dead keep what they had on: the game has already taken it off them
  if (!p.dead || !b.worn) b.worn = { eq: { ...G.hero.equip }, wt: G.hero.equip.weapon ? G.S.weapon.type : null, spare: G.hero.alt?.weapon || G.hero.back || null }; const { eq, wt, spare } = b.worn, two = wt === 'rifle' || wt === 'shotgun' || wt === 'hammer', gun = GUNS[wt] ? wt : null, shield = eq.offhand?.base.startsWith('shield') ? eq.offhand : null, pair = wt === 'pistol' && eq.offhand?.base.startsWith('pistol') ? eq.offhand : null, time = G.time;
  live(b, p, time, K, gun); const { dt, mv, run } = b, act = p.act;
  const col = rich(lin(C.color)), trim = lin(C.trim), hue = { chest: dye(eq.chest, col, trim), head: dye(eq.helm, col, lin(C.visor)), hand: dye(eq.gloves, col, trim), foot: dye(eq.boots, col, trim), belt: dye(eq.belt, col, trim) }, g = { chest: grade(eq.chest), head: grade(eq.helm), hand: grade(eq.gloves), foot: grade(eq.boots), belt: grade(eq.belt) };
  R.start(p.x || 0, p.y || 0, 0, b.face, SCALE, { flash: p.hurt > 0.12 ? 0.09 : 0, tint: hue.chest.tint, glow: hue.chest.glow, gk: 1, rim: o.rim, frost: p.chill > 0 ? 0.5 : 0, who: 1 });

  // What the set piece asks for, and how much of it
  // The body follows a set piece a moment late, so the piece runs ahead by just as much, and the blow lands when it should
  const show = !act && !p.dash && !p.dead && p.mote && GESTURES[p.mote.id], quick = show ? 22 : act || p.dash ? max(34, act ? 15 / act.dur : 0, act ? 5.5 / max(0.05, act.fireAt ?? act.dur * 0.15) : 0) : 12;
  let q = null, k = 0; const base = { z: 0.012 * b.aim, x: 0, yy: 0, py: 0, cy: gun && gun !== 'pistol' ? 0.3 * b.aim : 0.06 * b.aim, cp: 0.05 * b.aim, cr: 0, hp: 0, hy: 0, j: 0, kn: 0 };
  if (p.dash) { q = sample(MOVES.dash, 0); k = 1; } else if (act && !p.dead) {
    if (b.move === undefined) b.move = moveFor(b, act, wt); const L = b.move && MOVES[b.move], hit = act.fireAt ?? act.dur * (act.look === 'shoot' ? 0.15 : 0.38);
    if (L) { const slow = b.move === 'kneel', lead = min(1, hit / 0.14), at = act.t + 1 / quick, t = slow ? 0 : at < hit ? 0.4 * (1 - lead + (lead * at) / max(0.01, hit)) : min(1, 0.4 + (0.6 * (at - hit)) / max(0.01, act.dur - hit)); q = sample(L, t); k = slow ? 1 : min(1, act.t / min(0.06, hit * 0.5 + 0.001), (1 - t) / 0.16 + 0.05); if (slow) { const s = time * 13; q.h = [0.2 + sin(s) * 0.02, 0.09 - cos(s * 0.31) * 0.05, -0.2 + max(0, sin(s)) * 0.075]; q.d = [0.8, -0.1, -0.5 + max(0, sin(s)) * 0.7]; q.hy = sin(time * 2.1) * 0.12; } }
    if (b.move === 'brace') { q.h = null; }
  } else if (show) { const age = time - p.mote.t, t = clamp(age / p.mote.dur, 0, 1); q = sample(show, t); k = min(1, age / 0.12, ((1 - t) * p.mote.dur) / 0.3); if (!show[0].own) q.h = null; }
  k = clamp(k, 0, 1); const first = !b.q; if (first) b.q = { ...base, h: null, d: null, o: null }; const Q = b.q, soft = first ? 1 : 1 - exp(-dt * quick);
  for (const n of NUM) Q[n] = mix(Q[n], q ? mix(base[n], q[n], k) : base[n], soft);

  // Hips and chest
  const still = 1 - mv, down = 2 * (b.ph - PI * mix(0.58, 0.31, run)), step = cos(b.ph - PI * mix(0.58, 0.31, run)), arm = wt && !gun ? 0.75 : gun ? 0.4 : 1, br = sin(time * 1.9), sway = sin(time * 0.63 + 1) * 0.008 * still * (1 - b.aim), rec = b.kick.x, F = b.feet;
  const stand = [(F[0].x + F[1].x) * 0.5 * still, (F[0].y + F[1].y) * 0.5 * still]; let hz = HIP - 0.012 - mv * (0.026 + 0.02 * run) - cos(down) * mv * (0.012 + 0.012 * run) - Q.z - Q.kn * 0.02 - max(0, b.sagZ.x) + br * 0.0022 * still, hx = stand[0] + Q.x + b.leanF.x * 0.05 + b.hitF.x * 0.1, hy = stand[1] + Q.yy + sway - step * 0.013 * mv + b.hitS.x * 0.1;
  let hipYaw = mix(clamp((F[0].a + F[1].a) * 0.5 - 0.1, -0.7, 0.7) * 0.7, b.hip + cos(b.ph) * 0.2 * mix(0.6, 1, run) * (b.back ? -0.6 : 1), mv) + Q.py, hipPitch = Q.cp * 0.32 + b.leanF.x * 0.55, hipRoll = -b.leanS.x * 0.5 - step * 0.055 * mv + sway * 2;
  let cp = Q.cp + b.leanF.x + 0.02 * br * still * 0.4 - rec * 0.075 + b.hitF.x * 0.62, cy = Q.cy - cos(b.ph) * 0.2 * mv * arm * (b.back ? -0.5 : 1) + b.hip * 0.16 + clamp(b.lag * 0.3, -0.3, 0.3), cr = Q.cr - b.leanS.x + step * 0.03 * mv - b.hitS.x * 0.62;
  // Nothing to do: every so often they check their gear
  const fid = b.idle > 5 ? (b.idle - 5) % 10 : 9, fd = fid < 2.8 ? ease(min(1, fid / 0.5, (2.8 - fid) / 0.6)) : 0, glance = sin(time * 0.43 + 2) * sin(time * 0.29) * 0.42 * still * (1 - b.aim) * (1 - fd);
  let headP = Q.hp + fd * 0.3 - cp * 0.55 + rec * 0.02 + b.hitF.x * 0.4, headY = Q.hy + glance + clamp(b.lag * 0.55, -0.6, 0.6) - fd * (cls === 'engineer' ? 0.42 : -0.2), headR = -cr * 0.6 + (gun && gun !== 'pistol' ? 0.13 * b.aim : 0) - b.hitS.x * 0.3;

  // Falling: the knees go, then the rest, backwards if it came from in front
  const T = b.dead, dead = T > 0, away = dead ? (b.fall ||= p.hitA !== undefined && p.hitA !== null && cos(p.hitA - b.face) < -0.2 ? 1 : -1) : (b.fall = 0), buckle = ease(T / 0.3), tip = dead ? min(1, max(0, (T - 0.16) / 0.46)) ** 2 : 0, land = T > 0.62 ? abs(sin((T - 0.62) * 17)) * exp(-(T - 0.62) * 9) * 0.03 : 0;
  if (dead) { hz = mix(hz - buckle * 0.17, 0.118, ease(tip)) + land; hx += away * (buckle * 0.03 + tip * 0.13); hipPitch = mix(hipPitch, away * 1.5, tip); cp = mix(cp + buckle * 0.28 * (1 - tip), away * 1.52, tip); hipYaw = mix(hipYaw, 0.1, tip); cy = mix(cy, -0.12, tip); cr = mix(cr, 0.05, tip); hipRoll *= 1 - tip; headP = mix(headP + buckle * 0.35, away * (away < 0 ? 1.3 : 1.42), tip); headY = mix(headY, 0.5, tip); }
  // Nobody's legs are longer than their legs
  const kneel = Q.kn; for (const [i, s] of [[0, -1], [1, 1]]) { const f = F[i]; f.X = f.x + (s > 0 ? -0.15 : 0.08) * kneel; f.Y = f.y; f.Z = ANKLE + f.z + max(0, f.p) * 0.052 + (s > 0 ? 0.03 : 0) * kneel; f.P = f.p + (s > 0 ? 0.95 : 0) * kneel; if (f.down && !tip) { const d = hypot(f.X - hx, f.Y - (hy + s * K.hip)); hz = min(hz, f.Z + sqrt(max(0.03, LEG * LEG - d * d)) + 0.015); } }
  const P = place(hx, hy, hz + Q.j, hipPitch, hipYaw, hipRoll), waist = apply(P, [0, 0, WAIST]), X = place(...waist, cp, cy, cr), mid = apply(X, [0, 0, SHOULDER]);

  // Legs
  for (const [i, s] of [[0, -1], [1, 1]]) {
    const f = F[i], at = [f.X, f.Y, f.Z + Q.j]; let pitch = f.P + (Q.j > 0.02 ? 0.5 : 0), yaw = f.a, pole = [cos(yaw + s * 0.1), sin(yaw + s * 0.1), 0.05];
    if (tip) { const to = [hx - away * (s > 0 ? 0.34 : 0.4), hy + s * 0.12, 0.075]; for (let j = 0; j < 3; j++) at[j] = mix(at[j], to[j], ease(tip)); at[2] += sin(PI * min(1, tip)) * 0.07 * (s > 0 ? 1 : 0.5); pitch = mix(pitch, away * 1.25, tip); yaw = mix(yaw, s * 0.7, tip); pole = m3(pole, [0.1, s * 0.5, -away], tip); }
    limb(R, K.thigh[g.chest], K.shin[g.foot], apply(P, [0, s * K.hip, -0.012]), at, THIGH, SHIN, pole, s, hue.chest, hue.foot); R.add(K.boot[g.foot], side(place(...at, pitch, yaw), s), hue.foot);
  }
  R.add(K.hips[g.chest], P, hue.chest); if (g.belt) R.add(['', 'beltB', 'beltC'][g.belt], P, hue.belt); else if (cls !== 'psion') R.add('beltA', P, hue.belt);
  R.add(K.chest[g.chest], X, hue.chest); if (K.pack[g.chest]) R.add(K.pack[g.chest], X, hue.chest);
  const headM = place(...apply(X, [0.006, 0, NECK]), cp + headP, mix(cy * 0.25, cy, tip) + headY, cr + headR); R.add(K.head[g.head], headM, hue.head);

  // Hands: at rest, on the run, ready, and then the set piece
  const [h0, d0, o0, h1, d1, o1] = hold(wt, two, b, time, K, { shield, pair }), av = gun ? b.aim : b.aim * (1 - 0.55 * mv); let h = m3(way(X, h0), h1, av), d = m3(way(X, d0), d1, av), off = m3(way(X, o0), o1, av), e = pair ? m3(way(X, [d0[0], -d0[1], d0[2]]), d1, av) : null; const left = pair && (p.side ?? b.side) === 1; // which of two pistols fired last
  if (fd > 0 && !dead) { if (cls === 'engineer') { off = m3(off, [0.2, -0.02, -0.11], fd); } else if (gun && gun !== 'pistol') { h = m3(h, [0.16, 0.1, -0.14], fd); d = m3(d, [0.35, -0.75, 0.62], fd); const l = hypot(...d); off = h.map((v, i) => v + (d[i] / l) * mix(0.19, 0.08 + 0.1 * sin(fid * 3) ** 2, fd)); } else { h = m3(h, [0.2, 0.08, -0.05], fd); d = m3(d, [0.25, 0.1, 1], fd); } }
  if (q && k > 0) { if (q.h) { h = m3(h, way(X, q.h), k); d = m3(d, way(X, q.d), k); } if (show || (!(two && !gun) && q.h)) off = m3(off, way(X, q.o), shield && !show && b.move !== 'nova' ? k * 0.45 : k); }
  if (two && !gun && (act?.look === 'swing' || av > 0.5) && !p.dash && !show) { const l = hypot(...d) || 1; off = h.map((v, i) => v - (d[i] / l) * 0.115); }
  if (!Q.h) { Q.h = h; Q.d = d; Q.o = off; } const fast = first ? 1 : 1 - exp(-dt * (act || p.dash ? max(40, 18 / (act?.dur || 1)) : show ? 26 : 15)); Q.h = m3(Q.h, h, fast); Q.d = m3(Q.d, d, fast); Q.o = m3(Q.o, off, fast); if (e) e = Q.e = Q.e ? m3(Q.e, e, fast) : e;
  h = Q.h; d = Q.d; off = Q.o; if (left && rec) { off = [off[0] - rec * 0.05, off[1], off[2] + rec * 0.012]; e = [e[0], e[1], e[2] + rec * 0.16]; } else if (gun && rec) { h = [h[0] - rec * 0.05, h[1], h[2] + rec * 0.012]; d = [d[0], d[1], d[2] + rec * 0.16]; if (two) off = [off[0] - rec * 0.05, off[1], off[2] + rec * 0.034]; }
  let hand = sum(mid, h), other = sum(mid, off); if (tip) { hand = m3(hand, sum(mid, way(X, [away < 0 ? -0.07 : 0.07, 0.29, 0.06])), ease(tip)); other = m3(other, sum(mid, way(X, [away < 0 ? -0.07 : 0.08, -0.26, 0.16])), ease(tip)); hand[2] = max(0.05, hand[2]); other[2] = max(0.05, other[2]); } hand[2] = max(0.04, hand[2]);
  const L = []; for (const [s, to] of [[1, hand], [-1, other]]) { // the shoulder goes some of the way with the hand
    const rough = apply(X, [0, s * K.sh, SHOULDER]), sh = [rough[0] + clamp((to[0] - rough[0]) * 0.1, -0.02, 0.03), rough[1] + clamp((to[1] - rough[1]) * 0.05, -0.02, 0.02), rough[2] + clamp((to[2] - rough[2] + 0.1) * 0.12, -0.01, 0.045)], dist = hypot(to[0] - sh[0], to[1] - sh[1], to[2] - sh[2]), most = ARM * 2.02; if (dist > most) for (let j = 0; j < 3; j++) to[j] = sh[j] + ((to[j] - sh[j]) * most) / dist;
    const [el, low] = limb(R, K.arm[g.chest], K.fore[g.hand], sh, to, ARM, ARM, way(X, s > 0 && gun && gun !== 'pistol' ? [-0.4, 0.75, -0.6 + 0.3 * b.aim] : [-0.55, s * 0.68, -0.6]), s, hue.chest, hue.hand); if (s < 0) L.push(low);
    if (K.pad[g.chest]) { const u = [el[0] - sh[0], el[1] - sh[1], el[2] - sh[2]].map((v) => v / ARM), f = u[0] * X[0] + u[1] * X[4] + u[2] * X[8], a = (u[0] * X[1] + u[1] * X[5] + u[2] * X[9]) * s, rise = u[0] * X[2] + u[1] * X[6] + u[2] * X[10]; const M = mul(X, place(0, 0, 0, clamp(-f * 0.6, -0.7, 0.5), 0, s * clamp(a * 0.55 + max(0, rise) * 0.4, -0.1, 0.9))); M[3] = sh[0]; M[7] = sh[1]; M[11] = sh[2]; R.add(K.pad[g.chest], side(M, s), hue.chest); }
  }
  if (cls === 'engineer') R.add('wristpad', L[0], hue.hand);

  // What they carry
  const look = wt ? gearLook(eq.weapon) : null; if (wt === 'focus' && eq.weapon.rarity !== 'unique') look.glow = trim; let up = [0, 0, 1]; if (!gun && wt && wt !== 'focus') up = [-d[2], 0.001, d[0]];
  if (wt) { let M = handMat([hand[0] + d[0] * 0.012, hand[1], hand[2]], d, up); if (tip > 0) { const t = ease(min(1, T > 0.2 ? (T - 0.2) / 0.36 : 0)); M = handMat(m3(hand, [hx + 0.02, hy + 0.42, 0.045 + sin(PI * t) * 0.07], t), m3(d, [0.75, 0.55, 0.02], t), m3(up, [0.3, -0.95, 0.1], t)); } R.add(`${wt}${variant(eq.weapon.base)}`, wt === 'tool' ? mul(M, place(0, 0, 0, 0, 0, 0, 1.3)) : M, look); }
  if (pair) { let M = handMat([other[0] + e[0] * 0.012, other[1], other[2]], e, [0, 0, 1]); if (tip > 0) { const t = ease(min(1, T > 0.24 ? (T - 0.24) / 0.36 : 0)); M = handMat(m3(other, [hx - 0.05, hy - 0.4, 0.045 + sin(PI * t) * 0.06], t), m3(e, [0.6, -0.7, 0.02], t), m3([0, 0, 1], [0.3, 0.95, 0.1], t)); } R.add(`pistol${variant(pair.base)}`, M, gearLook(pair)); }
  if (shield) { const f = m3(way(X, [0.92, -0.3, 0]), [1, -0.12, 0], b.aim), M = handMat([other[0] + 0.03, other[1] - 0.02, other[2] + 0.03], tip ? m3(f, [0, 0, 1], tip) : f, tip ? [1, 0, 0.1] : [0, 0, 1]); R.add(`shield${variant(shield.base)}`, mul(M, place(0.016, 0, 0, 0, 0, 0, 0.92)), gearLook(shield)); }
  else if (eq.offhand && !pair) { const t = time * 1.3; R.add('relay', mul(X, place(-0.03, -K.sh - 0.105, SHOULDER + 0.135 + sin(t) * 0.014, 0.12, sin(t * 0.7) * 0.18, 0.06, 1.05)), gearLook(eq.offhand)); }
  if (spare) { const st = BASE(spare.base), l = gearLook(spare), long = st === 'rifle' || st === 'shotgun' || st === 'hammer', back = K.pack[g.chest] ? -0.232 : -0.13; R.add(`${st}${variant(spare.base)}`, long ? mul(X, handMat([back, 0.1, 0.05], [0, -0.6, 0.8], [-1, 0, 0])) : mul(P, handMat([-0.02, -0.118 - (g.belt || g.chest > 1 ? 0.02 : 0), 0.0], [-0.85 + b.leanF.x * 0.8, -0.1, -0.8], [1, 0, 0])), l); }

  if (cls === 'marine') { if (g.chest) for (const [i, l] of [[0, -b.af * 0.012 + b.hitF.x], [1, -b.as * 0.012 + b.hitS.x]]) spring(b.whip[i], l, 170, 4.5, dt); if (g.chest) R.add('antenna', mul(X, place(-0.15, -0.062, 0.285, clamp(b.whip[0].x, -0.7, 0.7) - cp * 0.4 - 0.08, 0, clamp(-b.whip[1].x, -0.7, 0.7)))); }
  if (cls === 'psion') { robe(R, b, P, time, K, F, hx, hy, hz, hue, tip); motes(R, b, X, time, act, 2 + g.chest, hue, tip); }
  if (cls === 'engineer') boom(R, b, X, time, act, hue, tip);
  const Tm = mul(X, place(0, 0, -WAIST)); return { T: Tm, headM, hand: left ? [other[0], other[1], other[2]] : [hand[0], hand[1], hand[2]], dir: left ? e : d, weapon: wt, body: b };
}
const BASE = (id) => id.slice(0, -1);

/** The skirts of a robe: eight hanging strips in two halves each. Speed drags them, turning throws them out, and the knees push them. */
function robe(R, b, P, time, K, F, hx, hy, hz, hue, tip) {
  const N = 8; b.tails ||= Array.from({ length: N }, () => [rest(0.12), rest(0.05)]); const lx = b.lx - b.af * 0.05, ly = b.ly - b.as * 0.05, hy0 = atan2(P[4], P[0]), c0 = cos(hy0), s0 = sin(hy0);
  for (let i = 0; i < N; i++) {
    const a = ((i + 0.5) / N) * TAU, ca = cos(a), sa = sin(a), nx = ca * c0 - sa * s0, ny = ca * s0 + sa * c0, drag = -(lx * nx + ly * ny), [u, l] = b.tails[i]; let push = 0.02;
    for (const [j, s] of [[0, -1], [1, 1]]) { const near = clamp(1.35 - abs(sa * 0.085 - s * K.hip) / 0.1, 0, 1), f = F[j], kx = (f.X - hx) * 0.62, ky = (f.Y - hy - s * K.hip) * 0.62, dz = max(0.1, (hz - f.Z) * 0.5); push = max(push, Math.atan((kx * nx + ky * ny + (nx > 0 ? 0.06 * nx : 0.02)) / dz) * near); }
    const wind = sin(time * 2.1 + i * 1.9) * 0.018 + sin(time * 7 + i * 2.3) * 0.02 * b.mv, want = max(push, 0.125 + drag * 0.062 + abs(b.spin) * 0.022 + wind); spring(u, want, 95, 9.5, b.dt); if (u.x < push - 0.05) { u.x = push - 0.05; u.v = max(0, u.v); } spring(l, max(-0.35, drag * 0.055 - (u.x - 0.12) * 0.55 + abs(b.spin) * 0.02 - u.v * 0.03 + wind * 1.6), 60, 6.5, b.dt);
    const top = mul(P, mul(place(ca * 0.076, sa * 0.088, -0.004, 0, a), place(0, 0, 0, -mix(u.x, 0.02, tip), 0, 0))); R.add('skirt', top, hue.chest); R.add('skirtLow', mul(top, place(0, 0, -0.183, -mix(l.x, 0.02, tip))), hue.chest);
  }
}
/** Splinters of crystal that keep the Psion company. They close in on whatever is being cast. */
function motes(R, b, X, time, act, n, hue, tip) {
  const busy = act ? sin(PI * min(1, act.t / act.dur)) : 0; b.motes += b.dt * (0.9 + busy * 9); const c = apply(X, [-0.04, 0, SHOULDER + 0.03]);
  for (let i = 0; i < n; i++) { const a = b.motes + (i * TAU) / n, r = 0.255 + busy * 0.05; R.add('mote', place(c[0] + cos(a) * r, c[1] + sin(a) * r, mix(c[2] + sin(time * 1.6 + i * 2.1) * 0.03 + busy * 0.04, 0.03, tip), 0.25 * sin(time + i), a * 2, 0.25 * cos(time * 1.2 + i), 0.86), { ...hue.chest, gk: 0.9 + busy * 1.6 }); }
}
/** The Engineer's spare arm: it trails behind on a run, points at the fight, and does the welding when something is being built. */
function boom(R, b, X, time, act, hue, tip) {
  const root = apply(X, [-0.138, -0.066, 0.3]), work = act && b.move === 'kneel', to = work ? sum(apply(X, [0.2 + sin(time * 5) * 0.03, -0.1 + sin(time * 3.1) * 0.05, 0.02]), [0.06, 0, -0.06]) : act ? sum(root, [0.27, 0.0, 0.1]) : sum(root, [0.13 - b.leanF.x * 0.35 + sin(time * 0.8) * 0.015, -0.06 + sin(time * 0.53) * 0.03, 0.15 + sin(time * 1.1) * 0.012]); if (tip) { to[0] = mix(to[0], root[0] + 0.1, tip); to[1] = mix(to[1], root[1] - 0.26, tip); to[2] = mix(to[2], 0.06, tip); }
  b.boom ||= to.map((v) => rest(v)); const at = b.boom.map((s, i) => spring(s, to[i], work ? 260 : 120, work ? 24 : 13, b.dt)), pole = way(X, [-0.5, -0.35, 0.8]), j = joint(root, at, 0.18, 0.16, pole); R.add('boom', bone(root, j, 0.18, pole), hue.chest); R.add('boomLow', bone(j, at, 0.16, pole), hue.chest);
  const f = work ? [0.35, 0.1, -1] : [1, 0, -0.35 + sin(time * 0.9) * 0.12]; R.add('claw', mul(handMat(at, f), place(0, 0, 0, -PI / 2, 0, 0)), { ...hue.hand, gk: work ? 1.4 + sin(time * 31) : 1 });
}
