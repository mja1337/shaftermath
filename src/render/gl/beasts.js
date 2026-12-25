// How the swarm moves. Nothing here is a recorded animation: each creature carries a little physical state (speed, turning,
// recoil, where its feet are planted) and its pose is worked out from that every frame, so it starts, stops, turns and falls smoothly.
import { mat, mul, apply, place, bone, joint, lin } from './core.js';
import { handMat, stride } from './rig.js';
import { calm } from '../../game/senses.js';
import { angleDiff } from '../../core/util.js';
import { TIDE_POSE, TIDE_WALK, TIDE_FALL } from './tidebeasts.js';
import { OFFICE_POSE, OFFICE_WALK, OFFICE_FALL } from './officebeasts.js';
import { SEAM_POSE, SEAM_WALK, SEAM_FALL } from './seambeasts.js';
import { KETTLE_POSE, KETTLE_WALK, KETTLE_FALL } from './kettlebeasts.js';

const { sin, cos, PI, abs, max, min, hypot, exp } = Math, TAU = PI * 2, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), mix = (a, b, t) => a + (b - a) * t, sm = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }, m3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const stretch = (M, x, y, z) => mul(M, [x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0]), WHITE = [1, 1, 1];
const mirror = (M) => { M[1] *= -1; M[5] *= -1; M[9] *= -1; return M; };

// ---------- the state behind each pose ----------
const souls = new WeakMap(), WALK = { bug: 1.1, spitter: 1.1, husk: 0.92, bloater: 0.62, loader: 0.86, stalker: 1.3, sac: 1, cutter: 1.18, foreman: 0.98, ...TIDE_WALK, ...OFFICE_WALK, ...SEAM_WALK, ...KETTLE_WALK };
function soul(m, time, foe, size) {
  let s = souls.get(m); if (!s) { const r = Math.random; souls.set(m, s = { t: time, x: m.x, y: m.y, pf: m.face, clock: r() * 20, ph: r() * TAU, vf: 0, vs: 0, mv: 0, turn: 0, tilt: 0, tiltV: 0, roll: 0, rollV: 0, look: 0, since: 9, w: 0, was: false, flash: 0, feet: [], seed: r() * 9, big: 0.96 + r() * 0.09, tone: [0.9 + r() * 0.24, 0.9 + r() * 0.2, 0.88 + r() * 0.24] }); }
  const dt = clamp(time - s.t, 0, 0.05); s.t = time; s.dt = m.frozen > 0 ? 0 : dt * (m.slow > 0 ? 0.65 : 1); s.still = m.stun > 0;
  if (dt <= 0) return s;
  const dx = m.x - s.x, dy = m.y - s.y, c = cos(m.face), n = sin(m.face), jump = hypot(dx, dy) > 1.1; s.x = m.x; s.y = m.y; s.jump = jump;
  const f = jump ? 0 : (dx * c + dy * n) / size, e = 1 - exp(-dt * 11); s.vf += (f / dt - s.vf) * e; s.vs += ((jump ? 0 : (dy * c - dx * n) / size) / dt - s.vs) * e; s.turn += (clamp(angleDiff(s.pf, m.face) / dt, -7, 7) - s.turn) * e; s.pf = m.face;
  const go = clamp((hypot(s.vf, s.vs) - 0.12) * 2.2, 0, 1); s.mv += (go - s.mv) * (1 - exp(-dt * 9)); s.ph += (f / WALK[m.def.look]) * TAU; s.clock += s.dt;
  // a hit knocks it back on its heels, then it steadies
  if (m.flash > s.flash + 0.02 && foe) { const a = Math.atan2(m.y - foe.y, m.x - foe.x) - m.face, k = 5.2 / Math.sqrt(m.def.size); s.tiltV += cos(a) * k; s.rollV -= sin(a) * k + (Math.random() - 0.5) * k; } s.flash = m.flash;
  s.tiltV += (-s.tilt * 130 - s.tiltV * 11) * dt; s.tilt = clamp(s.tilt + s.tiltV * dt, -0.6, 0.6); s.rollV += (-s.roll * 130 - s.rollV * 11) * dt; s.roll = clamp(s.roll + s.rollV * dt, -0.6, 0.6);
  const at = foe && !foe.dead ? clamp(angleDiff(m.face, Math.atan2(foe.y - m.y, foe.x - m.x)), -0.95, 0.95) : 0; s.look += ((calm(m) ? 0 : at) - s.look) * (1 - exp(-dt * 7));
  if (m.def.lurks || m.def.burrows) s.up = m.hidden ? 0 : min(1, (s.up ?? 1) + dt * 2.6);
  // wind-up and blow
  const wind = m.state === 'wind'; s.since += dt; if (s.was && !wind) s.since = 0; s.was = wind; s.w = wind ? max(s.w * 0.9, sm(m.t / max(0.01, m.def.wind))) : max(0, s.w - dt * 7);
  return s;
}
/** 0 to 1 and back: how far through the blow it is. */
const blow = (s) => (s.since < 0.08 ? sm(s.since / 0.08) : 1 - sm((s.since - 0.2) / 0.34));

/** A foot that stays where it was put until the body has moved on, then swings to a new spot. */
function plant(s, q, i, hx, hy, g, o) {
  const k = q.size, c = cos(q.face), n = sin(q.face), sp = hypot(s.vf, s.vs), lead = min(1, sp / 1.5) * o.reach * 0.85, ux = sp > 0.05 ? s.vf / sp : 0, uy = sp > 0.05 ? s.vs / sp : 0, wp = (x, y) => [q.x + (x * c - y * n) * k, q.y + (x * n + y * c) * k];
  let f = s.feet[i]; const h = wp(hx, hy); if (!f || s.jump || hypot(f.x - h[0], f.y - h[1]) > k * 0.8) f = s.feet[i] = { x: h[0], y: h[1], a: 0, b: 0, t: 1, g, z: 0 };
  if (q.air > 0) { f.x = h[0]; f.y = h[1]; f.t = 1; return [hx * 0.85 - 0.05, hy * 0.7, 0.06 + 0.05 * sin(q.time * 20 + i)]; }
  if (f.t >= 1) { const d = hypot(f.x - h[0], f.y - h[1]) / k; if (d > o.reach * 1.7 || (d > (sp > 0.2 ? o.reach : o.reach * 0.45) && !s.feet.some((r) => r && r.g !== g && r.t < 0.7))) { f.t = 0; f.a = f.x; f.b = f.y; } }
  if (f.t < 1) { f.t = min(1, f.t + s.dt / clamp((o.reach * 0.9) / max(sp, 0.9), 0.055, 0.17)); const w = wp(hx + ux * lead, hy + uy * lead), e = sm(f.t); f.x = mix(f.a, w[0], e); f.y = mix(f.b, w[1], e); f.z = sin(f.t * PI) * o.lift; } else f.z = 0;
  const X = (f.x - q.x) / k, Y = (f.y - q.y) / k; return [X * c + Y * n, Y * c - X * n, f.z];
}
/** Chain of pieces from a, each heading a little further round than the last. dir(i) gives [round, up]. */
function chain(R, a, n, len, dir, seg, tip, o = {}) {
  for (let i = 0; i < n; i++) { const [y, p] = dir(i), l = i === n - 1 ? o.last || len : len, b = [a[0] + cos(p) * cos(y) * l, a[1] + cos(p) * sin(y) * l, a[2] + sin(p) * l]; R.add(i === n - 1 ? tip : seg, bone(a, b, l, o.pole || [0, 0, -1], (o.w || 1) * (1 - (i / n) * (o.thin ?? 0.35)))); a = b; } return a;
}

/** Legs, hips and chest of anything that walks upright. Returns where the chest is. */
function biped(R, s, q, p) {
  const v = s.mv * (1 - q.die), ph = s.ph, D = p.D ?? 0.5, stance = ph - PI * D, H = p.H - v * (p.dip ?? 0.012) + cos(stance * 2) * (p.bob ?? 0.014) * v - (p.crouch || 0) + sin(q.time * 2.1 + s.seed) * 0.004 * (1 - v) - q.die * (p.H - p.ank) * 0.06, step = min(1, abs(s.turn) / 2.5) * (1 - v);
  for (const e of [-1, 1]) {
    const [fx, fz, fp] = stride(ph + (e > 0 ? 0 : PI * (p.limp ? 0.86 : 1)), p.S, D, p.lift * (p.limp && e < 0 ? 0.5 : 1)), z = fz * v + max(0, sin(q.time * 10 + (e > 0 ? 0 : PI))) * 0.045 * step, pt = fp * v + q.die * (0.5 + e * 0.15), a = [mix(e * (p.stagger ?? 0.03), fx, v) + (p.fx || 0) + q.die * (0.03 + e * 0.05), e * mix(p.out, p.out + 0.035, q.die), p.ank + z + max(0, pt) * 0.04 * (1 - q.die) + q.die * (0.02 + e * 0.02)];
    R.limb(p.thigh, p.shin, [0, e * p.hip, H - 0.012], a, p.L1, p.L2, [1, e * (0.16 + q.die * 0.4), 0]); R.add(p.boot, place(a[0], a[1], a[2], pt, e * (p.toe ?? 0.14)));
  }
  const T = place(p.back || 0, sin(stance + PI / 2) * (p.sway ?? 0.016) * v, H, (p.lean + min(0.16, s.vf * 0.035)) * (1 - q.die) + s.tilt + (p.pitch || 0), cos(ph) * (p.twist ?? 0.14) * v + (p.yaw || 0), -sin(stance + PI / 2) * (p.rock ?? 0.045) * v - s.turn * 0.025 + s.roll + (p.roll || 0));
  R.add(p.torso, T); return T;
}
const arm = (R, T, side, sh, hand, up, low, l1, l2, pole) => { const a = apply(T, sh), d = hypot(hand[0] - a[0], hand[1] - a[1], hand[2] - a[2]), L = l1 + l2 - 0.004; if (d > L) hand = hand.map((v, i) => a[i] + ((v - a[i]) * L) / d); R.limb(up, low, a, hand, l1, l2, pole || [-0.5, side * 0.75, -0.55]); return hand; };

// ---------- one pose for each kind ----------
const POSE = {
  bug(R, m, q, s) {
    const st = blow(s), w = s.w, die = q.die, bz = sin(q.time * 6 + s.seed) * 0.005, h = mix(0.2, 0.15, die) + bz + abs(sin(s.ph * 2)) * 0.012 * s.mv + w * 0.03, B = place(-w * 0.05 + st * 0.05, 0, h, -w * 0.34 + st * 0.2 + s.tilt * 0.8 - s.vf * 0.012, sin(s.ph) * 0.07 * s.mv, s.roll - s.turn * 0.03); R.add('bugBody', B);
    [[0.15, 0.27, 0.06, 0], [-0.17, 0.29, -0.07, 1]].forEach(([x, y, ax, g], i) => { for (const e of [-1, 1]) { let f = plant(s, q, i * 2 + (e > 0 ? 1 : 0), x, y * e, (g + (e > 0 ? 1 : 0)) % 2, { reach: 0.17, lift: 0.075 }); if (die) f = m3(f, [x * 0.55, e * 0.1, h - 0.17 + sin(q.time * 30 + i * 2 + e) * 0.02 * q.twitch], die); R.limb('legU', 'legL', apply(B, [ax, e * 0.074, -0.004]), f, 0.2, 0.265, [0, e * 0.4, die ? -0.4 : 1]); } });
    const H = mul(B, place(0.135, 0, 0.018, -w * 0.15 + st * 0.2 + sin(q.time * 2.7 + s.seed) * 0.05 + die * 0.5, s.look * 0.7 * (1 - die) + sin(q.time * 1.9 + s.seed) * 0.08, sin(q.time * 1.3 + s.seed) * 0.12)); R.add('bugHead', H);
    const op = 0.2 + w * 0.75 - st * 0.3 + max(0, sin(q.time * 11 + s.seed)) * 0.13 * (1 - die) + die * 0.4; for (const e of [-1, 1]) { const J = place(0.105, e * 0.03, -0.02, 0, e * op); R.add('bugJaw', mul(H, e < 0 ? mirror(J) : J)); }
    for (const e of [-1, 1]) { const a = apply(B, [0.1, e * 0.066, -0.008]), wob = sin(q.time * 3.1 + e + s.seed) * 0.014, t = m3(m3([0.26, e * 0.075, h - 0.075 + wob], [0.17, e * 0.14, h + 0.17], w), [0.385, e * 0.035, h - 0.11], st); R.limb('bugHookU', 'bugHookL', a, die ? m3(t, [0.17, e * 0.05, h - 0.12], die) : t, 0.15, 0.2, [0.15, e * 0.7, die ? 0.2 : 1]); }
  },
  spitter(R, m, q, s) {
    const st = blow(s), w = s.w, die = q.die, h = mix(0.33, 0.2, die) + sin(q.time * 2.6 + s.seed) * 0.008 - w * 0.03 + abs(sin(s.ph * 2)) * 0.012 * s.mv, B = place(-w * 0.05 + st * 0.03, 0, h, w * 0.16 - st * 0.12 + s.tilt * 0.7, sin(s.ph) * 0.06 * s.mv, s.roll - s.turn * 0.03), br = 1 + sin(q.time * 2.6 + s.seed) * 0.012 + w * 0.05; R.add('spitBody', stretch(B, 1, br, br));
    [[0.2, 0.3, 0.1, 0.095, 0], [-0.3, 0.31, -0.2, 0.1, 1]].forEach(([x, y, ax, ay, g], i) => { for (const e of [-1, 1]) { let f = plant(s, q, i * 2 + (e > 0 ? 1 : 0), x, y * e, (g + (e > 0 ? 1 : 0)) % 2, { reach: 0.19, lift: 0.085 }); if (die) f = m3(f, [x * 0.7, e * 0.36, h - 0.16], die); R.limb('spitU', 'spitL', apply(B, [ax, e * ay, 0]), f, 0.2, 0.265, [i ? -0.1 : 0.1, e * 0.45, 1]); } });
    // neck: a smooth curve from the shoulders to the head
    const a = apply(B, [0.14, 0, 0.065]), sway = sin(q.time * 1.6 + s.seed) * 0.03 * (1 - die) + s.look * 0.05, z = die ? mix(h + 0.3, 0.09, die) : h + 0.3 + sin(q.time * 2.2 + s.seed) * 0.012 + w * 0.09 - st * 0.12, e = [0.3 - w * 0.17 + st * 0.14 + die * 0.1, sway, z], c1 = [a[0] + 0.11, a[1] + sway * 0.2, a[2] + 0.06 * (1 - die)], c2 = [e[0] - 0.13, e[1] - sway * 0.4, e[2] - 0.02], P = (t) => [0, 1, 2].map((i) => (1 - t) ** 3 * a[i] + 3 * (1 - t) ** 2 * t * c1[i] + 3 * (1 - t) * t * t * c2[i] + t ** 3 * e[i]);
    for (let i = 0; i < 4; i++) R.add('neckSeg', bone(P((i + 1) / 4), P(i / 4), 0.078, [1, 0, -0.3], 1.1 - (3 - i) * 0.03));
    const H = place(e[0] - 0.02, e[1], e[2], 0.12 - w * 0.6 + st * 0.5 + s.tilt * 0.6, s.look * 0.8 * (1 - die) + sin(q.time * 1.1 + s.seed) * 0.1, sin(q.time * 0.9 + s.seed) * 0.1 + die * 0.9); R.add('spitHead', H); R.add('spitJaw', mul(H, place(0.04, 0, -0.022, 0.1 + w * 0.6 + st * 0.45 + max(0, sin(q.time * 1.7 + s.seed)) * 0.08 + die * 0.4)));
  },
  husk(R, m, q, s) {
    const st = blow(s), w = s.w, die = q.die, T = biped(R, s, q, { thigh: 'huskThigh', shin: 'huskShin', boot: 'huskBoot', torso: 'huskTorso', H: 0.452, hip: 0.066, out: 0.084, ank: 0.044, L1: 0.225, L2: 0.205, S: 0.92, D: 0.5, lift: 0.075, lean: 0.2, limp: 1, rock: 0.09, sway: 0.024, yaw: w * 0.45 - st * 0.65, pitch: -w * 0.14 + st * 0.22 }), S = apply(T, [0, 0, 0.3]), drag = sin(s.ph) * 0.05 * s.mv;
    R.add('huskHead', mul(T, place(0.036, 0, 0.352, -0.12 - w * 0.12 + sin(q.time * 1.3 + s.seed) * 0.06 + die * 0.3, s.look * 0.8 * (1 - die) - w * 0.4 + st * 0.5, 0.12 * sin(q.time * 0.8 + s.seed) + 0.1 + die * 0.4)));
    const loose = sin(q.time * 1.9 + s.seed), claw = m3(m3([S[0] + 0.2 + drag, 0.2, S[2] - 0.2 + loose * 0.015], [S[0] - 0.13, 0.34, S[2] + 0.17], w), [S[0] + 0.33, -0.06, S[2] - 0.24], st), hand = m3([S[0] + 0.26 - drag, -0.13 + loose * 0.012, S[2] - 0.08 + sin(q.time * 2.3 + s.seed) * 0.02], [S[0] + 0.12, -0.24, S[2] - 0.24], max(w, st));
    arm(R, T, 1, [-0.01, 0.165, 0.298], die ? m3(claw, [S[0] - 0.02, 0.42, S[2] - 0.05], die) : claw, 'clawUarm', 'clawFarm', 0.17, 0.19); arm(R, T, -1, [0, -0.16, 0.288], die ? m3(hand, [S[0] + 0.02, -0.4, S[2] + 0.08], die) : hand, 'huskUarm', 'huskFarm', 0.17, 0.175, [-0.4, -0.7, -0.6]);
    [[-0.1, 0.07, 0.29, 2.15, 0.1], [-0.1, -0.03, 0.22, 4.0, -0.15]].forEach(([x, y, z, az, up], j) => chain(R, apply(T, [x, y, z]), 3, 0.095, (i) => [az - s.turn * 0.09 * (i + 1) + sin(q.time * 2.6 - i * 0.95 + j * 2 + s.seed) * (0.2 + i * 0.16), up + 0.35 - i * 0.3 + sin(q.time * 1.9 - i * 0.8 + j + s.seed) * 0.28 + s.mv * 0.1 - die * 0.6], 'whip', 'whipTip', { last: 0.12, w: 0.95, pole: [0, 0, 1] }));
  },
  bloater(R, m, q, s) {
    const w = s.w, v = s.mv, wob = sin(q.time * 7.5 + s.seed) * 0.012 * v, br = 1 + sin(q.time * 2.4 + s.seed) * 0.014 + w * 0.2 + sin(q.time * 40) * 0.012 * w, D = 0.62, stance = s.ph - PI * D, H = 0.3;
    for (const e of [-1, 1]) { const [fx, fz, fp] = stride(s.ph + (e > 0 ? 0 : PI), 0.62, D, 0.07), a = [mix(e * 0.02, fx, v) + 0.02, e * 0.145, 0.057 + fz * v]; R.limb('bloatThigh', 'bloatShin', [0, e * 0.13, H + fz * v * 0.4], a, 0.15, 0.11, [1, e * 0.3, 0]); R.add('bloatBoot', place(a[0], a[1], a[2], fp * v * 0.7, e * 0.2)); }
    const roll = -sin(stance + PI / 2) * 0.13 * v + s.roll * 0.7 - s.turn * 0.03, B = place(-0.02, sin(stance + PI / 2) * 0.03 * v, 0.5 + abs(sin(s.ph)) * 0.022 * v, 0.05 + s.tilt * 0.8 - w * 0.12, cos(s.ph) * 0.1 * v, roll); R.add('bloatBody', stretch(B, br * (1 - wob), br, br * (1 + wob)));
    const th = 1 + sin(q.time * 4.8 + s.seed) * 0.022 + w * 0.05; R.add('bloatSacs', stretch(B, br * th, br * th, br * th), { gk: R.gk * (0.8 + 0.3 * sin(q.time * 4.8 + s.seed) + w * 0.9) });
    R.add('bloatHead', mul(B, place(0.1 + w * 0.03, 0, 0.33 * br, 0.1 - w * 0.35 + sin(q.time * 1.6 + s.seed) * 0.05, s.look * 0.7, -roll * 0.6 + sin(q.time * 1.1 + s.seed) * 0.06)));
    for (const e of [-1, 1]) { const sw = sin(s.ph + (e > 0 ? PI : 0)) * 0.07 * v; arm(R, B, e, [0.03, e * 0.255 * br, 0.19], m3([0.27 + sw, e * 0.31, 0.5 + sin(q.time * 2.1 + e + s.seed) * 0.02], [0.18, e * 0.44, 0.92], w), 'bloatUarm', 'bloatFarm', 0.17, 0.19, [-0.3, e, -0.4]); }
  },
  loader(R, m, q, s) {
    const st = blow(s), w = s.w, die = q.die, T = biped(R, s, q, { thigh: 'loadThigh', shin: 'loadShin', boot: 'loadFoot', torso: 'loadTorso', H: 0.448, hip: 0.13, out: 0.165, ank: 0.032, L1: 0.22, L2: 0.205, S: 0.86, D: 0.62, lift: 0.085, lean: 0.03, bob: 0.01, rock: 0.05, twist: 0.08, toe: 0.06, crouch: 0.02 + w * 0.05 + die * 0.17, yaw: w * 0.24 - st * 0.35, pitch: -w * 0.1 + st * 0.2 + die * 0.42 }), rat = sin(q.time * 34) * 0.0016 * (1 - die);
    R.add('loadHead', mul(T, place(0.03, rat, 0.392, die * 0.3, s.look * 0.9 * (1 - die) + sin(q.time * 0.9 + s.seed) * 0.25)));
    const S = apply(T, [0, 0, 0.3]); for (const e of [-1, 1]) { const lead = e > 0 ? 1 : 0.55, idle = [S[0] + 0.25 + sin(s.ph + (e > 0 ? PI : 0)) * 0.05 * s.mv, e * 0.31, S[2] - 0.25 + sin(q.time * 1.7 + e) * 0.01], t = m3(m3(idle, [S[0] + 0.08, e * 0.36, S[2] + 0.23 * lead], w), [S[0] + 0.4, e * 0.12, S[2] - 0.22], st); arm(R, T, e, [0, e * 0.275, 0.3], die ? m3(t, [S[0] + 0.16, e * 0.34, 0.33], die) : t, 'loadUarm', 'loadFarm', 0.19, 0.2, [-0.6, e * 0.45, -0.6]); }
  },
  stalker(R, m, q, s) {
    const st = blow(s), w = s.w, die = q.die, air = q.air, h = mix(0.37, 0.16, die) + abs(sin(s.ph)) * 0.018 * s.mv - w * 0.05 + sin(q.time * 1.9 + s.seed) * 0.006, B = place(-w * 0.06 + st * 0.06, 0, h, 0.02 - w * 0.12 + st * 0.18 + s.tilt * 0.8 - air * 0.35 + s.vf * 0.01, sin(s.ph) * 0.08 * s.mv, s.roll - s.turn * 0.045); R.add('stalkTorso', B);
    for (const e of [-1, 1]) {
      let f = plant(s, q, e > 0 ? 1 : 0, 0.0, e * 0.115, e > 0 ? 1 : 0, { reach: 0.2, lift: 0.1 }); if (die) f = m3(f, [-0.06, e * 0.26, h - 0.1], die); const up = f[2] / 0.1, hip = apply(B, [-0.075, e * 0.07, 0.0]), hk = [f[0] - 0.085 - up * 0.03, f[1], f[2] + 0.165 - up * 0.02], kn = joint(hip, hk, 0.2, 0.185, [1, e * 0.25, 0.25]);
      R.add('hockU', bone(hip, kn, 0.2)); R.add('hockL', bone(kn, hk, 0.19, [-1, 0, 0.2])); R.add('hockL', bone(hk, [f[0], f[1], f[2] + 0.018], 0.19, [1, 0, 0], 0.8)); R.add('stalkFoot', place(f[0], f[1], f[2] + 0.024, up * 0.75 + die * 0.6, e * 0.12));
    }
    const H = mul(B, place(0.25, 0, 0.19, -0.05 + w * 0.2 - st * 0.1 + air * 0.3 + sin(q.time * 1.7 + s.seed) * 0.05 + die * 0.4, s.look * 0.85 * (1 - die) + sin(q.time * 1.2 + s.seed) * 0.08, sin(q.time * 0.8 + s.seed) * 0.1)); R.add('stalkHead', H); R.add('stalkJaw', mul(H, place(0.015, 0, -0.022, 0.08 + w * 0.5 + air * 0.5 + max(0, sin(q.time * 1.4 + s.seed)) * 0.1 + die * 0.35)));
    chain(R, apply(B, [-0.17, 0, 0.005]), 6, 0.118, (i) => [PI + (s.big > 1 ? 1 : -1) * (0.55 - i * 0.05) - s.turn * 0.07 * (i + 1) + sin(q.time * 2.1 - i * 0.75 + s.seed) * (0.09 + i * 0.045) * (1 - die * 0.8), -0.05 + i * 0.21 * (1 - die * 1.1) + sin(q.time * 1.5 - i * 0.5 + s.seed) * 0.06 + w * (0.1 + i * 0.05) + air * 0.1], 'tail', 'tailTip', { last: 0.2, thin: 0.42 });
    for (const e of [-1, 1]) { // folded like a mantis, then thrown forwards one after the other
      const a = apply(B, [0.15, e * 0.095, 0.1]), own = e > 0 ? st : sm(st * 1.6 - 0.6), re = max(w, air), el = m3(m3([a[0] + 0.1, a[1] + e * 0.1, a[2] + 0.085 + sin(q.time * 2 + e + s.seed) * 0.01], [a[0] - 0.02, a[1] + e * 0.11, a[2] + 0.17], re), [a[0] + 0.18, a[1] + e * 0.03, a[2] + 0.02], own), L = hypot(el[0] - a[0], el[1] - a[1], el[2] - a[2]); const E = el.map((v, i) => a[i] + ((v - a[i]) * 0.2) / L), D = die ? m3(E, [a[0] + 0.06, a[1] + e * 0.19, a[2] - 0.02], die) : E;
      R.add('scytheU', bone(a, D, 0.2, [0.4, e, 0.6])); R.add('scytheL', place(D[0], D[1], D[2], -0.42 - re * 0.95 + own * 0.75 + sin(q.time * 2.3 + e + s.seed) * 0.05 - die * 0.5, -e * (0.22 - own * 0.35)));
    }
  },
  sac(R, m, q, s) {
    const die = q.die, hurry = m.cd < 0.8 && m.state !== 'sleep' ? 1 : 0, p = sin(q.time * (2.3 + hurry * 9) + s.seed), b = 1 + p * (0.028 + hurry * 0.03), z = (1.02 - p * 0.02) * mix(1, 0.24, die), y = b * mix(1, 1.16, die); R.add('sac', stretch(place(0, 0, 0, s.tilt * 0.35, s.seed, s.roll * 0.35), y, y, z), { gk: R.gk * (1 + p * 0.18 + hurry * 0.5) });
    for (let j = 0; j < 4; j++) { const a = s.seed + j * 1.57 + 0.5; chain(R, [cos(a) * 0.27, sin(a) * 0.27, 0.12 * (1 - die * 0.6)], 4, 0.115, (i) => [a + sin(q.time * 1.5 - i * 0.8 + j * 2.1) * (0.18 + i * 0.16), (1.15 - i * 0.12 + sin(q.time * 1.2 - i * 0.7 + j) * 0.24) * (1 - die) - die * 0.1], 'whip', 'whipTip', { last: 0.14, w: 1.35, pole: [cos(a), sin(a), 0.2] }); }
  },
  cutter(R, m, q, s) {
    const st = blow(s), w = s.w, die = q.die, T = biped(R, s, q, { thigh: 'cutThigh', shin: 'cutShin', boot: 'cutBoot', torso: 'cutTorso', H: 0.462, hip: 0.08, out: 0.1, ank: 0.044, L1: 0.225, L2: 0.205, S: 1.18, D: 0.42, lift: 0.1, lean: 0.11, bob: 0.018, rock: 0.06, yaw: w * 0.55 - st * 0.8, pitch: -w * 0.16 + st * 0.3 }), S = apply(T, [0, 0, 0.31]), sw = cos(s.ph) * s.mv;
    R.add('cutHead', mul(T, place(0.028, 0, 0.385, -0.08 + w * 0.05 + sin(q.time * 1.1 + s.seed) * 0.04 + die * 0.3, s.look * 0.7 * (1 - die) - w * 0.45 + st * 0.6, 0.05 * sin(q.time * 0.7 + s.seed) + sw * 0.05)));
    let hand = m3(m3([S[0] + 0.15 - sw * 0.1, 0.25, S[2] - 0.22], [S[0] - 0.06, 0.24, S[2] + 0.24], w), [S[0] + 0.3, -0.04, S[2] - 0.22], st); const an = mix(mix(0.95 + sw * 0.15, 2.35, w), -0.6, st), yaw = mix(mix(0.12, 0.3, w), -0.75, st);
    hand = arm(R, T, 1, [0, 0.2, 0.3], die ? m3(hand, [S[0], 0.44, S[2] - 0.02], die) : hand, 'cutUarm', 'cutFarm', 0.18, 0.18); const d = die ? [0.4, 0.9, -0.05] : [cos(an) * cos(yaw), cos(an) * sin(yaw), sin(an)]; R.add('cleaver', handMat([hand[0] + d[0] * 0.015, hand[1], hand[2]], d, die ? [0, 0, 1] : [-sin(an), 0, cos(an)]), { tint: WHITE, glow: WHITE });
    const off = m3([S[0] + 0.12 + sw * 0.13, -0.27, S[2] - 0.24], [S[0] + 0.24, -0.2, S[2] - 0.03], max(w, st)); arm(R, T, -1, [0, -0.2, 0.3], die ? m3(off, [S[0] + 0.05, -0.44, S[2] + 0.06], die) : off, 'cutUarm', 'cutFarm', 0.18, 0.18);
  },
  foreman(R, m, q, s) {
    const f = m.state === 'slam' ? sm(m.t * 1.25) : 0, down = s.slam = m.state === 'slam' ? 0 : max(0, (s.wasSlam ? 1 : s.slam || 0) - s.dt * 2.6), call = s.call = mix(s.call || 0, m.state === 'call' ? 1 : 0, min(1, s.dt * 8)), aim = s.aim = mix(s.aim || 0, m.state === 'aim' ? 1 : 0, min(1, s.dt * 9)), rush = s.rush = mix(s.rush || 0, m.state === 'rush' ? 1 : 0, min(1, s.dt * 12)); s.wasSlam = m.state === 'slam';
    const w = max(s.w, f, aim * 0.7), st = max(blow(s), sm(down * 1.6)), die = q.die, breath = sin(q.time * 1.8) * 0.012, T = biped(R, s, q, { thigh: 'foreThigh', shin: 'foreShin', boot: 'foreBoot', torso: 'foreTorso', H: 0.44, hip: 0.11, out: 0.165, ank: 0.058, L1: 0.205, L2: 0.19, S: 0.98, D: 0.56, lift: 0.1, lean: 0.07, bob: 0.016, rock: 0.07, twist: 0.1, toe: 0.22, stagger: 0.05, crouch: 0.02 + aim * 0.05 + rush * 0.04 + st * 0.04, yaw: w * 0.3 - st * 0.45 + aim * 0.15, pitch: -w * 0.2 + st * 0.32 - call * 0.28 + rush * 0.38 + aim * 0.22 + breath }), S = apply(T, [0, 0, 0.36]), sw = cos(s.ph) * s.mv;
    R.add('foreHead', mul(T, place(0.06, 0, 0.485, -0.02 - call * 0.5 - rush * 0.25 + st * 0.1 + sin(q.time * 1.8 + 0.6) * 0.025 + sin(q.time * 31) * 0.03 * call + die * 0.4, s.look * 0.7 * (1 - die) - w * 0.25 + st * 0.3)));
    let hr = m3(m3([S[0] + 0.25 - sw * 0.05, 0.34, S[2] - 0.28], [S[0] - 0.02, 0.3, S[2] + 0.3], w), [S[0] + 0.32, 0.1, S[2] - 0.32], st); hr = m3(hr, [S[0] + 0.2, 0.42, S[2] + 0.22], call); if (rush > 0.01) hr = m3(hr, [S[0] - 0.05, 0.42, S[2] - 0.14], rush); if (die) hr = m3(hr, [S[0] + 0.05, 0.5, S[2]], die); const an = mix(mix(mix(0.45, 2.25, w), -0.35, st), 1.5, call) + rush * 1.6;
    hr = arm(R, T, 1, [0, 0.265, 0.36], hr, 'foreUarm', 'foreFarm', 0.205, 0.215, [-0.4, 0.8, -0.4]); R.add('foreHammer', handMat(hr, die ? [0.5, 0.85, -0.04] : [cos(an), -0.25, sin(an)], die ? [0, 0, 1] : [-sin(an), 0, cos(an)]), { tint: WHITE, glow: WHITE });
    let hl = m3([S[0] + 0.28 + sw * 0.05, -0.36, S[2] - 0.3 + sin(q.time * 1.6) * 0.012], [S[0] + 0.24, -0.4, S[2] + 0.2], call); hl = m3(hl, [S[0] + 0.33, -0.3, S[2] - 0.12], max(w * 0.8, rush)); if (die) hl = m3(hl, [S[0] + 0.08, -0.5, S[2] + 0.04], die); arm(R, T, -1, [0, -0.265, 0.36], hl, 'foreUarm', 'foreClaw', 0.205, 0.195, [-0.4, -0.8, -0.4]);
  },
};

Object.assign(POSE, TIDE_POSE({ blow, plant, chain, biped, arm, stretch, mix, sm, m3, WHITE }), OFFICE_POSE({ blow, biped, arm, stretch, mix, sm, m3, WHITE }), SEAM_POSE({ blow, plant, biped, arm, stretch, mix, sm, m3, WHITE }), KETTLE_POSE({ blow, plant, biped, arm, stretch, mix, sm, m3, WHITE }));

const ELITE = [[1, 1, 1], [0.72, 0.92, 1.5], [1.45, 1.05, 0.6]];
/** Draws one living creature. foe is who it watches. */
export function monster(R, m, time, mv, foe) {
  const d = m.def, base = d.size * (m.elite === 2 ? 1.18 : m.elite ? 1.06 : 1), s = soul(m, time, foe, base), k = d.unique ? base : base * s.big, e = ELITE[m.elite || 0], cold = m.frozen > 0 ? 1 : m.slow > 0 ? 0.4 : 0, hop = (m.hop || 0) / 39.2, calm = m.state === 'sleep' ? 0.75 : 1;
  // It lies where it fell in the water, then gets up. The Angler and the Mole come up out of the floor
  const lie = m.state === 'rise' ? min(sm(m.t / 0.3), 1 - sm((m.t - 0.75) / 0.9)) : 0, rise = d.lurks || d.burrows ? (1 - sm(s.up ?? 1)) * 1.15 : 0;
  R.start(m.x, m.y, hop - rise, m.face, k, { flash: m.flash > 0 ? min(1, m.flash * 7) * 0.3 : 0, rim: m.elite === 2 || d.unique ? [0.42, 0.22, 0.05] : m.elite ? [0.12, 0.26, 0.85] : m.stun > 0 ? [0.8, 0.65, 0.15] : m.copy ? [0.16, 0.3, 0.22] : null, frost: cold, tint: d.unique ? WHITE : s.tone.map((v, i) => v * e[i] * (m.copy ? 1.5 : 1)), glow: lin(d.glow), gk: m.frozen > 0 ? 0.25 : calm * (1 + s.w * 1.3) });
  if (lie > 0) R.root = mul(R.root, place(0, 0, sin(lie * PI / 2) * 0.12, -(PI / 2 - 0.05) * lie));
  POSE[d.look](R, m, { x: m.x, y: m.y, face: m.face, size: k, time: s.clock, die: lie * 0.9, twitch: 0, air: m.state === 'leap' ? min(1, hop * 1.6) : 0 }, s);
}

const FALL = { bug: 'flip', spitter: 'flip', stalker: 'flip', sac: 'sink', loader: 'sink', ...TIDE_FALL, ...OFFICE_FALL, ...SEAM_FALL, ...KETTLE_FALL };
/** Draws one that has just died: it topples, twitches, lies still, then sinks away. Returns false when nothing is left. */
export function fallen(R, c, dt) {
  const { m } = c, d = m.def, s = souls.get(m); if (!s) return false; c.t += dt; const t = c.t, stay = d.unique ? 60 : 16; if (t > stay + 2.5) return false;
  if (c.way === undefined) { c.way = s.tilt + s.tiltV * 0.05 > 0.12 ? 1 : -1; c.spin = (Math.random() - 0.5) * 0.7; c.side = Math.random() < 0.5 ? -1 : 1; s.since = 9; s.w = 0; s.was = false; }
  s.dt = dt; s.clock += dt * max(0, 1 - t * 0.6); s.mv *= exp(-dt * 7); s.turn *= exp(-dt * 6); s.tilt *= exp(-dt * 5); s.roll *= exp(-dt * 5); s.jump = false;
  const how = FALL[d.look] || 'topple', k = d.unique ? d.size : d.size * (m.elite === 2 ? 1.18 : m.elite ? 1.06 : 1) * s.big, T = d.unique ? 0.95 : 0.52, u = min(1, t / T), over = how === 'topple' ? u ** 2.3 : sm(u), hit = max(0, t - T), rebound = Math.abs(sin(hit * 13)) * exp(-hit * 7) * 0.09, sink = max(0, t - stay) * 0.16, glow = max(0, 1 - t * 0.9) * (t < 0.7 ? 0.7 + 0.3 * sin(t * 60) : 1), e = ELITE[m.elite || 0], dim = mix(1, 0.62, min(1, t * 0.8));
  R.start(m.x, m.y, -sink, m.face + c.spin * over, k, { tint: (d.unique ? WHITE : s.tone.map((v, i) => v * e[i])).map((v) => v * dim), glow: lin(d.glow), gk: glow, frost: m.frozen > 0 ? 1 : 0 });
  if (how === 'topple') { const a = (PI / 2 - 0.05) * over - rebound; R.root = mul(R.root, place(-c.way * 0.12 * over, 0, sin(a) * (c.way < 0 ? 0.135 : 0.12), c.way * a, 0, c.side * 0.12 * over)); } else if (how === 'flip') { const small = d.look === 'bug' || d.look === 'nipper', z = small ? 0.13 : 0.17, h = small ? 0.2 : d.look === 'gulper' ? 0.24 : d.look === 'pony' ? 0.42 : 0.33, a = c.side * over * (small ? 2.75 : 1.35); R.root = mul(mul(R.root, place(0, 0, mix(h, z, over) + sin(min(1, u) * PI) * 0.16, 0, 0, a)), place(0, 0, -mix(h, small ? 0.15 : 0.2, over))); }
  POSE[d.look](R, m, { x: m.x, y: m.y, face: m.face, size: k, time: s.clock, die: how === 'topple' ? over : sm(t / (how === 'sink' ? 0.9 : 0.45)), twitch: max(0, 1 - t * 0.7), air: 0 }, s); return true;
}
export const known = (m) => souls.has(m);
