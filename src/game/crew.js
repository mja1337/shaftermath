// What lives in the Deep Seam, apart from walking, biting and shooting, which is in monsters.js. The numbers are in data/seam.js, and the roof is in seam.js.
// All of this runs where the monsters are decided.
import { SHRIEK, DIG, STICK, CHARGE, HOLDS_UP, MOLE, DRILL } from '../data/seam.js';
import { SCENERY } from '../data/scenery.js';
import { scale } from '../data/monsters.js';
import { makeMonster, walkTo, chase, pickTarget, hitDmg, help } from './monsters.js';
import { hurtTarget, hurtMonster, blastPlayers, hitProps, foesIn, shoot, lob, area } from './combat.js';
import { pileAt, standing, dugOut, giveWay, raise } from './seam.js';
import { flowDir, hasLOS, isRock, moveBody, nearestFree } from './path.js';
import { burst, ring, flash, smoke, swing, quake, decal, chips } from './fx.js';
import { sfx } from '../core/audio.js';
import { rng, dist, angleDiff } from '../core/util.js';

const EARTH = '#6b5a48', toward = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);
const look = (m, a, dt, k = 6) => { m.face += angleDiff(m.face, a) * Math.min(1, dt * k); };
const roll = (m, k = 1) => rng.range(...m.def.dmg) * m.dmgK * k;

/** Anything they do on top of the usual, once awake. True if that was all for this step. */
export function crewAI(G, m, dt) {
  if (m.def.digs) return hewerAI(G, m, dt);
  if (m.def.charges) return ponyAI(G, m, dt);
  if (m.def.burrows) return moleAI(G, m, dt);
  return false;
}

/** The first of a flock to see you tells everybody else. */
export function shriek(G, m) {
  const id = m.pack || m; if (id.told) return; id.told = true; m.tell = G.time;
  ring(G, m.x, m.y, SHRIEK * 0.55, '#ffe45c', 0.5); sfx('shriek', undefined, 1, m); G.noise(SHRIEK, m);
}

/** A Collier that is cut off from you goes to the nearest stones and works its way through. */
function hewerAI(G, m, dt) {
  const L = G.level; if (m.state === 'wind') return false; const t = L.piles.some(standing) && pickTarget(G, m), stop = () => { if (m.state === 'dig') { m.state = 'chase'; m.cd = Math.max(m.cd, 0.4); } return false; };
  if (!t || hasLOS(L, m.x, m.y, t.x, t.y)) return stop(); const reach = (q) => dist(q, m), q = L.piles.filter(standing).sort((a, b) => reach(a) - reach(b))[0], far = reach(q);
  if (far > DIG.near && (far > DIG.far || flowDir(L, G.flow, m.x, m.y))) return stop(); // it can walk round
  if (far > DIG.near) { m.state = 'chase'; walkTo(G, m, q.x, q.y, dt); return true; }
  if (m.state !== 'dig') { m.state = 'dig'; m.t = 0; } const was = m.t; m.t += dt; look(m, toward(m, q), dt, 9); q.t -= dt * DIG.rate;
  if (Math.floor(was / 0.55) !== Math.floor(m.t / 0.55)) { chips(G, q.x, q.y, 'stone', 3); sfx('rock_chip', 0.8, 1, q); } if (q.t <= 0) { q.t = 0.001; dugOut(G, q); m.state = 'chase'; } return true;
}

/** Dynamite. It is not particular about who is standing there, and it takes props down too. */
export function throwStick(G, m, target, wide = 0.7) {
  const a = rng.range(0, 6.28), miss = rng.range(0, wide), to = nearestFree(G.level, target.x + Math.cos(a) * miss, target.y + Math.sin(a) * miss, 0.2, 2) || target, { x, y } = to, air = 0.28 + Math.hypot(x - m.x, y - m.y) * 0.055, heat = roll(m), foe = STICK.foe * scale(m.lvl).life, L = G.level;
  lob(G, { x: m.x + Math.cos(m.face) * 0.4, y: m.y + Math.sin(m.face) * 0.4, x1: x, y1: y, z: 26, color: STICK.color, land() {} }); area(G, { x, y, r: STICK.r, t: air + STICK.fuse, marker: true, color: '#ff7a3c', team: 'm' }); sfx('throw', undefined, 1, m); sfx('fuse', undefined, 1, to);
  G.after(air + STICK.fuse, () => {
    const r = STICK.r; flash(G, x, y, r * 1.7, '#ff8a3c', 0.3); ring(G, x, y, r, '#ff8a3c', 0.35, { thick: true }); burst(G, x, y, '#ff8a3c', 20, { speed: r * 2.6, up: 90, glow: true, size: 3 }); smoke(G, x, y, 6); decal(G, x, y, '#0c0a08', r * 0.55); sfx('explode', 0.7, 1, to); quake(G, 5);
    for (const q of foesIn(G, x, y, r)) if (hasLOS(L, x, y, q.x, q.y)) { const g = toward(to, q); hurtMonster(G, q, { heat: foe * rng.range(0.85, 1.15) }, { src: 'env', knock: { x: Math.cos(g), y: Math.sin(g), d: 0.3 } }); }
    blastPlayers(G, x, y, r, { heat }, m); hitProps(G, x, y, r, 3);
  });
}

/** What a charging body has just run into: a prop or some other scenery, a pile of stones, or nothing but rock. */
function inTheWay(L, m, dir, reach) {
  for (const s of [0, 0.35, -0.35]) for (let d = m.r * 0.6; d <= reach; d += 0.25) { const x = m.x + Math.cos(dir) * d - Math.sin(dir) * s, y = m.y + Math.sin(dir) * d + Math.cos(dir) * s, q = pileAt(L, x, y); if (q) return { pile: q }; if (isRock(L, x, y)) break; const o = L.objs.find((v) => v.solid && (v.x | 0) === (x | 0) && (v.y | 0) === (y | 0)); if (o) return { o }; }
  return {};
}
/** One step of a charge. Returns how far it got the way it was going, so sliding along a wall it has run into does not count. */
function onward(L, m, v) { const { x, y } = m, c = Math.cos(m.dir), s = Math.sin(m.dir); moveBody(L, m, c * v, s * v); return (m.x - x) * c + (m.y - y) * s; }
/** Paws the ground, then runs in a straight line. Step aside, and it takes out whatever was behind you. */
function ponyAI(G, m, dt) {
  const L = G.level, t = pickTarget(G, m); m.bolt = (m.bolt ?? rng.range(0.4, 1.6)) - dt; if (!t) return false;
  if (m.state === 'aim') {
    m.t += dt; if (m.t < CHARGE.aim * 0.6) { m.dir = toward(m, t); look(m, m.dir, dt, 12); } if (m.t >= CHARGE.aim) { m.state = 'rush'; m.t = 0; m.hitRush = false; m.face = m.dir; sfx('charge', undefined, 1, m); } return true;
  }
  if (m.state === 'rush') {
    m.t += dt; m.face = m.dir; const v = CHARGE.speed * dt, moved = onward(L, m, v); m.walk += moved * 3; smoke(G, m.x, m.y, 1, '#5b5248');
    if (!m.hitRush && dist(m, t) < m.r + t.r + 0.3) { m.hitRush = true; hurtTarget(G, t, { phys: roll(m, CHARGE.hit) }, m, { rush: true }); quake(G, 5); }
    const met = moved < v * 0.35; if (!met && m.t < CHARGE.time) return true; m.state = 'chase'; m.bolt = CHARGE.gap * m.cdK; m.cd = 0.5;
    if (met) { const { o } = inTheWay(L, m, m.dir, m.r + 0.9); if (o) G.dent(o, 9); m.stun = CHARGE.daze; quake(G, 4); sfx('slam', 0.6, 1, m); burst(G, m.x + Math.cos(m.dir) * 0.5, m.y + Math.sin(m.dir) * 0.5, '#8a7a66', 12, { up: 90 }); } return true;
  }
  const d = dist(m, t) - t.r; if (m.state !== 'chase' || m.bolt > 0 || d < CHARGE.close || d > CHARGE.far || !hasLOS(L, m.x, m.y, t.x, t.y)) return false;
  m.state = 'aim'; m.t = 0; m.dir = toward(m, t); sfx('snort', undefined, 1, m); return true;
}

/** A Timberman was holding the roof up. Now nobody is. */
export function letGo(G, m) { if (G.auth && m.def.holds && !m.noLoot) giveWay(G, m.x, m.y, HOLDS_UP, true); }

// ---------- The Mole ----------

/** Fights you for a while, then goes under the floor and comes up where you are standing. Nothing touches it down there, except the roof. */
function moleAI(G, m, dt) {
  const L = G.level, t = pickTarget(G, m), mad = m.life / m.maxLife < 0.4 ? 1.35 : 1;
  if (m.state === 'burrow') {
    m.t += dt; if (!t) { surface(G, m, L.den || m); return true; } const a = toward(m, t), d = dist(m, t), v = Math.min(d, MOLE.speed * mad * dt); m.face = a; m.x += Math.cos(a) * v; m.y += Math.sin(a) * v; // straight through rock, props and all
    if ((m.trail = (m.trail || 0) - v) <= 0) { m.trail = 0.55; if (!isRock(L, m.x, m.y)) { burst(G, m.x, m.y, EARTH, 5, { up: 60, speed: 1.4, z: 2 }); chips(G, m.x, m.y, 'stone', 2); sfx('burrow', undefined, 0.7, m); } }
    if ((m.t < MOLE.least || d > 0.5) && m.t < MOLE.most) return true; const to = nearestFree(L, m.x, m.y, 0.42, 6); if (!to) return true;
    Object.assign(m, { x: to.x, y: to.y, state: 'heave', t: 0 }); area(G, { ...to, r: MOLE.r, t: MOLE.warn / mad, marker: true, color: '#d8a05a', team: 'm' }); sfx('rumble', undefined, 1, m); return true;
  }
  if (m.state === 'heave') { m.t += dt * mad; if (rng.chance(dt * 20)) burst(G, m.x + rng.range(-0.8, 0.8), m.y + rng.range(-0.8, 0.8), EARTH, 2, { up: 80, z: 2 }); if (m.t < MOLE.warn) return true; surface(G, m, m); blastPlayers(G, m.x, m.y, MOLE.r, { phys: roll(m, 1.3) }, m); quake(G, 8); return true; }
  if (!t || m.state !== 'chase') return false; if (!m.told) { m.told = true; ring(G, m.x, m.y, MOLE.tell * 0.4, '#ff9ab0', 0.6); G.noise(MOLE.tell, m); } m.out = (m.out ?? MOLE.up) - dt * mad; if (m.out > 0 && !(dist(m, t) > 7 && m.out < MOLE.up - 1.5)) return false;
  Object.assign(m, { state: 'burrow', t: 0, hidden: true, trail: 0, wake: false }); burst(G, m.x, m.y, EARTH, 24, { up: 130 }); smoke(G, m.x, m.y, 6, EARTH); chips(G, m.x, m.y, 'stone', 8); sfx('burrow', undefined, 1, m); return true;
}
function surface(G, m, at) {
  const to = nearestFree(G.level, at.x, at.y, 0.42, 6) || at; Object.assign(m, { x: to.x, y: to.y, state: 'chase', t: 0, hidden: false, out: MOLE.up * rng.range(0.85, 1.15), cd: 0.45 });
  ring(G, m.x, m.y, MOLE.r, '#d8a05a', 0.35, { thick: true }); burst(G, m.x, m.y, EARTH, 30, { up: 150, speed: 4 }); smoke(G, m.x, m.y, 8, EARTH); decal(G, m.x, m.y, '#1c1510', 1.3); sfx('slam', 0.7, 1, m);
}
/** The roof has come down on something that was busy. Called just before it is hurt. */
export function flushed(G, m) {
  if (m.state === 'burrow' || m.state === 'heave') { surface(G, m, m); m.stun = MOLE.flushed; m.out = MOLE.up; } // brought up, and in no state to do anything about it
  if (m.def.drills) { m.state = 'stuck'; m.t = 0; m.stun = Math.max(m.stun, DRILL.jam); sfx('drill_jam', undefined, 1, m); }
}

/** The same for roof that a Hewer pulled down. A drill only wedges in the middle of a charge, and not in two charges running, so it takes good timing and never holds the machine for good. */
export function wedged(G, m) {
  if (!m.def.drills) { flushed(G, m); return; } if (m.state !== 'rush' || m.runs === (m.wedge ?? -9) + 1) return; m.wedge = m.runs; flushed(G, m); m.special = Math.max(m.special, 2.2);
}

// ---------- The Contractor ----------

const CREW = ['hewer', 'hewer', 'canary', 'canary', 'shotfirer'], LINES = ['“You there. HOLD THIS UP.”', '“Double rate after midnight, that. DOUBLE RATE.”'];
/** The machine is armoured in front and slow to turn. It charges through props, so the roof falls behind it, and if it meets solid rock it is stuck there with its back to you. */
export function contractorAI(G, m, dt) {
  const L = G.level, t = pickTarget(G, m); if (!t) return; const a = toward(m, t), d = dist(m, t) - t.r, hp = m.life / m.maxLife, fury = hp < 0.36 ? 1.3 : hp < 0.68 ? 1.12 : 1;
  m.phase ||= 0; m.special = (m.special ?? 2.4) - dt * fury; m.t += dt * fury;
  if (m.state === 'stuck') { m.state = 'chase'; m.cd = 0.7; m.special = Math.max(m.special, 1.8); smoke(G, m.x + Math.cos(m.face), m.y + Math.sin(m.face), 5, '#8a7a66'); sfx('drill', undefined, 1, m); } // it only gets here once it has pulled itself free
  if (m.state !== 'rush' && ((m.phase === 0 && hp < 0.68) || (m.phase === 1 && hp < 0.36))) { m.phase++; m.state = 'call'; m.t = 0; G.shout(null, LINES[m.phase - 1], '#ffcf6a'); sfx('boss'); quake(G, 8); }
  if (m.state === 'call') { if (m.t > 1) { shift(G, m); m.state = 'chase'; m.cd = 0.6; m.special = 1.6; } return; }
  if (m.state === 'aim') {
    if (m.t < DRILL.aim * 0.62) { m.dir = a; look(m, a, dt, 7); } if (rng.chance(dt * 14)) burst(G, m.x + Math.cos(m.face) * 1.6, m.y + Math.sin(m.face) * 1.6, '#ffd060', 2, { glow: true, up: 70 });
    if (m.t > DRILL.aim) { m.runs = (m.runs || 0) + 1; m.state = 'rush'; m.t = 0; m.hitRush = false; m.face = m.dir; sfx('charge', undefined, 1, m); } return;
  }
  if (m.state === 'rush') { bore(G, m, t, dt); return; }
  if (m.state === 'slam') {
    if (m.t < 0.95) return; const r = DRILL.slam; ring(G, m.x, m.y, r, '#ffb27a', 0.4, { thick: true }); burst(G, m.x, m.y, '#8a7a66', 34, { speed: 8, up: 130 }); smoke(G, m.x, m.y, 10, '#6b6154'); decal(G, m.x, m.y, '#15110d', 2);
    blastPlayers(G, m.x, m.y, r, { phys: roll(m, 1.3) }, m); hitProps(G, m.x, m.y, r, 9); quake(G, 12); G.rumble?.(1, 1, 300); sfx('slam', undefined, 1, m); m.state = 'chase'; m.cd = 0.8; m.special = 2.6; return;
  }
  if (m.state === 'wind') {
    look(m, a, dt, 2.5); if (m.t < m.def.wind) return; m.state = 'chase'; m.cd = m.def.cd / fury;
    if (m.trick === 'spoil') { for (let i = -2; i <= 2; i++) shoot(G, { x: m.x + Math.cos(m.face) * 1.2, y: m.y + Math.sin(m.face) * 1.2, dir: m.face + i * 0.19 + rng.range(-0.05, 0.05), speed: rng.range(7.5, 9), range: 10, team: 'm', dmg: { phys: roll(m, 0.6) }, look: 'bullet', color: '#d8c0a0', r: 0.22, src: m }); chips(G, m.x + Math.cos(m.face) * 1.2, m.y + Math.sin(m.face) * 1.2, 'stone', 6); sfx('drill', undefined, 1, m); m.trick = ''; m.special = 2; return; }
    swing(G, m.x, m.y, m.face, m.def.range + 0.9, '#ffcf8a', 0.22, 2.2); sfx('drill', undefined, 1, m); if (d < m.def.range + 0.5 && Math.abs(angleDiff(m.face, a)) < 1.1) hurtTarget(G, t, hitDmg(m), m); return;
  }
  look(m, a, dt, 6 * m.def.turn); const front = Math.abs(angleDiff(m.face, a)) < 0.7;
  if (m.special <= 0 && hasLOS(L, m.x, m.y, t.x, t.y)) {
    m.turn = (m.turn || 0) + 1; const next = d < 2.8 && m.last !== 'slam' ? 'slam' : m.turn % 3 === 0 && m.last !== 'spoil' ? 'spoil' : 'aim'; m.last = next; m.t = 0;
    if (next === 'slam') { m.state = 'slam'; area(G, { x: m.x, y: m.y, r: DRILL.slam, t: 0.95 / fury, marker: true, color: '#ff4a2a', team: 'm' }); } else if (next === 'spoil') { m.state = 'wind'; m.trick = 'spoil'; } else { m.state = 'aim'; m.dir = a; sfx('drill_up', undefined, 1, m); } return;
  }
  if (d < m.def.range) { if (m.cd <= 0 && front) { m.state = 'wind'; m.trick = ''; m.t = 0; } return; }
  chase(G, m, t, dt * fury);
}
/** Straight ahead, through everything but the mine itself. */
function bore(G, m, t, dt) {
  const L = G.level, v = DRILL.speed * dt; m.face = m.dir; for (let i = 0; i < 4; i++) { const met = inTheWay(L, m, m.dir, 1.5); if (met.pile) dugOut(G, met.pile); else if (met.o && (met.o.breakable || SCENERY[met.o.type])) G.dent(met.o, 99); else break; }
  const moved = onward(L, m, v); m.walk += moved * 2; smoke(G, m.x, m.y, 1, '#5b5248');
  if (!m.hitRush && dist(m, t) < m.r + t.r + 0.45) { m.hitRush = true; hurtTarget(G, t, { phys: roll(m, DRILL.hit) }, m, { rush: true }); quake(G, 8); }
  if (moved >= v * 0.35) { if (m.t > DRILL.time) { m.state = 'chase'; m.cd = 0.7; m.special = 2.8; } return; }
  const x = m.x + Math.cos(m.dir) * 1.1, y = m.y + Math.sin(m.dir) * 1.1; Object.assign(m, { state: 'stuck', t: 0, stun: DRILL.stuck, special: 2.2 }); quake(G, 12); G.rumble?.(1, 0.8, 300); sfx('drill_jam', undefined, 1, m); burst(G, x, y, '#8a7a66', 26, { up: 130, speed: 4 }); chips(G, x, y, 'stone', 12);
  if (!G.warned.drill) { G.warned.drill = 1; G.shout(null, 'The drill is stuck. Get behind it', '#7dffb0'); }
}
/** The night shift turns up, and puts some of the props back. */
function shift(G, m) {
  const L = G.level; let n = DRILL.props; for (const o of rng.shuffle([...L.objs])) { if (n < 1) break; if (o.was !== 'timber' || dist(o, m) > 14 || [...G.crew, ...L.mons].some((e) => Math.hypot(e.x - o.x, e.y - o.y) < 1.1)) continue; if (raise(G, o)) { G.wire?.('raise', o.i); n--; } } if (n < DRILL.props) sfx('prop_up', undefined, 1, m);
  for (let i = 0, most = help(m, 3); i < most; i++) { const s = nearestFree(L, m.x + rng.range(-6, 6), m.y + rng.range(-6, 6), 0.3); if (!s) continue; const o = makeMonster(CREW[i % CREW.length], m.lvl - 1, s.x, s.y); Object.assign(o, { state: 'chase', noLoot: true }); o.xp *= 0.4; L.born.push(o); smoke(G, s.x, s.y, 3, '#8a7a66'); }
}
