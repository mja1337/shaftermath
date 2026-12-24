// How the waterworks' creatures move. Same rules as beasts.js, which hands over its helpers.
import { mul, apply, place, bone, joint } from './core.js';
import { handMat } from './rig.js';

const { sin, cos, PI, max, min, abs, hypot, atan2 } = Math;
/** How far one full cycle of its walk carries each, in body lengths, and how each falls. */
export const TIDE_WALK = { nipper: 1.05, drowned: 0.86, jelly: 1, gulper: 1.15, shellback: 0.95, clutch: 1, angler: 1.25, officer: 0.96 };
export const TIDE_FALL = { nipper: 'flip', gulper: 'flip', jelly: 'sink', shellback: 'sink', clutch: 'sink' };
/** Heading of something that hangs: straight down, pulled aside by (x, y). */
const hang = (x, y) => [atan2(y, x), atan2(-1, hypot(x, y))];

export const TIDE_POSE = ({ blow, plant, chain, biped, arm, stretch, mix, sm, m3, WHITE }) => {
  /** Arm of one stiff piece, then a claw whose thumb opens. */
  const claw = (R, B, sh, to, up, pinch, fing, len, pitch, yaw, open, k = 1) => { const a = apply(B, sh), d = hypot(to[0] - a[0], to[1] - a[1], to[2] - a[2]) || 1, h = a.map((v, i) => v + ((to[i] - v) * len) / d); R.add(up, bone(a, h, 0.14, [0, 0, 1])); const C = place(...h, pitch, yaw, 0, k); R.add(pinch, C); R.add(fing, mul(C, place(0.1, 0, -0.024, open))); };
  return {
    nipper(R, m, q, s) {
      const st = blow(s), w = s.w, die = q.die, h = mix(0.19, 0.14, die) + sin(q.time * 7 + s.seed) * 0.004 + abs(sin(s.ph * 2)) * 0.014 * s.mv + w * 0.03, B = place(-w * 0.07 + st * 0.08, 0, h, -w * 0.3 + st * 0.2 + s.tilt * 0.8, sin(s.ph) * 0.09 * s.mv, s.roll - s.turn * 0.03); R.add('nipBody', B);
      [[0.13, 0.23, 0.07], [-0.04, 0.27, -0.03], [-0.21, 0.24, -0.12]].forEach(([x, y, ax], i) => { for (const e of [-1, 1]) { let f = plant(s, q, i * 2 + (e > 0 ? 1 : 0), x, y * e, (i + (e > 0 ? 1 : 0)) % 2, { reach: 0.14, lift: 0.06 }); if (die) f = m3(f, [x * 0.6, e * 0.1, h - 0.16 + sin(q.time * 32 + i * 2 + e) * 0.02 * q.twitch], die); R.limb('nipU', 'nipL', apply(B, [ax, e * 0.07, -0.01]), f, 0.17, 0.235, [0, e * 0.4, die ? -0.4 : 1]); } });
      const snap = max(0, sin(q.time * 9 + s.seed)) * 0.25 * (1 - die); for (const e of [-1, 1]) { const bob = sin(q.time * 3 + e + s.seed) * 0.012, t = m3(m3([0.26, e * 0.15, h + 0.0 + bob], [0.14, e * 0.2, h + 0.17], w), [0.4, e * 0.03, h - 0.03], st); claw(R, B, [0.11, e * 0.075, 0], die ? m3(t, [0.16, e * 0.12, h - 0.1], die) : t, 'nipArm', 'nipClaw', 'nipFing', 0.14, mix(-0.12 - w * 0.75, 0.2, st), -e * (0.35 + w * 0.15), mix(0.3 + snap + w * 0.7, 0.02, st)); }
    },
    drowned(R, m, q, s) {
      const st = blow(s), w = s.w, die = q.die, T = biped(R, s, q, { thigh: 'drownThigh', shin: 'drownShin', boot: 'drownBoot', torso: 'drownTorso', H: 0.452, hip: 0.07, out: 0.09, ank: 0.046, L1: 0.225, L2: 0.205, S: 0.86, D: 0.56, lift: 0.06, lean: 0.17, limp: 1, rock: 0.11, sway: 0.028, twist: 0.2, yaw: w * 0.35 - st * 0.5, pitch: -w * 0.2 + st * 0.3 }), S = apply(T, [0, 0, 0.3]), loll = sin(q.time * 0.9 + s.seed);
      R.add('drownHead', mul(T, place(0.038, 0, 0.358, 0.12 - w * 0.4 + st * 0.2 + loll * 0.08 + die * 0.3, s.look * 0.7 * (1 - die), 0.22 * loll + 0.12 + die * 0.4)));
      for (const e of [-1, 1]) { // both arms out in front, one a little behind the other
        const sw = sin(q.time * 1.7 + e * 1.3 + s.seed) * 0.03, own = e > 0 ? st : sm(st * 1.5 - 0.5), t = m3(m3([S[0] + 0.24 + sw, e * 0.15, S[2] - (e > 0 ? 0.1 : 0.17) + sw], [S[0] + 0.02, e * 0.25, S[2] + 0.2], w), [S[0] + 0.33, e * 0.02, S[2] - 0.2], own); arm(R, T, e, [0, e * 0.155, 0.295], die ? m3(t, [S[0] + e * 0.03, e * 0.42, S[2] + 0.02], die) : t, 'drownUarm', 'drownFarm', 0.17, 0.175, [-0.3, e * 0.6, -0.7]);
      }
    },
    jelly(R, m, q, s) {
      const w = s.w, st = blow(s), die = q.die, beat = sin(q.time * 2.7 + s.seed), sq = max(0, beat) * 0.13 + w * 0.16, h = mix(0.9 + beat * 0.045 + w * 0.08, 0.1, die), K = 1.18, wide = K * (1 - sq * 0.7 + st * 0.14) * mix(1, 1.25, die), B = place(0, 0, h, s.vf * 0.09 + s.tilt * 0.6, 0, s.roll * 0.6 - s.vs * 0.09); R.add('jellyBell', stretch(B, wide, wide, K * (1 + sq * 0.9) * mix(1, 0.45, die)));
      R.add('jellyCore', stretch(B, 1, 1, mix(1, 0.4, die)), { gk: R.gk * (0.75 + 0.3 * sin(q.time * 5 + s.seed) + w * 1.6 + st) }); if (die > 0.98) return;
      const pull = [-s.vf * 0.32, -s.vs * 0.32], f = 1 - die * 0.85;
      for (let j = 0; j < 6; j++) { const a = j * 1.0472 + 0.3, r = 0.2 * wide; chain(R, apply(B, [cos(a) * r, sin(a) * r, -0.075]), 6, 0.096, (i) => { const u = i / 6, sy = sin(q.time * 1.9 - i * 0.7 + j * 1.9 + s.seed) * 0.24; const [y, p] = hang(cos(a) * (0.2 - u * 0.3 + sy) + pull[0] * u + die * cos(a) * 3, sin(a) * (0.2 - u * 0.3 + sy) + pull[1] * u + die * sin(a) * 3); return [y, p * f]; }, 'tent', 'tentTip', { thin: 0.45, pole: [cos(a), sin(a), 0] }); }
      for (let j = 0; j < 3; j++) { const a = j * 2.094 + s.seed; chain(R, apply(B, [cos(a) * 0.05, sin(a) * 0.05, -0.06]), 4, 0.104, (i) => { const sy = sin(q.time * 1.4 - i * 0.9 + j * 2.3) * 0.16; const [y, p] = hang(cos(a) * sy + pull[0] * i * 0.2 + die * cos(a) * 3, sin(a) * sy + pull[1] * i * 0.2 + die * sin(a) * 3); return [y, p * f]; }, 'frill', 'frill', { thin: 0.5, w: 1.5, pole: [cos(a), sin(a), 0] }); }
    },
    gulper(R, m, q, s) {
      const st = blow(s), w = s.w, die = q.die, air = q.air, h = mix(0.24, 0.17, die) + abs(sin(s.ph)) * 0.01 * s.mv - w * 0.035, sn = sin(s.ph), B = place(-w * 0.08 + st * 0.1, 0, h, -w * 0.16 + st * 0.1 + s.tilt * 0.7 - air * 0.4, sn * 0.14 * s.mv, s.roll - s.turn * 0.04); R.add('gulpBody', B);
      [[0.13, 0.24, 0.07, 0.1, 0], [-0.2, 0.23, -0.17, 0.08, 1]].forEach(([x, y, ax, ay, g], i) => { for (const e of [-1, 1]) { let f = plant(s, q, i * 2 + (e > 0 ? 1 : 0), x, y * e, (g + (e > 0 ? 1 : 0)) % 2, { reach: 0.15, lift: 0.06 }); f = [f[0], f[1], f[2] + 0.034]; if (die) f = m3(f, [x * 0.8, e * 0.2, h - 0.12], die); R.limb('gulpU', 'gulpL', apply(B, [ax, e * ay, -0.02]), f, 0.17, 0.165, [i ? -0.5 : 0.35, e * 0.6, 0.75]); } });
      chain(R, apply(B, [-0.225, 0, 0.012]), 4, 0.12, (i) => [PI - sn * 0.14 * s.mv - s.turn * 0.08 * (i + 1) + sin(s.ph - i * 0.95 - 0.6) * (0.12 + i * 0.1) * s.mv + sin(q.time * 1.8 - i * 0.7 + s.seed) * (0.06 + i * 0.05), mix(-0.14 + i * 0.07 + w * 0.12, -0.05, die) + air * 0.2], 'gulpSeg', 'gulpTail', { last: 0.22, thin: 0.34 });
      const H = mul(B, place(0.15, 0, 0.02, -0.04 - w * 0.55 + st * 0.25 - air * 0.3 + sin(q.time * 1.5 + s.seed) * 0.04 + die * 0.3, s.look * 0.6 * (1 - die) - sn * 0.1 * s.mv, sin(q.time * 0.9 + s.seed) * 0.06)); R.add('gulpHead', H); R.add('gulpJaw', mul(H, place(0.0, 0, -0.012, 0.12 + max(0, sin(q.time * 1.5 + s.seed)) * 0.1 + w * 0.75 + air * 0.8 - st * 0.12 + die * 0.45)));
    },
    shellback(R, m, q, s) {
      const st = blow(s), w = s.w, die = q.die, h = mix(0.27, 0.12, die) + abs(sin(s.ph * 1.5)) * 0.012 * s.mv, B = place(-w * 0.05 + st * 0.05, 0, h, -w * 0.12 + st * 0.12 + s.tilt * 0.4 + die * 0.12, sin(s.ph) * 0.04 * s.mv, s.roll * 0.5 - s.turn * 0.02 + sin(s.ph * 1.5) * 0.03 * s.mv); R.add('shellBody', B);
      R.add('boiler', mul(B, place(-0.05, 0, 0.0, -0.04, 0, sin(s.ph * 1.5 - 0.7) * 0.05 * s.mv + die * 0.16)));
      [[0.17, 0.3, 0.1], [0.0, 0.34, 0.0], [-0.18, 0.3, -0.1]].forEach(([x, y, ax], i) => { for (const e of [-1, 1]) { let f = plant(s, q, i * 2 + (e > 0 ? 1 : 0), x, y * e, (i + (e > 0 ? 1 : 0)) % 2, { reach: 0.15, lift: 0.07 }); if (die) f = m3(f, [x * 1.25, e * 0.42, 0.01], die); R.limb('shellU', 'shellL', apply(B, [ax, e * 0.15, -0.01]), f, 0.19, 0.262, [(1 - i) * 0.3, e * 0.7, 0.85]); } });
      // The big claw is a door held shut across its front. It has to open it to hit you
      const a = apply(B, [0.14, 0.15, 0.03]), rest = [0.32, 0.185, h + 0.17 + sin(q.time * 1.5 + s.seed) * 0.008], up = [0.12, 0.27, h + 0.32], down = [0.38, 0.14, h + 0.1]; let el = m3(m3(rest, up, w), down, st); if (die) el = m3(el, [0.27, 0.28, 0.08], die); const L = hypot(el[0] - a[0], el[1] - a[1], el[2] - a[2]); el = a.map((v, i) => v + ((el[i] - v) * 0.165) / L);
      let d = m3(m3([0.12, -1, -0.12], [0.25, 0.1, 1], w), [0.85, -0.55, -0.35], st); if (die) d = m3(d, [0.7, -0.6, -0.1], die); const n = hypot(...d); R.add('shieldArm', bone(a, el, 0.16, [1, 0, 0.4])); R.add('shieldClaw', bone(el, el.map((v, i) => v + (d[i] / n) * 0.3), 0.3, m3(m3([1, 0, 0.1], [0.2, -1, 0], w), [0.3, 0.2, 1], st), 1.12));
      const t = [0.3 + sin(s.ph) * 0.03, -0.24, h - 0.02 + sin(q.time * 2 + s.seed) * 0.012]; claw(R, B, [0.15, -0.14, 0.01], die ? m3(t, [0.3, -0.26, 0.06], die) : t, 'nipArm', 'shellPinch', 'shellFing', 0.16, 0.1, 0.5 + w * 0.3, 0.25 + max(0, sin(q.time * 3 + s.seed)) * 0.25, 1.25);
    },
    clutch(R, m, q, s) {
      const die = q.die, hurry = m.cd < 0.8 && m.state !== 'sleep' ? 1 : 0, p = sin(q.time * (2 + hurry * 9) + s.seed), b = 1 + p * (0.022 + hurry * 0.035), B = place(0, 0, 0, s.tilt * 0.2, s.seed, s.roll * 0.2); R.add('clutchBase', stretch(B, mix(1, 1.08, die), mix(1, 1.08, die), mix(1, 0.62, die)));
      R.add('clutchEggs', stretch(B, b, b, b * mix(1, 0.4, die)), { gk: R.gk * (1 + p * 0.2 + hurry * 0.7) }); for (let j = 0; j < 5; j++) { const a = s.seed + j * 1.2566 + 0.4; chain(R, [cos(a) * 0.28, sin(a) * 0.28, 0.05], 5, 0.096, (i) => [a + sin(q.time * 1.3 - i * 0.7 + j * 2.1) * (0.2 + i * 0.15), (1.2 - i * 0.24 + sin(q.time * 1.1 - i * 0.6 + j) * 0.25) * (1 - die) - die * 0.08], 'tent', 'tentTip', { w: 1.5, thin: 0.45, pole: [cos(a), sin(a), 0.2] }); }
    },
    angler(R, m, q, s) {
      const st = blow(s), w = s.w, die = q.die, air = q.air, h = mix(0.34, 0.2, die) + abs(sin(s.ph)) * 0.02 * s.mv - w * 0.05 + sin(q.time * 1.6 + s.seed) * 0.008, B = place(-w * 0.09 + st * 0.1, 0, h, 0.02 - w * 0.14 + st * 0.16 + s.tilt * 0.6 - air * 0.4, sin(s.ph) * 0.07 * s.mv, s.roll - s.turn * 0.03); R.add('angBody', B);
      for (const e of [-1, 1]) { // hind legs folded like a frog's, front ones like a sprinter's
        let f = plant(s, q, e > 0 ? 1 : 0, -0.12, e * 0.24, e > 0 ? 1 : 0, { reach: 0.19, lift: 0.09 }); if (die) f = m3(f, [-0.26, e * 0.36, 0.02], die); const an = [f[0], f[1], f[2] + 0.036]; R.limb('angU', 'angL', apply(B, [-0.12, e * 0.12, 0.0]), an, 0.2, 0.2, [0.75, e * 0.75, 0.55]); R.add('angFoot', place(...an, f[2] * 5, e * 0.3));
        let g = plant(s, q, e > 0 ? 3 : 2, 0.26, e * 0.19, e > 0 ? 0 : 1, { reach: 0.19, lift: 0.1 }), t = [g[0] - 0.02, g[1], g[2] + 0.115]; const own = e > 0 ? st : st * 0.55; t = m3(m3(t, [0.2, e * 0.34, h + 0.32], w), [0.48, e * 0.05, h - 0.02], own); if (die) t = m3(t, [0.3, e * 0.36, 0.1], die); R.limb('angArm', 'angHand', apply(B, [0.07, e * 0.14, 0.04]), t, 0.16, 0.145, [-0.7, e * 0.8, 0.3]);
      }
      const H = mul(B, place(0.13, 0, 0.09, -0.02 - w * 0.5 + st * 0.3 - air * 0.25 + sin(q.time * 1.3 + s.seed) * 0.03 + die * 0.25, s.look * 0.55 * (1 - die), sin(q.time * 0.8 + s.seed) * 0.05)); R.add('angHead', H); R.add('angJaw', mul(H, place(0.0, 0, 0.0, 0.2 + max(0, sin(q.time * 1.2 + s.seed)) * 0.09 + w * 0.6 + air * 0.6 - st * 0.18 + die * 0.4)));
      // the rod springs as it moves, and the light swings on the end of it
      const at = chain(R, apply(H, [0.08, 0, 0.17]), 8, 0.096, (i) => [s.look * 0.3 - s.turn * 0.05 * i + sin(q.time * 1.9 - i * 0.5 + s.seed) * 0.06 * i, mix(1.75 - i * 0.33 + sin(q.time * 2.3 - i * 0.45 + s.seed) * 0.07 - w * 0.3 + s.tilt * 0.4 - s.vf * 0.03, -0.1, die)], 'rod', 'rod', { thin: 0.35, pole: [0, 1, 0] }), lx = sin(q.time * 2.6 + s.seed) * 0.03; R.add('lure', bone(at, [at[0] + lx, at[1] + lx, at[2] - 0.1], 0.1), { gk: R.gk * (1 - die * 0.8) * (1.2 + 0.25 * sin(q.time * 3.1)) }); m._lure = apply(R.root, [at[0], at[1], at[2] - 0.06]);
    },
    officer(R, m, q, s) {
      const go = (k, on, r) => (s[k] = mix(s[k] || 0, on ? 1 : 0, min(1, s.dt * r))), f = m.state === 'slam' ? sm(m.t * 1.2) : 0, down = s.slam = m.state === 'slam' ? 0 : max(0, (s.wasSlam ? 1 : s.slam || 0) - s.dt * 2.4), call = go('call', m.state === 'call', 8), aim = go('aim', m.state === 'aim', 9), live = go('live', m.state === 'surge', 5); s.wasSlam = m.state === 'slam'; s.shot = m.state === 'aim' ? 0 : (s.shot ?? 9) + s.dt;
      const w = max(s.w, f), st = max(blow(s), sm(down * 1.6)), die = q.die, shake = sin(q.time * 47) * 0.012 * live, T = biped(R, s, q, { thigh: 'offThigh', shin: 'offShin', boot: 'offBoot', torso: 'offTorso', H: 0.44, hip: 0.105, out: 0.16, ank: 0.058, L1: 0.205, L2: 0.19, S: 0.96, D: 0.58, lift: 0.085, lean: 0.06, bob: 0.018, rock: 0.09, twist: 0.1, toe: 0.24, stagger: 0.05, crouch: 0.015 + aim * 0.05 + st * 0.04, yaw: w * 0.32 - st * 0.5 - aim * 0.5, pitch: -w * 0.2 + st * 0.3 - call * 0.2 - live * 0.22 + aim * 0.1 + sin(q.time * 1.5) * 0.012 + shake }), S = apply(T, [0, 0, 0.36]), sw = cos(s.ph) * s.mv;
      R.add('offHelm', mul(T, place(0.006, 0, 0.428, 0.04 - call * 0.35 - live * 0.4 + die * 0.3, s.look * 0.8 * (1 - die) + aim * 0.45 - w * 0.25 + st * 0.4, sin(q.time * 1.1 + s.seed) * 0.03 + shake * 2)), { gk: R.gk * (1 + live * 2.5) });
      const up = max(call, live); let hr = m3(m3([S[0] + 0.24 - sw * 0.05, 0.33, S[2] - 0.26], [S[0] - 0.03, 0.3, S[2] + 0.3], w), [S[0] + 0.34, 0.08, S[2] - 0.3], st); hr = m3(hr, [S[0] + 0.08, 0.32, S[2] + 0.36], up); if (die) hr = m3(hr, [S[0] + 0.05, 0.5, S[2]], die); const an = mix(mix(mix(0.62 + sw * 0.1, 2.3, w), -0.35, st), 1.5, up) + shake * 3;
      hr = arm(R, T, 1, [0, 0.245, 0.34], hr, 'offUarm', 'offFarm', 0.205, 0.205, [-0.4, 0.8, -0.4]); R.add('offSign', handMat(hr, die ? [0.5, 0.85, -0.04] : [cos(an), -0.2, sin(an)], die ? [1, 0, 0] : [0, 1, 0]), { tint: WHITE, glow: WHITE });
      // The arm with the winch. Once it has fired, the hook is out there on its chain
      let hl = m3([S[0] + 0.25 + sw * 0.05, -0.33, S[2] - 0.27 + sin(q.time * 1.5) * 0.012], [S[0] + 0.3, -0.3, S[2] - 0.05], max(w * 0.6, st * 0.5)); hl = m3(hl, [S[0] + 0.4, -0.12, S[2] - 0.04], aim); hl = m3(hl, [S[0] + 0.14, -0.38, S[2] + 0.28], up); if (die) hl = m3(hl, [S[0] + 0.08, -0.5, S[2] + 0.04], die); const sh = [0, -0.245, 0.34], pole = [-0.4, -0.8, -0.4]; hl = arm(R, T, -1, sh, hl, 'offUarm', 'offWinch', 0.205, 0.205, pole);
      const j = joint(apply(T, sh), hl, 0.205, 0.205, pole), d = hl.map((v, i) => (v - j[i]) / 0.205); if (s.shot > 1.3 || m.state === 'aim') R.add('anchor', handMat(hl.map((v, i) => v + d[i] * 0.24), d), { tint: WHITE, glow: WHITE }); m._winch = apply(R.root, hl.map((v, i) => v + d[i] * 0.12)); m._lamp = apply(R.root, apply(T, [0.2, 0, 0.6]));
    },
  };
};
