// Poses. Turns each creature's state into placed model parts, with two-bone limbs so feet meet the floor.
import { mat, mul, apply, place, bone, joint, lin } from './core.js';
import { CLASSES } from '../../data/classes.js';

const { sin, cos, PI, abs, max, min } = Math, TAU = PI * 2, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), mix = (a, b, t) => a + (b - a) * t, ease = (t) => t * t * (3 - 2 * t);
export const TIER = ['#8d9196', '#7396b4', '#6d7288', '#c6cbdc'], TIER_GLOW = ['#ffcf8a', '#5fd0ff', '#ff9a4c', '#c08bff'];
const WHITE = [1, 1, 1], lighten = (c, k) => lin(c).map((v) => mix(v, 1, k));

/** Collects parts for one frame. root places the whole creature; flash, rim and frost colour every part of it. */
export class Rig {
  constructor(put) { this.put = put; this.flash = 0; this.rim = null; this.frost = 0; this.tint = WHITE; this.glow = WHITE; this.gk = 1; this.dip = 0; }
  start(x, y, z, a, s, o = {}) { this.root = mat(a, x, y, z - this.dip, s); this.flash = o.flash || 0; this.rim = o.rim || null; this.frost = o.frost || 0; this.tint = o.tint || WHITE; this.glow = o.glow || WHITE; this.gk = o.gk ?? 1; }
  add(name, M, o) { this.put(name, mul(this.root, M), o?.tint || this.tint, o?.glow || this.glow, o?.gk ?? this.gk, this.flash, this.rim, this.frost); }
  /** Two-part limb from a to c. */
  limb(up, low, a, c, l1, l2, pole, o) { const j = joint(a, c, l1, l2, pole), P = pole; this.add(up, bone(a, j, l1, P), o); this.add(low, bone(j, c, l2, P), o); return j; }
}

// Lower arm that ends in a hand gripping something along `dir`
export const handMat = (h, dir, up = [0, 0, 1]) => { const l = Math.hypot(...dir) || 1, x = dir.map((v) => v / l); let y = [up[1] * x[2] - up[2] * x[1], up[2] * x[0] - up[0] * x[2], up[0] * x[1] - up[1] * x[0]]; const n = Math.hypot(...y) || 1; y = y.map((v) => v / n); const z = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]]; return [x[0], y[0], z[0], h[0], x[1], y[1], z[1], h[1], x[2], y[2], z[2], h[2]]; };

/** One foot of a two-legged walk: on the ground it moves back exactly as fast as the body moves forward, so it never slides. */
export function stride(ph, S, D, lift) { let u = (ph / TAU) % 1; if (u < 0) u += 1; const A = (D * S) / 2; if (u < D) { const t = u / D; return [A * (1 - 2 * t), 0, t > 0.66 ? (t - 0.66) * 1.7 : t < 0.16 ? -(0.16 - t) * 2.2 : 0]; } const v = (u - D) / (1 - D); return [mix(-A, A, ease(v)), lift * sin(PI * v) ** 0.8, mix(0.6, -0.35, ease(min(1, v * 1.15)))]; }

/** Any two-legged person. p names the parts to use, o is the pose. */
function person(R, p, o) {
  const b = o.bulk || 1, k = 1.2, w = o.walk * k, mv = o.move, S0 = TAU / (3.4 * k * 1.06), D = 0.275, H = 0.47 - mv * (0.024 + 0.02 * cos(2 * (w - PI / 2 - PI * D))) + (1 - mv) * sin(o.time * 2 + o.id) * 0.004, g = o.gait || 0, lean = mv * 0.15 * cos(g), sway = sin(w) * 0.05 * mv, act = o.act;
  for (const s of [-1, 1]) { // running: each foot lands, holds its spot while the body passes over it, then swings through
    const [fx, fz, fp] = stride(w + (s > 0 ? PI : 0) - PI / 2, S0, D, 0.12), pt = fp * mv, foot = [mix(s * 0.035, fx * cos(g), mv) + 0.01, s * 0.085 * b + fx * sin(g) * mv, 0.053 + fz * mv + max(0, pt) * 0.05]; R.limb(p.thigh, p.shin, [0, s * 0.072 * b, H - 0.02], foot, 0.225, 0.19, [1, s * 0.16 + g * 0.5 * mv, 0]); R.add(p.boot, place(...foot, pt, s * 0.16 + g * 0.6 * mv));
  }
  const hit = act === null ? 0 : sin(min(1, act * 1.25) * PI), twist = o.twist || 0, T = place(sway * 0.12, sway * 0.12, H, lean, twist - sway * 1.4, sway * 0.3), S = 0.325;
  R.add(p.torso, T);
  if (p.flap) for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU + 0.45, back = 0.5 - 0.5 * cos(a), sw = 0.13 + mv * (0.16 * back + abs(sin(w)) * 0.1) + sin(o.time * 2.2 + i * 1.7 + w * 0.8) * (0.025 + 0.05 * mv); R.add(p.flap, mul(place(sway * 0.12, 0, H + 0.02), mul(place(cos(a) * 0.066, sin(a) * 0.08, 0, 0, a), place(0, 0, 0, -sw, 0)))); }
  const look = o.look || 0; o.T = T; o.headM = mul(T, place(0.012, 0, S + 0.055, -lean * 0.8 + (o.nod || 0), look - twist * 0.6 + sin(o.time * 0.7 + o.id) * (mv ? 0 : 0.12))); R.add(p.head, o.headM);
  // Hands, then whatever they hold
  const wt = o.weapon, melee = wt === 'blade' || wt === 'hammer' || wt === 'tool', two = wt === 'rifle' || wt === 'shotgun' || wt === 'hammer', sh = [-1, 1].map((s) => apply(T, [0, s * 0.175 * b, S - 0.03]));
  let hand, off, dir = [1, 0, 0], upv = [0, 0, 1]; const rec = act !== null && !melee ? max(0, 1 - act * 4.5) : 0, cast = o.cast ? hit : 0, zz = H + S;
  if (melee) { // wind up over the shoulder, then through
    const k = act === null ? 0 : act < 0.36 ? ease(act / 0.36) : 1, sw = act === null || act < 0.36 ? 0 : ease(min(1, (act - 0.36) / 0.26)), rest = act === null ? 1 : max(0, (act - 0.72) / 0.28), a0 = mix(0.95, 2.35, k * (1 - sw)), an = mix(mix(a0, -0.55, sw), 0.95, rest), yaw = mix(mix(0.15, 0.75, k * (1 - sw)), -0.7, sw * (1 - rest));
    dir = [cos(an) * cos(yaw), cos(an) * sin(yaw), sin(an)]; const r = mix(0.2, 0.27, sw * (1 - rest)); hand = [0.05 + r * max(0.15, cos(an * 0.55)), 0.12 * b + yaw * 0.12, zz - 0.17 + sin(an) * 0.17]; upv = [-sin(an), 0, cos(an)]; off = two ? hand.map((v, i) => v - dir[i] * 0.12) : [0.13 + hit * 0.05, -0.2 * b, zz - 0.22];
  } else if (two) { const rn = mv * 0.03; hand = [0.13 - rec * 0.05, 0.09 * b, zz - 0.13 - rn + rec * 0.012]; dir = [1, -0.1, -0.05 - rn * 3 + rec * 0.12 + (act === null ? -0.12 : 0)]; off = [hand[0] + 0.2, hand[1] - 0.045, hand[2] + 0.005 - (act === null ? 0.02 : 0)]; } else if (wt === 'focus') { hand = [0.2 + cast * 0.09, 0.13 * b, zz - 0.13 + cast * 0.13 + sin(o.time * 2) * 0.006]; dir = [1, 0, 0.55 + cast * 0.3]; off = [0.12 + cast * 0.2, -0.15 * b, zz - 0.2 + cast * 0.24]; } else if (wt) { hand = [0.25 - rec * 0.045 + cast * 0.05, 0.1 * b, zz - 0.1 + rec * 0.03 + cast * 0.06]; dir = [1, 0, rec * 0.3 + cast * 0.3]; off = o.shield ? [0.16, -0.16 * b, zz - 0.2] : [0.06 - sin(w) * 0.12 * mv + cast * 0.16, -0.23 * b, zz - 0.3 + cast * 0.26]; } else {
    const g = (s) => { const q = mv ? sin(w + (s > 0 ? 0 : PI)) * 0.14 * mv : 0; return [0.04 + q, s * 0.225 * b, zz - 0.32 + abs(q) * 0.2 + (o.fold && s > 0 ? 0.12 : 0)]; }; hand = g(1); off = g(-1); if (o.fold) { hand = [0.13, 0.05, zz - 0.19]; off = [0.14, -0.06, zz - 0.2]; }
  }
  if (cast && o.shield) off = [0.18, -0.12 * b, zz - 0.12];
  const A = 0.172; R.limb(p.uarm, p.farm, sh[1], hand, A, A, [-0.5, 0.75, -0.55]); R.limb(p.uarm, p.farm, sh[0], off, A, A, [-0.5, -0.75, -0.55]);
  if (o.item) { const M = handMat([hand[0] + dir[0] * 0.012, hand[1], hand[2]], dir, upv); R.add(o.item, wt === 'tool' ? mul(M, mat(0, 0, 0, 0, 1.4)) : M, o.itemO); } // a wrench has to be seen from up here
  if (o.shield) R.add(o.shield, mul(place(off[0] + 0.045, off[1] - 0.02, off[2] + 0.02, 0, -0.15, 0, 0.92), mat(0)), o.shieldO);
  o.hand = hand; o.dir = dir;
}

const HERO = {
  marine: { torso: ['marineLight', 'marineTorso'], head: ['bareHead', 'marineHelm'], uarm: 'marineUarm', farm: 'marineFarm', thigh: 'marineThigh', shin: 'marineShin', boot: 'marineBoot', bulk: 1.1 },
  psion: { torso: ['psionTorso', 'psionTorsoA'], head: ['psionHood', 'psionHelm'], uarm: 'psionUarm', farm: 'psionFarm', thigh: 'psionThigh', shin: 'psionShin', boot: 'psionBoot', flap: 'flap', bulk: 0.88 },
  engineer: { torso: ['engTorso', 'engTorsoA'], head: ['bareHead', 'engHelm'], uarm: 'engUarm', farm: 'engFarm', thigh: 'engThigh', shin: 'engShin', boot: 'engBoot', bulk: 1 },
};
/** Which model a piece of gear uses: most have a plain one and a fancy one, the Engineer's tools have one each. */
export const variant = (base) => (base.startsWith('tool') ? +base.slice(-1) : +base.slice(-1) > 2 ? 3 : 1);
/** Colours for a piece of gear, by tier and rarity. */
export function gearLook(it, base = it?.base) {
  const k = +base.slice(-1) - 1, s = it?.rarity === 'unique' || it?.protocol, set = it?.rarity === 'set';
  return { tint: lin(s ? '#d6a94e' : set ? '#6fb87e' : TIER[k] || TIER[0]), glow: lin(s ? '#ffcf5a' : set ? '#7dffa0' : TIER_GLOW[k] || TIER_GLOW[0]) };
}
export function hero(R, G, o = {}) {
  const p = G.p, c = CLASSES[G.hero.cls], P = HERO[G.hero.cls], eq = G.hero.equip, tier = eq.chest ? +eq.chest.base.slice(-1) - 1 : -1, wt = eq.weapon ? G.S.weapon.type : null, gl = wt ? gearLook(eq.weapon) : null;
  if (wt === 'focus' && !(eq.weapon.rarity === 'unique')) gl.glow = lin(c.trim);
  R.start(p.x || 0, p.y || 0, 0, p.face, 1.06, { flash: p.hurt > 0.12 ? 0.09 : 0, tint: tier < 0 ? lin(c.color).map((v) => v * 0.8) : lighten(c.color, [0.02, 0.06, 0.1, 0.24][tier]), glow: lin(eq.helm ? c.visor : c.trim), gk: 1, rim: o.rim, frost: p.chill > 0 ? 0.5 : 0 });
  if (p.dead) R.root = mul(R.root, place(0.42, 0, 0.13, -1.5, 0, 0)); // down, on their back
  const mv = p.moving ? 1 : 0; o.mv = o.mv === undefined ? mv : o.mv;
  const pose = { time: G.time, id: 1, walk: p.walk, move: o.mv, gait: p.gait || 0, act: p.act ? min(1, p.act.t / p.act.dur) : null, cast: p.act?.look === 'cast', weapon: wt, item: wt ? `${wt}${variant(eq.weapon.base)}` : null, itemO: gl, bulk: P.bulk };
  if (eq.offhand?.base.startsWith('shield')) { pose.shield = `shield${variant(eq.offhand.base)}`; pose.shieldO = gearLook(eq.offhand); }
  person(R, { ...P, torso: P.torso[tier < 0 ? 0 : 1], head: P.head[eq.helm ? 1 : 0] }, pose); return pose;
}

const FOLK = { soldier: ['#5a6347', 1.12], medic: ['#c9ced2', 0.94], robed: ['#54486e', 0.92], dealer: ['#6e3f3a', 1], brawler: ['#a8372a', 1.22], surveyor: ['#6a5a48', 0.92], driller: ['#8a5a40', 1.24], cook: ['#7a3340', 1.12], tinker: ['#d9d3c4', 0.9], clerk: ['#3f6350', 0.94] };
export function npc(R, o, time) {
  const [c, bulk] = FOLK[o.look], suit = o.look === 'brawler' ? 'soldier' : o.look; R.start(o.x, o.y, 0, o.face, 1.06, { tint: lin(c).map((v) => v * 1.25), glow: lin('#ffd9a0') });
  person(R, { torso: `${suit}Torso`, head: `${suit}Head`, uarm: 'folkUarm', farm: 'folkFarm', thigh: 'engThigh', shin: 'engShin', boot: 'engBoot', flap: o.look === 'robed' ? 'flap' : null }, { time, id: o.x, walk: 0, move: 0, act: null, weapon: o.look === 'soldier' ? 'rifle' : null, item: o.look === 'soldier' ? 'rifle1' : null, itemO: gearLook(null, 'rifle1'), fold: o.look !== 'soldier', bulk, look: sin(time * 0.35 + o.x) * 0.35 });
}

// ---------- the engineer's machines ----------
/**
 * The Siege Walker. Its legs go where it goes and its guns point where it aims, so they turn apart from each other. The steps come from the ground it really covers, one foot is always down, and the weight rolls over onto it.
 * All of that is worked out here from where it was last drawn, so a friend's walker moves the same way.
 */
const LEG = { S: 0.8, D: 0.6, lift: 0.085 };
function walker(R, t, time) {
  const s = (t._gait ||= { x: t.x, y: t.y, time, yaw: t.face, ph: 0, v: 0, mv: 0, lean: 0, rec: 0, turn: false }), dt = clamp(time - s.time, 0, 0.1); s.time = time;
  if (dt > 0) {
    let dx = t.x - s.x, dy = t.y - s.y, d = Math.hypot(dx, dy); if (d > 1.2) d = dx = dy = 0; s.x = t.x; s.y = t.y; const was = s.v, diff = (a, b) => { const q = (b - a) % TAU; return q > PI ? q - TAU : q < -PI ? q + TAU : q; }; s.v = mix(s.v, d / dt, min(1, dt * 9));
    if (s.v > 0.15 && d > 0) { const to = Math.atan2(dy, dx), back = abs(diff(t.face, to)) > 1.9; s.yaw += clamp(diff(s.yaw, back ? to + PI : to), -dt * 5, dt * 5); s.ph += (d * cos(diff(s.yaw, to)) * TAU) / (LEG.S * 1.05); s.turn = false; } // backwards rather than round and round
    else { const q = diff(s.yaw, t.face); s.turn = abs(q) > (s.turn ? 0.05 : 0.5); if (s.turn) { s.yaw += clamp(q, -dt * 2.4, dt * 2.4); s.ph += dt * 6; } } // the guns have come too far round: a few steps on the spot
    s.mv = mix(s.mv, s.v > 0.15 ? min(1, s.v / 0.8) : s.turn ? 0.4 : 0, min(1, dt * 8)); s.lean = mix(s.lean, clamp((s.v - was) / dt, -4, 4) * 0.035, min(1, dt * 7)); s.rec = t.shot > 0 ? 1 : s.rec * Math.exp(-dt * 5);
  }
  const a = s.yaw - t.face, c = cos(a), n = sin(a), rot = (x, y, z) => [x * c - y * n, x * n + y * c, z], mv = s.mv, roll = sin(s.ph - 0.6) * 0.055 * mv, h = 0.468 - mv * 0.034 + cos(2 * s.ph - 1.4) * 0.014 * mv - s.rec * 0.03 + sin(time * 1.7) * 0.004 * (1 - mv);
  for (const q of [-1, 1]) { const [fx, fz, fp] = stride(s.ph + (q > 0 ? PI : 0), LEG.S, LEG.D, LEG.lift); R.limb('loadThigh', 'loadShin', rot(-0.02, q * 0.16, h - 0.03 - roll * q * 0.12), rot(fx * mv - 0.01, q * (0.18 - 0.015 * mv), 0.033 + fz * mv), 0.23, 0.215, rot(-1, 0, 0)); R.add('loadFoot', place(...rot(fx * mv - 0.01, q * (0.18 - 0.015 * mv), 0.033 + fz * mv), fp * mv * 0.45, a + q * 0.08)); }
  const B = place(-s.rec * 0.035, roll * 0.4, h, s.lean + mv * 0.04 - s.rec * 0.09, 0, roll); R.add('walkBody', B); for (const q of [-1, 1]) R.add('mortar', mul(B, place(-s.rec * 0.09, q * 0.13, 0.23, -0.45 - s.rec * 0.12)));
}
export function pet(R, t, time, mv) {
  const kind = t.kind, o = { flash: t.flash > 0.04 ? 0.8 : 0, tint: lin({ drone: '#7fa8b0', walker: '#c08f3e', turret: '#7fa8b0', flamer: '#c25f34', pylon: '#8a74c4', mine: '#8a9198' }[kind] || '#8a9198'), glow: lin(kind === 'pylon' ? '#c9a2ff' : kind === 'mine' ? '#ff4a3a' : '#9dffe0') }, rec = t.shot > 0 ? 1 : 0;
  if (kind === 'drone') { const h = 0.66 + sin(time * 4 + t.x) * 0.05; R.start(t.x, t.y, h, t.face, 1, o); const B = place(0, 0, 0, 0.12 * mv, 0, sin(time * 3 + t.y) * 0.07); R.add('droneBody', B); let i = 0; for (const x of [0.098, -0.112]) for (const s of [-1, 1]) R.add('rotor', mul(B, place(x, s * 0.2, 0.07, 0, time * 42 + i++))); return; }
  R.start(t.x, t.y, 0, t.face, kind === 'walker' ? 1.05 : 1, o);
  if (kind === 'walker') { walker(R, t, time); } else if (kind === 'mine') { o.glow = lin('#ff4a3a'); R.gk = sin(time * 9) > 0 ? 1.6 : 0.1; R.add('mine', mat(0)); } else if (kind === 'pylon') { R.add('pylonBase', mat(0.4)); R.gk = 1 + sin(time * 13) * 0.25; R.add('orb', place(0, 0, 1.0 + sin(time * 2) * 0.015, 0, time)); } else { R.add('turretBase', mat(-t.face)); R.add(kind === 'flamer' ? 'flamerHead' : 'turretHead', place(-rec * 0.035, 0, 0.29, 0.03)); }
}

