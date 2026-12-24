// How the night shift moves, and everything else in the Deep Seam. Same rules as beasts.js, which hands over its helpers.
import { mat, mul, apply, place, lin } from './core.js';
import { handMat } from './rig.js';

const { sin, cos, PI, max, min, abs } = Math, TAU = PI * 2;
/** How far one full cycle of its walk carries each, in body lengths, and how each falls. */
export const SEAM_WALK = { canary: 1, birdcage: 1, hewer: 0.94, shotfirer: 0.9, pony: 1.2, timberman: 0.74, mole: 0.62, contractor: 1 };
export const SEAM_FALL = { canary: 'sink', birdcage: 'sink', pony: 'flip', contractor: 'sink' };
const LEGS = { thigh: 'pitThigh', shin: 'pitShin', boot: 'pitBoot', H: 0.452, hip: 0.066, out: 0.084, ank: 0.044, L1: 0.225, L2: 0.205 }, POLE = (e) => [-0.5, e * 0.75, -0.55];
const PADS = 18;

export const SEAM_POSE = ({ blow, plant, biped, arm, stretch, mix, sm, m3, WHITE }) => {
  /** Everyone's vest is white cloth, and so is everything's fur: this is what it is dyed. */
  const dye = (R, c, k = 1.5) => lin(c).map((q, i) => q * k * R.tone[i]);
  const own = { tint: WHITE }, go = (s, k, on, r) => (s[k] = mix(s[k] || 0, on ? 1 : 0, min(1, s.dt * r)));
  const slack = (S, e, die, t) => (die ? m3(t, [S[0] + 0.02, e * 0.42, S[2] + 0.03], die) : t);
  const arms = (R, T, w, h, hands) => [1, -1].map((e, i) => arm(R, T, e, [0, e * w, h], hands[i], 'pitUarm', 'pitFarm', 0.17, 0.18, POLE(e)));
  /** Something held in a fist, at an angle in the plane it is swung in. */
  const swung = (R, name, h, an, die, yaw = 0, o = own) => R.add(name, handMat(h, die ? [0.5, 0.85, -0.05] : [cos(an) * cos(yaw), cos(an) * sin(yaw), sin(an)], die ? [0, 0, 1] : [-sin(an), 0, cos(an)]), o);
  return {
    canary(R, m, q, s) { // never still, and always about to tell somebody
      const w = s.w, st = blow(s), die = q.die, call = go(s, 'call', q.time - (s.told ?? -9) < 0.8, 10), up = 1 - sm(die * 1.4); if (m.tell && m.tell !== s.tell) { s.tell = m.tell; s.told = q.time; } R.tone = R.tint; R.tint = dye(R, m.def.color, 1.25);
      const calm = m.state === 'sleep' ? 1 : 0, rate = 26 + w * 14 + call * 12, flap = sin(q.time * rate + s.seed) * (1 - die) * (1 - calm * 0.92), h = mix(0.12, (calm ? 0.17 : 0.98) + sin(q.time * 3.1 + s.seed) * 0.05 * (1 - calm) + w * 0.12 - st * 0.22, up) - flap * 0.02, B = place(-w * 0.08 + st * 0.16, sin(q.time * 2.2 + s.seed) * 0.05 * up * (1 - calm), h, -w * 0.5 + st * 0.6 + s.vf * 0.05 - call * 0.45 + s.tilt, s.look * 0.5 * up, s.roll - s.turn * 0.08 + die * 2.7); R.add('canaryBody', stretch(B, 1.7, 1.7, 1.7));
      for (const e of [-1, 1]) { const a = calm ? 1.2 : flap * 0.95 + 0.25 - w * 0.3 + die * 0.7, W = mul(stretch(B, 1.7, 1.7, 1.7), place(-0.005, e * 0.052, 0.03, 0, calm ? e * 0.9 : 0, e * a)); if (e < 0) { W[1] *= -1; W[5] *= -1; W[9] *= -1; } R.add('canaryWing', W); }
    },
    birdcage(R, m, q, s) { // it rattles when it is about to let another one out
      const die = q.die, near = m.state === 'sleep' ? 0 : 1, hurry = near && m.cd < 0.9 ? 1 : 0, shake = sin(q.time * 38) * 0.014 * hurry * (1 - die), K = 1.12, open = go(s, 'open', hurry || s.since < 0.4, 8), B = place(shake, shake * 0.6, 0, s.tilt * 0.4 + die * 0.3, 0, s.roll * 0.4 + shake + die * 0.45), S = stretch(B, K, K, K * mix(1, 0.62, die)); R.tone = R.tint; R.add('birdcage', S, own);
      R.add('cageDoor', mul(S, place(0.305, -0.098, 0.27, 0, 0.1 + open * 1.7 + sin(q.time * 9) * 0.05 * open + die * 0.8)), own); R.tint = dye(R, m.def.glow, 1.1); if (die > 0.4) return;
      for (let i = 0; i < 3; i++) { const y = -0.15 + i * 0.15, hop = max(0, sin(q.time * (3.1 + i * 0.7) + i * 2 + s.seed)) ** 6 * 0.09 * near; R.add('perched', mul(S, place(i === 1 ? -0.17 : 0, y, (i === 1 ? 0.455 : 0.33) + hop, 0, sin(q.time * 1.3 + i * 2.2) * 0.9 + (i === 1 ? 0 : 0.2), 0, 0.9)), { gk: R.gk * 0.5 }); }
    },
    hewer(R, m, q, s) { // one swing, over and over, since before anybody can remember
      const cut = go(s, 'cut', m.state === 'dig' || m.state === 'sleep', 9), beat = (q.time * (m.state === 'dig' ? 1.82 : 0.62) + s.seed) % 1, lift = beat < 0.62 ? sm(beat / 0.62) : 0, hit = beat >= 0.62 ? 1 - sm((beat - 0.7) / 0.3) : 0, w = max(s.w, lift * cut), st = max(blow(s), hit * cut), die = q.die, sw = sin(s.ph) * s.mv; R.tone = R.tint; R.tint = dye(R, m.def.color, 1.5);
      const T = biped(R, s, q, { ...LEGS, torso: 'hewTorso', S: SEAM_WALK.hewer, D: 0.52, lift: 0.08, lean: 0.13, bob: 0.016, rock: 0.07, twist: 0.15, crouch: 0.02, yaw: w * 0.42 - st * 0.62, pitch: -w * 0.16 + st * 0.34 }), S = apply(T, [0, 0, 0.29]);
      R.add('hewHead', mul(T, place(0.03, 0, 0.355, -0.02 - w * 0.12 + st * 0.05 + die * 0.3, s.look * 0.8 * (1 - die) * (1 - cut) - w * 0.3 + st * 0.4, 0.05 * sin(q.time * 0.8 + s.seed)))); const an = mix(mix(0.55 + sw * 0.08, 2.35, w), -0.75, st);
      const hr = slack(S, 1, die, m3(m3([S[0] + 0.21 - sw * 0.03, 0.12, S[2] - 0.17], [S[0] - 0.05, 0.16, S[2] + 0.24], w), [S[0] + 0.33, 0.03, S[2] - 0.2], st)), d = [cos(an), 0, sin(an)], hl = slack(S, -1, die, m3([hr[0] - d[0] * 0.15, -0.07, hr[2] - d[2] * 0.15], [hr[0] - d[0] * 0.1, -0.02, hr[2] - d[2] * 0.1], w)), [h] = arms(R, T, 0.142, 0.288, [hr, hl]); swung(R, 'pick', h, an, die, -0.1);
    },
    shotfirer(R, m, q, s) {
      const st = blow(s), w = s.w, die = q.die, sw = sin(s.ph) * s.mv; R.tone = R.tint; R.tint = dye(R, m.def.color, 1.5);
      const T = biped(R, s, q, { ...LEGS, torso: 'shotTorso', S: SEAM_WALK.shotfirer, D: 0.5, lift: 0.085, lean: 0.03, bob: 0.02, rock: 0.06, twist: 0.16, limp: 1, yaw: w * 0.6 - st * 0.8, pitch: -w * 0.24 + st * 0.34 }), S = apply(T, [0, 0, 0.29]);
      R.add('shotHead', mul(T, place(0.014, 0, 0.36, -w * 0.1 + die * 0.3, s.look * 0.8 * (1 - die) - w * 0.5 + st * 0.6, 0.16 * sin(q.time * 1.7 + s.seed) + sin(q.time * 23 + s.seed) * 0.02))); // cannot hear a thing
      const [hr] = arms(R, T, 0.138, 0.288, [slack(S, 1, die, m3(m3([S[0] + 0.23, 0.14, S[2] - 0.08 + sin(q.time * 3 + s.seed) * 0.01], [S[0] - 0.18, 0.22, S[2] + 0.25], w), [S[0] + 0.33, -0.02, S[2] + 0.04], st)), slack(S, -1, die, m3([S[0] + 0.12 + sw * 0.08, -0.2, S[2] - 0.2], [S[0] + 0.29, -0.13, S[2] + 0.05], w))]); if (s.since > 0.5 || w > 0) swung(R, 'dynamite', [hr[0] + 0.01, hr[1], hr[2] + 0.03], 1.1 - w * 0.5, die, 0, { tint: WHITE, gk: R.gk * (0.6 + w * 2 + sin(q.time * 40) * 0.3) });
    },
    timberman(R, m, q, s) { // both hands up, and the whole mine on his shoulders
      const st = blow(s), w = s.w, die = q.die, sw = sin(s.ph) * s.mv, strain = sin(q.time * 17 + s.seed) * 0.0035 * (1 - die); R.tone = R.tint; R.tint = dye(R, m.def.color, 1.4);
      const T = biped(R, s, q, { ...LEGS, torso: 'timTorso', hip: 0.082, out: 0.12, S: SEAM_WALK.timberman, D: 0.62, lift: 0.055, lean: 0.1, bob: 0.012, rock: 0.09, sway: 0.024, twist: 0.06, toe: 0.24, crouch: 0.035 - w * 0.03 + st * 0.05, pitch: -w * 0.2 + st * 0.5 }), S = apply(T, [0, 0, 0.3]);
      R.add('timHead', mul(T, place(0.085, 0, 0.345, -0.3 - w * 0.1 + st * 0.05 + die * 0.3, s.look * 0.7 * (1 - die), 0.04 * sin(q.time * 0.9 + s.seed)))); const at = m3(m3(apply(T, [-0.045, 0, 0.405 + strain]), [S[0] - 0.02, 0, S[2] + 0.36], w), [S[0] + 0.37, 0, S[2] - 0.18], st), b = die ? m3(at, [S[0] + 0.16, 0, S[2] + 0.05], die) : at;
      R.add('beam', place(b[0], b[1], b[2], w * 0.5 - st * 1.1, die * 0.4, (sw * 0.05 + s.roll) * (1 - st)), own); arms(R, T, 0.178, 0.3, [1, -1].map((e) => slack(S, e, die, [b[0] + 0.02, e * 0.3, b[2] - 0.035])));
    },
    pony(R, m, q, s) {
      const st = blow(s), w = s.w, die = q.die, aim = go(s, 'aim', m.state === 'aim', 9), rush = go(s, 'rush', m.state === 'rush', 12), h = mix(0.44, 0.2, die) + abs(sin(s.ph)) * 0.02 * s.mv + rush * sin(q.time * 26) * 0.025 + sin(q.time * 1.8 + s.seed) * 0.004 - aim * 0.03; R.tone = R.tint; R.tint = dye(R, m.def.color, 1.6);
      const B = place(-aim * 0.06 + st * 0.08, 0, h, aim * 0.14 - w * 0.28 + st * 0.1 + rush * sin(q.time * 26 + 1) * 0.1 + s.tilt * 0.6, sin(s.ph) * 0.04 * s.mv, s.roll * 0.8 - s.turn * 0.03); R.add('ponyBody', B); R.add('ponyTail', mul(B, place(-0.285, 0, 0.055, -0.2 - rush * 0.9 + sin(q.time * 2.4 + s.seed) * 0.1, sin(q.time * 1.9 + s.seed) * 0.35, 0)), own);
      [[0.18, 0.085, 0.16, 0], [-0.2, 0.085, -0.17, 1]].forEach(([x, y, ax, g], i) => { for (const e of [-1, 1]) { let f = plant(s, q, i * 2 + (e > 0 ? 1 : 0), x, y * e, (g + (e > 0 ? 1 : 0)) % 2, { reach: 0.17 + rush * 0.12, lift: 0.1 }); if (!i && e > 0 && aim > 0.02) { const k = max(0, sin((m.t || 0) * 17)); f = [x + 0.1 * k - 0.04, y, 0.13 * k * aim]; } if (!i && w + st > 0.02) f = [f[0] + w * 0.12, f[1], f[2] + w * 0.26 * (1 - st)]; if (die) f = m3(f, [x * 1.5 + 0.02 * sin(q.time * 24 + i + e) * q.twitch, e * 0.12, h - 0.2], die); R.limb('ponyLegU', 'ponyLegL', apply(B, [ax, e * 0.066, -0.05]), [f[0], f[1], f[2] + 0.02], 0.2, 0.215, i ? [-1, e * 0.1, 0.2] : [1, e * 0.1, 0.1]); } });
      const nod = sin(q.time * 1.4 + s.seed) * 0.05 + sin(s.ph * 2) * 0.04 * s.mv, graze = m.state === 'sleep' ? 1 : 0; R.add('ponyHead', mul(B, place(0.215, 0, 0.1, 0.05 + nod + aim * 0.75 + rush * 0.6 - w * 0.45 + st * 0.4 + graze * 0.5 + die * 0.35, s.look * 0.55 * (1 - die) * (1 - rush), 0)));
      if (rush > 0.5 && !die) s.rush2 = q.time;
    },
    mole(R, m, q, s) { // small steps, big hands, and everything you say is going in the report
      const st = blow(s), w = s.w, die = q.die, sw = sin(s.ph) * s.mv, sniff = sin(q.time * 7 + s.seed) * (sin(q.time * 0.9 + s.seed) > 0 ? 0.035 : 0), daze = go(s, 'daze', m.stun > 1, 6); R.tone = R.tint; R.tint = dye(R, m.def.color, 1.6);
      const T = biped(R, s, q, { thigh: 'bloatThigh', shin: 'bloatShin', boot: 'bloatBoot', torso: 'moleTorso', H: 0.3, hip: 0.09, out: 0.115, ank: 0.057, L1: 0.15, L2: 0.11, S: SEAM_WALK.mole, D: 0.56, lift: 0.055, lean: 0.12, bob: 0.014, rock: 0.13, sway: 0.028, twist: 0.12, toe: 0.3, yaw: w * 0.5 - st * 0.75, pitch: -w * 0.2 + st * 0.3 + daze * 0.2, roll: daze * sin(q.time * 5) * 0.12 }), S = apply(T, [0, 0, 0.32]);
      R.add('moleHead', mul(T, place(0.055, 0, 0.415, 0.02 + sniff - w * 0.15 + st * 0.1 + daze * 0.3 + die * 0.4, s.look * 0.8 * (1 - die) - w * 0.4 + st * 0.5 + daze * sin(q.time * 4) * 0.4, daze * cos(q.time * 4) * 0.2)));
      for (const e of [1, -1]) { const lead = e > 0 ? 1 : 0.35, rest = [S[0] + 0.25 + sw * e * 0.04, e * 0.17, S[2] - 0.14 + sin(q.time * 2 + e) * 0.012], t = slack(S, e, die, m3(m3(rest, [S[0] - 0.05, e * 0.34, S[2] + 0.28], w * lead), [S[0] + 0.4, e * 0.02, S[2] - 0.16], e > 0 ? st : sm(st * 1.5 - 0.5))); arm(R, T, e, [0.02, e * 0.185, 0.32], t, 'moleUarm', 'moleClaw', 0.17, 0.2, [-0.3, e, -0.4]); }
    },
    contractor(R, m, q, s) {
      const st = blow(s), die = q.die, aim = go(s, 'aim', m.state === 'aim', 8), rush = go(s, 'rush', m.state === 'rush', 14), stuck = go(s, 'stuck', m.state === 'stuck', 14), call = go(s, 'callE', m.state === 'call', 8), rear = m.state === 'slam' ? sm(m.t * 1.15) : 0, down = s.slam = m.state === 'slam' ? 0 : max(0, (s.wasSlam ? 1 : s.slam || 0) - s.dt * 3.2); s.wasSlam = m.state === 'slam'; R.tone = R.tint;
      s.turned = (s.turned || 0) + s.dt * (stuck > 0.5 ? 1.5 * max(0, sin(q.time * 23)) : m.state === 'sleep' ? 0 : 3 + s.w * 14 + aim * 20 + rush * 26 + rear * 10) * (1 - die); const rat = sin(q.time * 61) * (0.0022 + aim * 0.005 + rush * 0.006 + stuck * 0.007) * (m.state === 'sleep' ? 0 : 1 - die), roll = s.ph * 0.16;
      const B = place(-aim * 0.07 - s.w * 0.05 + st * 0.07 - stuck * 0.02, 0, rat + rear * 0.12, -rear * 0.42 + sm(down) * 0.12 - s.vf * 0.012 + aim * -0.05 + stuck * 0.1 + s.tilt * 0.2 + die * 0.1, stuck * sin(q.time * 31) * 0.02, s.roll * 0.25 - s.turn * 0.012 + die * 0.12); R.tint = dye(R, m.def.color, 1.55); R.add('drillCar', B, { gk: R.gk * (0.7 + aim + rush * 1.5) });
      for (const e of [-1, 1]) { const J = mul(B, place(-0.05, e * 0.232, 0)); R.add('drillTrack', J, own); for (let i = 0; i < PADS; i++) { let u = ((i / PADS + roll + (e > 0 ? s.turn * 0.001 : 0)) % 1 + 1) % 1; const L = 0.54, A = PI * 0.105, P = 2 * L + 2 * A; u *= P; const [x, z, p] = u < L ? [-0.27 + u, 0.22, 0] : u < L + A ? [0.27 + sin((u - L) / 0.105) * 0.105, 0.115 + cos((u - L) / 0.105) * 0.105, (u - L) / 0.105] : u < 2 * L + A ? [0.27 - (u - L - A), 0.01, PI] : [-0.27 - sin((u - 2 * L - A) / 0.105) * 0.105, 0.115 - cos((u - 2 * L - A) / 0.105) * 0.105, PI + (u - 2 * L - A) / 0.105]; R.add('trackPad', mul(J, place(x, 0, z, p)), own); } }
      const bit = mul(B, place(0.4 + st * 0.06 + stuck * 0.05, 0, 0.29, die * 0.25, 0, s.turned)); R.add('drillBit', stretch(bit, 1.3, 1.14, 1.14), { tint: WHITE, gk: R.gk * (0.4 + aim * 2 + rush * 3) }); m._bit = apply(R.root, apply(bit, [0.6, 0, 0]));
      // The Contractor, in the seat, doing none of the work
      const T = mul(B, place(-0.14, 0, 0.45, 0.02 - call * 0.15 + aim * 0.12 + stuck * sin(q.time * 14) * 0.08 + die * 0.55, sin(q.time * 1.1) * 0.05, s.roll * -0.2, 0.6)); R.add('conTorso', T, own); R.add('conHead', mul(T, place(0.03, 0, 0.36, -0.05 - call * 0.25 + stuck * 0.1 + die * 0.4, s.look * 0.8 * (1 - die), sin(q.time * 1.7) * 0.05)), { gk: R.gk * 0.8 });
      const S = apply(T, [0, 0, 0.18]), fist = [S[0] + 0.02, 0.17, S[2] + 0.17 + sin(q.time * 15) * 0.03]; for (const e of [1, -1]) { const lever = apply(B, [0.018 - e * s.turn * 0.006, e * 0.06, 0.51]), t = m3(lever, [fist[0], e * fist[1], fist[2]], max(call * (e > 0 ? 1 : 0.4), stuck)), a = apply(T, [0, e * 0.168, 0.29]), to = die ? m3(t, [S[0] + 0.1, e * 0.18, S[2] - 0.08], die) : t; R.limb('pitUarm', 'pitFarm', a, to, 0.102, 0.108, [-0.4, e * 0.8, -0.5], 0.62); }
    },
  };
};
