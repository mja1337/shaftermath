// How the staff of Head Office move. Same rules as beasts.js, which hands over its helpers.
import { mat, mul, apply, place, lin } from './core.js';
import { handMat } from './rig.js';
import { hero } from './body.js';

const { sin, cos, PI, max, min, abs } = Math, TAU = PI * 2;
/** How far one full cycle of its walk carries each, in body lengths, and how each falls. The Replacement walks exactly like you. */
export const OFFICE_WALK = { temp: 1, clerk: 0.74, auditor: 0.92, guard: 0.98, copier: 1, manager: 0.9, chair: 1, treasurer: 0.78, secretary: 0.66, skully: 0.92, double: TAU / (3.4 * 1.2 * 1.06) };
export const OFFICE_FALL = { copier: 'sink', chair: 'sink', skully: 'sink' };
const LEGS = { thigh: 'suitThigh', shin: 'suitShin', boot: 'shoe', H: 0.452, hip: 0.062, out: 0.078, ank: 0.044, L1: 0.225, L2: 0.205 }, POLE = (e) => [-0.5, e * 0.75, -0.55];

export const OFFICE_POSE = ({ blow, biped, arm, stretch, mix, sm, m3, WHITE }) => {
  /** The suit is white cloth: this is what it is dyed. Copies come out pale, whatever they were copied from. */
  const dye = (R, m, c, k = 1.5) => { const v = lin(m.copy ? '#c4c8c4' : c); return v.map((q, i) => q * (m.copy ? 1 : k) * R.tone[i]); };
  const own = { tint: WHITE }, go = (s, k, on, r) => (s[k] = mix(s[k] || 0, on ? 1 : 0, min(1, s.dt * r)));
  /** Where a hand rests while they work: over a keyboard, tapping. */
  const typing = (S, e, q, s) => [S[0] + 0.23, e * 0.075, S[2] - 0.2 + max(0, sin(q.time * 13 + e * 1.7 + s.seed)) * 0.016 * (sin(q.time * 1.3 + s.seed) > -0.3 ? 1 : 0)];
  const slack = (S, e, die, t) => (die ? m3(t, [S[0] + 0.02, e * 0.4, S[2] + 0.03], die) : t);
  const both = (R, T, w, h, hands) => [1, -1].map((e, i) => arm(R, T, e, [0, e * w, h], hands[i], 'suitUarm', 'suitFarm', 0.17, 0.18, POLE(e)));
  return {
    temp(R, m, q, s) { // runs at you with both arms out and no plan
      const st = blow(s), w = s.w, die = q.die, busy = go(s, 'busy', m.state === 'sleep', 6), sw = sin(s.ph) * s.mv; R.tone = R.tint; R.tint = dye(R, m, '#39424f', 1.4);
      const T = biped(R, s, q, { ...LEGS, torso: 'tempTorso', S: OFFICE_WALK.temp, D: 0.42, lift: 0.1, lean: 0.12, bob: 0.02, rock: 0.07, twist: 0.2, yaw: w * 0.4 - st * 0.6, pitch: -w * 0.12 + st * 0.24 }), S = apply(T, [0, 0, 0.28]);
      R.add('tempHead', mul(T, place(0.014, 0, 0.355, -0.05 + busy * 0.22 - w * 0.1 + die * 0.3, s.look * 0.8 * (1 - die), 0.16 * sin(q.time * 1.1 + s.seed) + sw * 0.06))); R.tint = dye(R, m, '#e4e8ea', 1);
      const grab = (e) => m3(m3([S[0] + 0.24 + sw * e * 0.05, e * 0.12, S[2] - 0.07 + sin(q.time * 9 + e + s.seed) * 0.02], [S[0] + 0.02, e * 0.24, S[2] + 0.16], w), [S[0] + 0.33, e * 0.04, S[2] - 0.12], e > 0 ? st : sm(st * 1.5 - 0.5)); both(R, T, 0.126, 0.285, [1, -1].map((e) => slack(S, e, die, m3(grab(e), typing(S, e, q, s), busy))));
    },
    clerk(R, m, q, s) {
      const st = blow(s), w = s.w, die = q.die, busy = go(s, 'busy', m.state === 'sleep', 6), sw = sin(s.ph) * s.mv; R.tone = R.tint; R.tint = dye(R, m, m.def.color, 1.5);
      const T = biped(R, s, q, { ...LEGS, torso: 'clerkTorso', hip: 0.072, out: 0.094, S: OFFICE_WALK.clerk, D: 0.6, lift: 0.05, lean: 0.11, bob: 0.012, rock: 0.1, sway: 0.022, twist: 0.1, yaw: w * 0.3 - st * 0.35, pitch: -w * 0.2 + st * 0.34 }), S = apply(T, [0, 0, 0.28]);
      R.add('clerkHead', mul(T, place(0.034, 0, 0.352, 0.06 - w * 0.25 + st * 0.1 + die * 0.3, s.look * 0.7 * (1 - die), sin(q.time * 0.9 + s.seed) * 0.05)));
      const up = slack(S, 1, die, m3(m3(m3([S[0] + 0.21, 0.19 + sw * 0.02, S[2] - 0.17], [S[0] - 0.02, 0.2, S[2] + 0.3], w), [S[0] + 0.33, 0.04, S[2] - 0.2], st), [S[0] + 0.22, 0.11, S[2] - 0.12 - max(0, sin(q.time * 3.1 + s.seed)) ** 6 * 0.1], busy)), pad = slack(S, -1, die, [S[0] + 0.23, -0.1, S[2] - 0.16 + sin(q.time * 1.4 + s.seed) * 0.006]);
      const [hr, hl] = both(R, T, 0.158, 0.285, [up, pad]), a = mix(mix(-1.1, 0.9, w), -1.35, st); R.add('rubberStamp', handMat(hr, die ? [0.5, 0.85, -0.05] : [cos(a), 0, sin(a)], die ? [0, 0, 1] : [-sin(a), 0, cos(a)]), own); R.add('clipboard', place(hl[0] + 0.02, hl[1], hl[2] + 0.02, -0.5 + die * 0.5, 0.35), own);
    },
    auditor(R, m, q, s) {
      const st = blow(s), w = s.w, die = q.die, busy = go(s, 'busy', m.state === 'sleep', 6), sw = sin(s.ph) * s.mv, aim = max(w, st); R.tone = R.tint; R.tint = dye(R, m, m.def.color, 1.7);
      const T = biped(R, s, q, { ...LEGS, torso: 'audTorso', S: OFFICE_WALK.auditor, D: 0.5, lift: 0.07, lean: 0.02, bob: 0.008, rock: 0.03, twist: 0.1, yaw: -aim * 0.3, pitch: -w * 0.05 + st * 0.08 }), S = apply(T, [0, 0, 0.28]);
      R.add('audHead', mul(T, place(0.012, 0, 0.36, 0.08 - aim * 0.08 + busy * 0.25 + die * 0.3, s.look * 0.8 * (1 - die) + aim * 0.25, 0.03 * sin(q.time * 0.7 + s.seed))));
      const kick = max(0, 1 - s.since * 5) * 0.06, t = m3(m3([S[0] + 0.2, 0.15 - sw * 0.02, S[2] - 0.2], [S[0] + 0.29 - kick, 0.09, S[2] - 0.03 + kick * 0.5], aim), typing(S, 1, q, s), busy), c = [S[0] - 0.02 - sw * 0.08, -0.215, S[2] - 0.315]; const [hr, hl] = both(R, T, 0.132, 0.285, [slack(S, 1, die, t), slack(S, -1, die, c)]);
      R.add('adder', handMat([hr[0] - 0.01, hr[1], hr[2] + 0.02], die ? [0.6, 0.8, 0] : [1, 0, -0.35 + aim * 0.42 + kick * 3]), own); R.add('briefcase', place(hl[0], hl[1], hl[2] - 0.012, sw * 0.12, 0, die * 1.3), own);
    },
    guard(R, m, q, s) {
      const st = blow(s), w = s.w, die = q.die, sw = sin(s.ph) * s.mv, hunt = go(s, 'hunt', m.state === 'chase' || m.state === 'wind', 5); R.tone = R.tint; R.tint = dye(R, m, m.def.color, 1.7);
      const T = biped(R, s, q, { ...LEGS, torso: 'guardTorso', hip: 0.076, out: 0.1, S: OFFICE_WALK.guard, D: 0.54, lift: 0.075, lean: 0.03 + hunt * 0.06, bob: 0.014, rock: 0.06, twist: 0.12, toe: 0.2, yaw: w * 0.5 - st * 0.75, pitch: -w * 0.14 + st * 0.26 }), S = apply(T, [0, 0, 0.29]), sweep = (1 - hunt) * sin(q.time * 1.1 + s.seed) * 0.1;
      R.add('guardHead', mul(T, place(0.016, 0, 0.362, 0.02 - w * 0.1 + die * 0.3, s.look * 0.8 * (1 - die) - w * 0.35 + st * 0.5 + sweep * 3, 0)));
      const hit = m3(m3([S[0] + 0.1 - sw * 0.08, 0.22, S[2] - 0.26], [S[0] - 0.05, 0.24, S[2] + 0.22], max(w, hunt * 0.25)), [S[0] + 0.31, -0.02, S[2] - 0.18], st), tor = [S[0] + 0.26, -0.13 + sweep * 0.2, S[2] - 0.05 + sin(q.time * 2.1 + s.seed) * 0.005], an = mix(mix(mix(-0.75 + sw * 0.15, 0.7, hunt), 2.2, w), -0.45, st), yaw = mix(mix(0.1, 0.35, w), -0.7, st);
      const [hr, hl] = both(R, T, 0.166, 0.29, [slack(S, 1, die, hit), slack(S, -1, die, tor)]); R.add('baton', handMat(hr, die ? [0.4, 0.9, 0] : [cos(an) * cos(yaw), cos(an) * sin(yaw), sin(an)], die ? [0, 0, 1] : [-sin(an), 0, cos(an)]), { tint: WHITE, glow: WHITE, gk: R.gk * (0.35 + hunt * 0.6 + w * 1.4) });
      const d = die ? [0.5, -0.8, 0] : [cos(sweep), sin(sweep), -0.2]; R.add('torch', handMat(hl, d), { tint: WHITE, gk: R.gk * (1 - die) * 1.6 }); m._torch = apply(R.root, hl.map((v, i) => v + d[i] * 0.16));
    },
    copier(R, m, q, s) { // the lid is a mouth, and the light under it never quite goes out
      const die = q.die, on = go(s, 'on', m.state === 'print', 9), jig = sin(q.time * 41) * 0.012 * on, near = m.state === 'sleep' ? 0 : 1, K = 1.32, B = place(sin(q.time * 37) * 0.008 * on, 0, 0, s.tilt * 0.25 + die * 0.12, 0, s.roll * 0.25 + jig + die * 0.16); R.tone = R.tint; R.tint = dye(R, m, m.def.color, 1.15);
      const S = stretch(B, K, K, K * (1 + max(0, sin(q.time * 20)) * 0.02 * on) * mix(1, 0.86, die)), scan = 0.5 + 0.5 * sin(q.time * 7), open = 0.1 + near * 0.1 * max(0, sin(q.time * 2.3 + s.seed)) + near * (sin(q.time * 0.7 + s.seed) > 0.8 ? abs(sin(q.time * 9)) * 0.22 : 0) + on * (0.2 + 0.12 * scan) + die * 0.9; R.add('copierBase', S, { gk: R.gk * (0.7 + on * (1.4 + scan)) }); R.add('copierLid', mul(S, place(-0.17, 0, 0.578, -open)));
      if (on > 0.02 && !die) { const k = min(1, (m.t || 0) / 1.1); for (const e of [0, 1]) R.add('sheet', mul(S, place(0.2 + k * (0.24 + e * 0.03), (e - 0.5) * 0.16, 0.44 - k * k * 0.05, 0.12 + k * 0.4, (e - 0.5) * 0.12, 0, 1.15)), own); }
    },
    manager(R, m, q, s) { // never lifts a finger, except to point it at somebody else
      const die = q.die, sw = sin(s.ph) * s.mv, busy = go(s, 'busy', m.state === 'sleep', 6), told = go(s, 'told', m.flash > 0, 12), sip = max(0, sin(q.time * 0.55 + s.seed)) ** 10 * (1 - die) * (1 - told); R.tone = R.tint; R.tint = dye(R, m, m.def.color, 1.4);
      const T = biped(R, s, q, { ...LEGS, torso: 'manTorso', hip: 0.066, out: 0.084, S: OFFICE_WALK.manager, D: 0.54, lift: 0.07, lean: -0.05, bob: 0.014, rock: 0.05, twist: 0.13, toe: 0.24, yaw: told * 0.3 }), S = apply(T, [0, 0, 0.28]);
      R.add('manHead', mul(T, place(0.01, 0, 0.355, -0.08 - sip * 0.2 + die * 0.3, s.look * 0.9 * (1 - die) + told * 0.2, 0.14 * sin(q.time * 1.6 + s.seed) * (1 - die))));
      const mug = m3([S[0] + 0.21, 0.12, S[2] - 0.13 + sw * 0.008], [S[0] + 0.12, 0.03, S[2] + 0.1], sip), pad = m3(m3([S[0] + 0.15, -0.15, S[2] - 0.17 + sin(q.time * 2 + s.seed) * 0.01], [S[0] + 0.19, -0.1, S[2] - 0.14], busy), [S[0] + 0.28, -0.24, S[2] + 0.06], told); const [hr, hl] = both(R, T, 0.142, 0.285, [slack(S, 1, die, mug), slack(S, -1, die, pad)]);
      R.add('mug', place(hr[0] + 0.02, hr[1], hr[2] + 0.02, -sip * 0.9 + die * 1.4), own); R.add('clipboard', place(hl[0] + 0.015, hl[1], hl[2] + 0.02, -0.4 - told * 0.5 + die * 0.4, 0.3 - told * 0.5), own);
    },
    skully(R, m, q, s) { // rattles, points, and now and then comes apart
      const st = blow(s), w = s.w, die = q.die, sw = sin(s.ph) * s.mv, call = go(s, 'call', m.state === 'call', 9), aim = go(s, 'aim', m.state === 'aim', 9), sulk = go(s, 'sulk', m.state === 'sulk', 6), busy = go(s, 'busy', m.state === 'sleep', 6), down = die ? sm(die * 1.3) : m.state === 'heap' ? sm((m.t || 0) / 0.28) * (1 - sm(((m.t || 0) - 1.15) / 0.35)) : 0, jit = 1 - die, chat = (m.state === 'call' || m.state === 'aim' ? abs(sin(q.time * 15)) * 0.34 : 0.03 + max(0, sin(q.time * 0.8 + s.seed)) ** 8 * abs(sin(q.time * 17)) * 0.28) * jit;
      const skull = (M, open) => { M = stretch(M, 1.2, 1.2, 1.2); R.add('skyHead', M, own); R.add('skyJaw', mul(M, place(0.004, 0, 0.05, open)), own); }; R.tone = R.tint;
      if (down > 0.55) { // a heap, with the hat still on
        const k = sm((down - 0.55) / 0.45), shiver = m.state === 'heap' ? sin(q.time * 43) * 0.012 * sm(((m.t || 0) - 0.7) / 0.5) : 0; R.add('skyHeap', stretch(place(shiver, 0, mix(0.06, 0, k)), mix(0.75, 1, k), mix(0.75, 1, k), mix(1.6, 1, k)), own);
        skull(place(0.03, 0.02 + shiver, 0.135 + mix(0.12, 0, k) + abs(shiver), -0.1, jit * sin(q.time * 2.6) * 0.5, 0.18 + die * 0.3), 0.12 + jit * abs(sin(q.time * 13)) * 0.3); R.add('clipboard', place(-0.2, 0.2, 0.03, 0.12, 2.2), own); R.add('rubberStamp', place(0.24, -0.16, 0.035, 0, 0.9), own); return;
      }
      const T = biped(R, s, q, { ...LEGS, thigh: 'skyThigh', shin: 'skyShin', torso: 'skyTorso', hip: 0.064, out: 0.086, S: OFFICE_WALK.skully, D: 0.46, lift: 0.11, dip: 0.02, lean: 0.06 + sulk * 0.24, bob: 0.024, rock: 0.08, twist: 0.2, sway: 0.024, crouch: down * 0.5 + sulk * 0.03, yaw: w * 0.45 - st * 0.6 - call * 0.25, pitch: -w * 0.2 + st * 0.34 - aim * 0.1 }), S = apply(T, [0, 0, 0.28]), nod = sin(q.time * 2.3 + s.seed) * 0.05;
      skull(mul(T, place(0.016, 0, 0.356 - down * 0.12, 0.04 - w * 0.2 + st * 0.1 + sulk * 0.5 + busy * 0.3 + nod * 0.5, s.look * 0.9 * (1 - sulk) + call * 0.25, 0.11 * sin(q.time * 1.7 + s.seed) + sw * 0.07)), chat + sulk * 0.3);
      const stampHand = m3(m3(m3(m3([S[0] + 0.2, 0.17 + sw * 0.03, S[2] - 0.13], [S[0] - 0.05, 0.22, S[2] + 0.28], w), [S[0] + 0.34, 0.03, S[2] - 0.24], st), [S[0] + 0.06, 0.24, S[2] + 0.2], aim), [S[0] + 0.24, 0.1, S[2] - 0.14 - max(0, sin(q.time * 4.05)) ** 6 * 0.12], busy), pad = m3(m3([S[0] + 0.23, -0.11, S[2] - 0.12 + nod * 0.1], [S[0] + 0.35, -0.16, S[2] + 0.05 + sin(q.time * 9) * 0.02], call), [S[0] + 0.29, -0.05, S[2] - 0.02 + sin(q.time * 21) * 0.025], aim), hang = (e) => [S[0] + 0.07, e * 0.19, S[2] - 0.3];
      const [hr, hl] = [[1, stampHand], [-1, pad]].map(([e, t]) => arm(R, T, e, [0, e * 0.138, 0.286], m3(m3(t, hang(e), sulk), [S[0] + 0.1, e * 0.3, S[2] - 0.1], down), 'skyUarm', 'skyFarm', 0.17, 0.18, POLE(e))), a = mix(mix(mix(-1.05, 1.0, w), -1.35, st), 0.9, aim) - sulk * 0.4, K = 1.35;
      R.add('rubberStamp', stretch(handMat(hr, [cos(a), 0, sin(a)], [-sin(a), 0, cos(a)]), K, K, K), { tint: WHITE, gk: R.gk * (0.7 + w * 1.6) }); R.add('clipboard', place(hl[0] + 0.02, hl[1], hl[2] + 0.02, mix(-0.5, -1.15, call), 0.3 - call * 0.3), own);
      if (aim > 0.1) for (let i = 0; i < 3; i++) R.add('sheet', place(hl[0] + 0.05 + sin(q.time * 5 + i * 2.1) * 0.05, hl[1] + cos(q.time * 6 + i * 2.1) * 0.1, hl[2] + 0.06 + ((q.time * 1.7 + i / 3) % 1) * 0.3 * aim, q.time * 5 + i, q.time * 4 + i, 0, 0.9), own);
    },
    double(R, m, q, s) { // built from your own kit, by the same code that draws you
      const K = m.kit; if (!K) { this.temp(R, m, q, s); return; } const melee = K.weapon === 'blade' || K.weapon === 'hammer' || K.weapon === 'tool' || K.weapon === 'pick' || !K.weapon, set = m.state === 'aim' ? { t: 0.4, dur: 1, look: 'cast' } : m.state === 'wind' ? { t: melee ? s.w * 0.24 : 0, dur: 1, fireAt: 0.36, look: melee ? 'swing' : 'shoot' } : s.since < 0.45 ? { t: 0.36 + (s.since / 0.45) * 0.64, dur: 1, fireAt: 0.36, look: melee ? 'swing' : 'shoot' } : null;
      const keep = R.gk; R.start = (x, y, z, a, k, o) => { R.tint = o.tint; R.glow = o.glow; }; const P = hero(R, { time: q.time, p: { face: m.face, walk: s.ph / 1.2, moving: s.mv > 0.2, hurt: 0, act: q.die ? null : set }, hero: { cls: K.cls, equip: K.equip }, S: { weapon: { type: K.weapon } } }, { body: s.body ||= {} }); delete R.start; R.gk = keep;
      R.add('badEyes', mul(P.headM, place(K.equip.helm ? 0.034 : 0, 0, 0)), { tint: WHITE, glow: lin(m.def.glow), gk: keep * (1.1 + s.w * 1.5) }); R.add('badge', mul(P.T, place(K.equip.chest ? 0.135 : 0.105, 0.06, 0.235, 0, 0.12)), own);
    },
    chair(R, m, q, s) { // has not stood up since it was promoted
      const slam = m.state === 'slam' ? sm(m.t * 1.2) : 0, down = s.slam = m.state === 'slam' ? 0 : max(0, (s.wasSlam ? 1 : s.slam || 0) - s.dt * 2.6), call = go(s, 'call', m.state === 'call', 8), w = max(s.w, slam), st = max(blow(s), sm(down * 1.6)), die = q.die, roll = s.ph * 1.7; s.wasSlam = m.state === 'slam'; R.tone = R.tint;
      const C = place(0, 0, 0, s.tilt * 0.5 - s.vf * 0.025 - w * 0.06 + st * 0.08, sin(q.time * 0.9 + s.seed) * 0.05 * (1 - s.mv) + s.turn * 0.02, s.roll * 0.5); R.add('chairSeat', C, own); R.tint = dye(R, m, m.def.color, 1.9);
      const T = mul(C, place(-0.03, 0, 0.32, 0.02 - w * 0.2 + st * 0.36 + die * 0.85, w * 0.25 - st * 0.35, die * 0.2)), S = apply(T, [0, 0, 0.3]); R.add('chairTorso', T);
      for (const e of [-1, 1]) { const k = sin(roll + (e > 0 ? 0 : PI)), f = [0.33 + k * 0.09 * s.mv - die * 0.03, e * 0.1, 0.05 + max(0, cos(roll + (e > 0 ? 0 : PI))) * 0.07 * s.mv]; R.limb('suitThigh', 'suitShin', apply(C, [0.02, e * 0.078, 0.35]), f, 0.225, 0.205, [0.5, e * 0.15, 1]); R.add('shoe', place(...f, -k * 0.3 * s.mv, e * 0.2)); }
      R.add('chairHead', mul(T, place(0.022, 0, 0.352, -0.04 - call * 0.3 + st * 0.05 + die * 0.4, s.look * 0.8 * (1 - die) - w * 0.2, sin(q.time * 1.2) * 0.03)));
      let hr = m3(m3(m3([S[0] + 0.19, 0.24, S[2] - 0.12], [S[0] - 0.02, 0.21, S[2] + 0.3], w), [S[0] + 0.34, 0.07, S[2] - 0.22], st), [S[0] + 0.08, 0.2, S[2] + 0.31], call); const hl = m3([S[0] + 0.12, -0.215, S[2] - 0.2], [S[0] + 0.25, -0.2, S[2] - 0.02], max(st, call)), an = mix(mix(mix(1.15, 2.25, w), -0.35, st), 1.5 + sin(q.time * 16) * 0.25, call);
      [hr] = both(R, T, 0.16, 0.285, [slack(S, 1, die, hr), slack(S, -1, die, hl)]); R.add('gavel', mul(handMat(hr, die ? [0.7, 0.6, -0.3] : [cos(an), -0.1, sin(an)], die ? [0, 0, 1] : [-sin(an), 0, cos(an)]), mat(0, 0, 0, 0, 1.2)), { tint: WHITE, gk: R.gk * (0.7 + w * 2.2) });
    },
    treasurer(R, m, q, s) {
      const st = blow(s), w = s.w, die = q.die, sw = sin(s.ph) * s.mv, ward = go(s, 'ward', m.ward > 0, 7), call = go(s, 'call', m.state === 'call' || m.state === 'slam', 7); R.tone = R.tint; R.tint = dye(R, m, m.def.color, 1.7);
      const T = biped(R, s, q, { ...LEGS, torso: 'treTorso', hip: 0.084, out: 0.112, S: OFFICE_WALK.treasurer, D: 0.6, lift: 0.055, lean: 0.03, bob: 0.014, rock: 0.09, sway: 0.024, twist: 0.1, toe: 0.24, yaw: w * 0.35 - st * 0.55, pitch: -w * 0.12 + st * 0.2 }), S = apply(T, [0, 0, 0.29]);
      R.add('treHead', mul(T, place(0.022, 0, 0.36, 0.03 - w * 0.1 + die * 0.3, s.look * 0.8 * (1 - die) - w * 0.3 + st * 0.4, 0.04 * sin(q.time * 1.1))));
      const toss = m3(m3([S[0] + 0.22, 0.19, S[2] - 0.17 + sin(q.time * 2.6) * 0.01], [S[0] - 0.08, 0.27, S[2] + 0.18], max(w, call)), [S[0] + 0.33, 0.02, S[2] + 0.02], st), door = m3([S[0] + 0.21 + sw * 0.02, -0.2, S[2] - 0.13], [S[0] + 0.3, -0.05, S[2] - 0.03], max(ward, w * 0.4)), [hr, hl] = both(R, T, 0.176, 0.285, [slack(S, 1, die, toss), slack(S, -1, die, door)]);
      R.add('safeDoor', place(hl[0] + 0.05, hl[1], hl[2] + 0.02, die * 1.3 - ward * 0.05, -0.12 + ward * 0.1), { tint: WHITE, gk: R.gk * (0.6 + ward * 3) }); if (st < 0.5) R.add('coins', place(hr[0] + 0.02, hr[1], hr[2] + 0.02, 0, q.time * 0.6), own);
    },
    secretary(R, m, q, s) {
      const st = blow(s), w = s.w, die = q.die, call = go(s, 'call', m.state === 'call' || m.state === 'slam', 7); R.tone = R.tint; R.tint = dye(R, m, m.def.color, 1.6);
      const T = biped(R, s, q, { ...LEGS, torso: 'secTorso', out: 0.066, S: OFFICE_WALK.secretary, D: 0.5, lift: 0.045, lean: 0.01, bob: 0.008, rock: 0.05, sway: 0.02, twist: 0.12, toe: 0.05, yaw: -w * 0.25 + st * 0.3, pitch: -w * 0.05 + st * 0.08 }), S = apply(T, [0, 0, 0.28]);
      R.add('secHead', mul(T, place(0.012, 0, 0.352, 0.04 - call * 0.3 + die * 0.3, s.look * 0.8 * (1 - die), 0.05 * sin(q.time * 0.8))));
      const cast = m3(m3([S[0] + 0.18, 0.15, S[2] - 0.16], [S[0] + 0.05, 0.26, S[2] + 0.13], w), [S[0] + 0.33, 0.05, S[2] + 0.02], st), pad = [S[0] + 0.2, -0.12, S[2] - 0.13], [, hl] = both(R, T, 0.128, 0.285, [slack(S, 1, die, m3(cast, [S[0] + 0.1, 0.27, S[2] + 0.28], call)), slack(S, -1, die, m3(pad, [S[0] + 0.1, -0.27, S[2] + 0.28], call))]); R.add('clipboard', place(hl[0] + 0.02, hl[1], hl[2] + 0.02, -0.55 - call * 0.6 + die * 0.5, 0.3), own);
      for (let i = 0; i < 6; i++) { const g = q.time * (1.5 + w * 2 + call * 3) + i * 1.0472, r = 0.42 + w * 0.12 + call * 0.16 + sin(q.time * 1.3 + i * 2) * 0.03, z = 0.6 + sin(g * 1.7 + i) * 0.14 + call * 0.2; R.add('sheet', place(cos(g) * r, sin(g) * r, mix(z, 0.012 + i * 0.004, sm(die)), (1.2 + sin(g * 2) * 0.35) * (1 - die), g + 1.57, sin(g * 3 + i) * 0.3 * (1 - die), 0.95), { tint: WHITE }); } // the minutes, taking themselves
    },
  };
};
