// How the people who keep the Kettle hot move. Same rules as beasts.js, which hands over its helpers.
import { mul, apply, place, lin } from './core.js';
import { handMat } from './rig.js';

const { sin, cos, PI, max, min, abs } = Math;
/** How far one full cycle of its walk carries each, in body lengths, and how each falls. */
export const KETTLE_WALK = { clinker: 1, boilerhand: 0.9, whistler: 1.05, lagger: 0.72, warden: 1.0, leak: 1, stoker: 1.08, regulator: 0.86 };
export const KETTLE_FALL = { clinker: 'sink', whistler: 'flip', leak: 'sink', regulator: 'sink' };
const LEGS = { thigh: 'pitThigh', shin: 'pitShin', boot: 'pitBoot', H: 0.452, hip: 0.066, out: 0.084, ank: 0.044, L1: 0.225, L2: 0.205 }, POLE = (e) => [-0.5, e * 0.75, -0.55];
/** Where the needle of a gauge stands, as a turn from straight up. */
export const needle = (psi) => (min(100, max(0, psi)) / 100 - 0.5) * 4.712;

export const KETTLE_POSE = ({ blow, plant, biped, arm, stretch, mix, sm, m3, WHITE }) => {
  const dye = (R, c, k = 1.5) => lin(c).map((q, i) => q * k * R.tone[i]), own = { tint: WHITE }, go = (s, k, on, r) => (s[k] = mix(s[k] || 0, on ? 1 : 0, min(1, s.dt * r)));
  const slack = (S, e, die, t, w = 0.42) => (die ? m3(t, [S[0] + 0.02, e * w, S[2] + 0.03], die) : t), hot = (R, m) => ({ tint: lin(m.def.glow).map((v) => v * 1.2) });
  const arms = (R, T, w, h, hands, up = 'pitUarm', low = 'pitFarm', l1 = 0.17, l2 = 0.18) => [1, -1].map((e, i) => arm(R, T, e, [0, e * w, h], hands[i], up, low, l1, l2, POLE(e)));
  const swung = (R, name, h, an, die, yaw = 0, o = own) => R.add(name, handMat(h, die ? [0.5, 0.85, -0.05] : [cos(an) * cos(yaw), cos(an) * sin(yaw), sin(an)], die ? [0, 0, 1] : [-sin(an), 0, cos(an)]), o);
  const flip = (M) => { M[1] *= -1; M[5] *= -1; M[9] *= -1; return M; };
  return {
    clinker(R, m, q, s) { // all in a rush, and it rattles
      const st = blow(s), w = s.w, die = q.die, crk = 0.75 + 0.25 * sin(q.time * 9 + s.seed * 7) * sin(q.time * 5.3 + s.seed), h = mix(0.205, 0.075, die) + abs(sin(s.ph * 2)) * 0.02 * s.mv + w * 0.03, o = { ...hot(R, m), gk: R.gk * crk * (1 + w) * (1 - die * 0.5) };
      const B = place(-w * 0.07 + st * 0.12, 0, h, -w * 0.5 + st * 0.35 + s.tilt * 0.8, sin(s.ph) * 0.12 * s.mv + s.look * 0.3 * (1 - die), s.roll - s.turn * 0.04 + sin(q.time * 23 + s.seed) * 0.015 * (1 - die)); R.add('clinkBody', B, o); R.add('clinkJaw', mul(B, place(0.1, 0, -0.025, 0.12 + w * 0.7 - st * 0.1 + max(0, sin(q.time * 8 + s.seed)) * 0.2 * (1 - die) + die * 0.6)), o);
      [[0.12, 0.17, 0.085, 0], [-0.13, 0.18, -0.09, 1]].forEach(([x, y, ax, g], i) => { for (const e of [-1, 1]) { let f = plant(s, q, i * 2 + (e > 0 ? 1 : 0), x, y * e, (g + (e > 0 ? 1 : 0)) % 2, { reach: 0.13, lift: 0.07 }); if (die) f = m3(f, [x * 1.7, e * 0.26, 0.01], die); R.limb('clinkLegU', 'clinkLegL', apply(B, [ax, e * 0.085, -0.015]), f, 0.105, 0.145, [i ? -0.2 : 0.2, e * 0.8, 0.9], o); } });
    },
    boilerhand(R, m, q, s) { // shakes harder the fuller it is
      const st = blow(s), w = s.w, die = q.die, sw = sin(s.ph) * s.mv, hum = sin(q.time * 41 + s.seed) * (0.0025 + w * 0.006) * (1 - die); R.tone = R.tint; const mine = dye(R, m.def.color, 1.7);
      R.tint = dye(R, '#6a7268', 1.4); const T = biped(R, s, q, { ...LEGS, torso: 'nobody', S: KETTLE_WALK.boilerhand, D: 0.56, lift: 0.07, hip: 0.076, out: 0.1, lean: 0.07, bob: 0.018, rock: 0.09, sway: 0.022, twist: 0.12, toe: 0.2, yaw: w * 0.5 - st * 0.7, pitch: -w * 0.2 + st * 0.36 }), S = apply(T, [0, 0, 0.29]), br = 1 + sin(q.time * 2.6 + s.seed) * 0.012 + w * 0.05 + hum;
      R.add('boilTorso', stretch(T, br, br, 1), { tint: mine }); R.add('boilHead', mul(T, place(0.024, hum, 0.372, -0.02 - w * 0.12 + die * 0.3, s.look * 0.8 * (1 - die) - w * 0.4 + st * 0.5, 0.06 * sin(q.time * 1.1 + s.seed) + hum * 4)), hot(R, m)); R.tint = mine;
      const an = mix(mix(0.75 + sw * 0.08, 2.4, w), -0.6, st), hr = slack(S, 1, die, m3(m3([S[0] + 0.23 - sw * 0.05, 0.2, S[2] - 0.17], [S[0] - 0.08, 0.24, S[2] + 0.23], w), [S[0] + 0.34, 0.0, S[2] - 0.18], st)), hl = slack(S, -1, die, m3([S[0] + 0.14 + sw * 0.1, -0.24, S[2] - 0.2], [S[0] + 0.28, -0.18, S[2] - 0.02], max(w, st)));
      const [h] = arms(R, T, 0.166, 0.288, [hr, hl]); swung(R, 'spanner', h, an, die, -0.12);
    },
    whistler(R, m, q, s) { // the lid is the part to watch
      const st = blow(s), w = s.w, die = q.die, simmer = m.state === 'sleep' ? 0 : 1, rat = sin(q.time * 44 + s.seed) * (0.006 * simmer + w * 0.02) * (1 - die), h = mix(0.43, 0.2, die) + abs(sin(s.ph * 2)) * 0.022 * s.mv + sin(q.time * 2.3 + s.seed) * 0.006 - w * 0.03 + st * 0.02;
      const B = place(-w * 0.06 - st * 0.07, 0, h, w * 0.2 - st * 0.34 + s.tilt * 0.8, s.look * 0.55 * (1 - die) + sin(s.ph) * 0.06 * s.mv, s.roll - s.turn * 0.05 + sin(s.ph) * 0.05 * s.mv + rat * 0.4), br = 1 + w * 0.05; R.add('whistBody', stretch(B, br, br, br), { ...hot(R, m), gk: R.gk * (0.8 + w) }); R.add('whistLid', mul(B, place(rat * 0.6, 0, 0.142 + abs(rat) * 1.6 + w * 0.035 + st * 0.06 + die * 0.05, rat * 3 + st * 0.3, 0, rat * 2 + die * 0.8)), own);
      [[0.17, 0.17, 0.1, 0], [-0.17, 0.18, -0.1, 1]].forEach(([x, y, ax, g], i) => { for (const e of [-1, 1]) { let f = plant(s, q, i * 2 + (e > 0 ? 1 : 0), x, y * e, (g + (e > 0 ? 1 : 0)) % 2, { reach: 0.17, lift: 0.09 }); if (die) f = m3(f, [x * 1.3 + 0.03 * sin(q.time * 24 + i + e) * q.twitch, e * 0.2, h - 0.24], die); R.limb('whistLegU', 'whistLegL', apply(B, [ax, e * 0.1, -0.1]), [f[0], f[1], f[2] + 0.03], 0.18, 0.2, [i ? -0.5 : 0.5, e * 0.7, 0.5], own); } });
    },
    lagger(R, m, q, s) { // slow, and warm, and it does not feel a thing until the lagging is off
      const st = blow(s), w = s.w, die = q.die, bare = m.bare, sw = sin(s.ph) * s.mv, o = hot(R, m), T = biped(R, s, q, { thigh: 'lagThigh', shin: 'lagShin', boot: 'lagBoot', H: 0.45, hip: 0.092, out: 0.125, ank: 0.044, L1: 0.225, L2: 0.2, torso: bare ? 'nobody' : 'lagTorso', S: KETTLE_WALK.lagger, D: 0.62, lift: 0.055, lean: 0.09, bob: 0.014, rock: 0.11, sway: 0.028, twist: 0.1, toe: 0.24, pitch: -w * 0.26 + st * 0.44 }), S = apply(T, [0, 0, 0.3]); if (bare) R.add('lagBare', T, { ...o, gk: R.gk * (0.8 + 0.4 * sin(q.time * 5 + s.seed)) });
      R.add('lagHead', mul(T, place(0.05, 0, 0.36, -0.04 - w * 0.15 + die * 0.3, s.look * 0.7 * (1 - die), 0.05 * sin(q.time * 0.8 + s.seed))), o); const both = (e) => m3(m3([S[0] + 0.2 + sw * e * 0.07, e * 0.3, S[2] - 0.26 + sin(q.time * 1.4 + e) * 0.01], [S[0] - 0.02, e * 0.17, S[2] + 0.33], w), [S[0] + 0.38, e * 0.09, S[2] - 0.24], st);
      arms(R, T, 0.202, 0.3, [slack(S, 1, die, both(1), 0.48), slack(S, -1, die, both(-1), 0.48)], bare ? 'stokUarm' : 'lagUarm', 'lagFist', 0.18, 0.2);
    },
    warden(R, m, q, s) { // breathes in when it is about to blow, and it holds the sign up so nobody can say they were not told
      const st = blow(s), w = s.w, die = q.die, aim = go(s, 'aim', m.state === 'aim', 9), sw = sin(s.ph) * s.mv, pip = s.pip = m.state === 'aim' ? 0 : max(0, (s.wasAim ? 1 : s.pip || 0) - s.dt * 1.6); s.wasAim = m.state === 'aim'; R.tone = R.tint; const mine = dye(R, m.def.color, 1.7);
      R.tint = dye(R, '#46536a', 1.5); const T = biped(R, s, q, { ...LEGS, torso: 'nobody', S: KETTLE_WALK.warden, D: 0.48, lift: 0.1, lean: 0.02, bob: 0.02, rock: 0.05, twist: 0.13, yaw: w * 0.45 - st * 0.65, pitch: -w * 0.16 + st * 0.32 - aim * 0.2 + pip * 0.2 }), S = apply(T, [0, 0, 0.29]), br = 1 + aim * 0.12; R.add('wardTorso', stretch(T, br, br, 1), { tint: mine });
      R.add('wardHead', mul(T, place(0.016, 0, 0.36, -aim * 0.3 + pip * 0.12 + sin(q.time * 30) * 0.03 * pip + die * 0.3, s.look * 0.8 * (1 - die) - w * 0.35 + st * 0.45, 0.04 * sin(q.time * 1.2 + s.seed))), hot(R, m)); const up = max(aim, pip), an = mix(mix(mix(1.35 + sw * 0.05, 2.3, w), -0.5, st), 1.57, up);
      const hr = slack(S, 1, die, m3(m3(m3([S[0] + 0.2, 0.2, S[2] - 0.12 + abs(sw) * 0.02], [S[0] - 0.08, 0.22, S[2] + 0.24], w), [S[0] + 0.34, 0.0, S[2] - 0.16], st), [S[0] + 0.1, 0.24, S[2] + 0.2], up)), hl = slack(S, -1, die, m3([S[0] + 0.14 + sw * 0.12, -0.2, S[2] - 0.2], [S[0] + 0.35, -0.12, S[2] + 0.04], max(up, w * 0.6))), [h] = arms(R, T, 0.142, 0.288, [hr, hl]); swung(R, 'assembly', h, an, die, -0.08);
    },
    leak(R, m, q, s) { // it shudders when another one is on its way up the pipe
      const die = q.die, near = m.state === 'sleep' ? 0 : 1, hurry = near && m.cd < 1 ? 1 : 0, shake = sin(q.time * 46) * (0.004 * near + 0.016 * hurry) * (1 - die), swell = 1 + hurry * 0.03 * sin(q.time * 14); R.tone = R.tint; R.tint = dye(R, m.def.color, 1.4); R.glow = lin(m.def.glow);
      R.add('leakPipe', stretch(place(shake, shake * 0.7, -die * 0.05, s.tilt * 0.12 + die * 0.4, 0, s.roll * 0.12 + shake + die * 0.25), swell, swell, mix(1, 0.8, die)), { gk: R.gk * (0.75 + hurry * 0.9 + 0.2 * sin(q.time * 7 + s.seed)) });
    },
    stoker(R, m, q, s) { // a run, a shovelful, a run
      const feed = go(s, 'feed', m.state === 'stoke', 9), beat = ((m.t || 0) / 0.6) % 1, dig = beat < 0.45 ? sm(beat / 0.45) : 0, thr = beat >= 0.45 ? 1 - sm((beat - 0.6) / 0.4) : 0, w = max(s.w, dig * feed * 0.35), st = max(blow(s), thr * feed), die = q.die, sw = sin(s.ph) * s.mv, o = hot(R, m), mad = m.mad ? 1 : 0; s.tossed = mad && (m.toss ?? 0) > 3.2 ? 1 : 0; const t = max(st, go(s, 'toss2', s.tossed, 12)); R.tone = R.tint;
      R.tint = dye(R, m.def.color, 2); const T = biped(R, s, q, { ...LEGS, torso: 'nobody', hip: 0.08, out: 0.11, S: KETTLE_WALK.stoker, D: 0.44, lift: 0.1, lean: 0.17 + feed * 0.12, bob: 0.022, rock: 0.07, twist: 0.16, toe: 0.2, crouch: feed * 0.05, yaw: w * 0.6 - t * 0.7 + feed * 0.1, pitch: -w * 0.12 + t * 0.26 + feed * (0.25 * (1 - thr)) }), S = apply(T, [0, 0, 0.29]); R.add('stokTorso', T, { ...o, gk: R.gk * (0.8 + mad * 0.5) });
      R.add('stokHead', mul(T, place(0.03, 0, 0.372, -0.1 - w * 0.1 + die * 0.3, s.look * 0.8 * (1 - die) * (1 - feed) - w * 0.35 + t * 0.45, 0.05 * sin(q.time * 1.4 + s.seed) + sin(q.time * 26) * 0.02 * mad)), { ...o, gk: R.gk * (0.8 + mad * 0.6 + 0.2 * sin(q.time * 13)) });
      const an = mix(mix(0.35 + sw * 0.1, mix(2.2, -0.75, feed), w), mix(-0.55, 0.35, feed), t), d = [cos(an), 0, sin(an)], hr = slack(S, 1, die, m3(m3([S[0] + 0.2 - sw * 0.05, 0.13, S[2] - 0.2], m3([S[0] - 0.06, 0.18, S[2] + 0.22], [S[0] + 0.2, 0.06, S[2] - 0.27], feed), w), m3([S[0] + 0.34, 0.03, S[2] - 0.17], [S[0] + 0.36, 0.02, S[2] - 0.05], feed), t)), hl = slack(S, -1, die, [hr[0] - d[0] * 0.17, -0.08, hr[2] - d[2] * 0.17]), [h] = arms(R, T, 0.178, 0.29, [hr, hl], 'stokUarm', 'stokFarm');
      swung(R, 'shovel', h, an, die, -0.1, { ...o, gk: R.gk * (feed * thr > 0.3 ? 1.6 : 1) });
    },
    regulator(R, m, q, s) { // heavy, exact, and disappointed in you
      const st = blow(s), die = q.die, aim = go(s, 'aim', m.state === 'aim', 9), jet = go(s, 'jet', m.state === 'surge', 14), read = go(s, 'read', m.state === 'call', 7), wide = go(s, 'wide', m.wide, 7), rear = m.state === 'slam' ? sm(m.t * 1.15) : 0, down = s.slam = m.state === 'slam' ? 0 : max(0, (s.wasSlam ? 1 : s.slam || 0) - s.dt * 3); s.wasSlam = m.state === 'slam';
      const w = max(s.w, rear), hit = max(st, sm(down * 1.6)), two = max(rear, sm(down * 1.6)), psi = R.psi ?? 40, hum = sin(q.time * 37) * (0.0012 + psi * 0.00005 + jet * 0.004) * (1 - die), sw = sin(s.ph) * s.mv, o = { tint: lin('#ff8a3c').map((v) => v * 1.3), glow: lin('#ff8a3c') };
      const T = biped(R, s, q, { thigh: 'regThigh', shin: 'regShin', boot: 'regFoot', torso: 'nobody', H: 0.425, hip: 0.105, out: 0.155, ank: 0.045, L1: 0.21, L2: 0.19, S: KETTLE_WALK.regulator, D: 0.6, lift: 0.08, lean: 0.03, bob: 0.012, rock: 0.055, twist: 0.08, toe: 0.14, crouch: 0.012 + aim * 0.03 + hit * 0.045 + die * 0.15, yaw: (s.w * 0.45 - st * 0.65) - aim * 0.1, pitch: -w * 0.2 + hit * 0.3 + aim * 0.1 - jet * 0.12 + read * 0.05 + die * 0.4 }), S = apply(T, [0, 0, 0.38]);
      R.add('regCore', mul(T, place(hum, 0, 0)), { ...o, gk: R.gk * (0.25 + wide * 1.5 + psi * 0.004) }); for (const e of [1, -1]) { const P = place(0.176, e * 0.128, 0.25, 0, wide * (2.05 + sin(q.time * 9 + e) * 0.03) + die * 0.9); R.add('regPlate', mul(T, e < 0 ? flip(P) : P), own); }
      const nod = read * 0.42 - aim * 0.05 + die * 0.45 - w * 0.12, H = mul(T, place(0.03 + read * 0.03, hum, 0.55, nod, s.look * 0.7 * (1 - die) * (1 - read * 0.6), (sin(q.time * 0.9) * 0.04 + sin(q.time * 1.9) * 0.05 * read) * (1 - die))), face = lin(psi > 68 ? '#ff5a3c' : psi > 35 ? '#ffc24a' : '#7dffb0'); R.add('regHead', H, { tint: face.map((v) => v * 1.4), glow: face }); R.add('regNeedle', mul(H, place(0.068, 0, 0.12, 0, 0, needle(psi + sin(q.time * 8) * 1.2) * (1 - die) + die * -2.2)), own);
      const spin = s.spun = (s.spun || 0) + s.dt * (1.5 + psi * 0.11 + jet * 8) * (1 - die), out = 0.35 + psi * 0.0075 + die * -0.2, G = mul(H, place(-0.03, 0, 0.29, 0, spin)); R.add('regSpindle', G, own); for (let i = 0; i < 3; i++) R.add('regBall', mul(G, mul(place(0, 0, 0.17, 0, i * 2.0944), place(0.02, 0, 0, -out, 0))), own);
      const hr = slack(S, 1, die, m3(m3(m3([S[0] + 0.2 - sw * 0.05, 0.33, S[2] - 0.29], [S[0] - 0.04, 0.32, S[2] + 0.3], w), [S[0] + 0.4, 0.08, S[2] - 0.3], hit), [S[0] + 0.36 - jet * 0.04, 0.12, S[2] - 0.1 + hum * 3], max(aim, jet) * (1 - die)), 0.5), hl = slack(S, -1, die, m3(m3(m3([S[0] + 0.2 + sw * 0.06, -0.32, S[2] - 0.27], [S[0] + 0.02, -0.3, S[2] + 0.3], two && !down ? w : w * 0.3), [S[0] + 0.38, -0.12, S[2] - 0.3], two && down ? hit : 0), [S[0] + 0.31, -0.13, S[2] - 0.1], read), 0.5);
      arm(R, T, 1, [0, 0.235, 0.37], hr, 'regUarm', 'regNozzle', 0.18, 0.21, POLE(1)); arm(R, T, -1, [0, -0.235, 0.37], hl, 'regUarm', 'regHand', 0.18, 0.2, POLE(-1)); if (read > 0.15) R.add('regBook', place(hl[0] + 0.02, hl[1] + 0.05, hl[2] + 0.05, 0.3, PI, 0, read * 0.95), own);
    },
  };
};
