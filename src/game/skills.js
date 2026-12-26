// What each skill does. Keys match data/classes.js. ctx: { l: level, S, p, x, y: aim point, dir, target }
import { sd, machineSd, SKILLS, droneCount, turretCount, PYLON_SLOW, MINE_STUN, LANDING } from '../data/classes.js';
import { weaponHit, hurtMonster, foesIn, shoot, lob, area, explode, frostNova, chainArc, cloud, el, alive, hitProps, canSee, pierces } from './combat.js';
import { burst, ring, flash, swing, beam, smoke, decal } from './fx.js';
import { nearestFree, moveBody, hasLOS, isFree, clearShot, walkLine, findPath } from './path.js';
import { RUIN, seep } from './traps.js';
import { sfx } from '../core/audio.js';
import { MACHINE_NOISE } from '../data/senses.js';
import { calm } from './senses.js';
import { crewed, onWreck } from './knacks.js';
import { rng, dist, angleDiff } from '../core/util.js';

/** Where a shot starts: at the end of the barrel, or at the player when something is so close that the barrel is already past it. */
const muzzle = (G, p, dir) => { const k = foesIn(G, p.x, p.y, 0.3).length ? 0 : 0.45; return { x: p.x + Math.cos(dir) * k, y: p.y + Math.sin(dir) * k }; };
const SHOT_LOOK = { pistol: ['bullet', '#ffe2a0', 17], rifle: ['bullet', '#ffd070', 20], shotgun: ['bullet', '#ffc07a', 16], focus: ['bolt', '#c9a2ff', 13] };

export function fireWeapon(G, dir, mult = 1, extra = {}, twin = false) {
  if (G.S.knack?.double && !twin) G.after(0.09, () => { if (!G.p.dead) fireWeapon(G, dir, mult, extra, true); });
  const { S, p } = G, w = S.weapon, [look, color, speed] = SHOT_LOOK[w.type] || SHOT_LOOK.pistol, m = muzzle(G, p, dir);
  for (let i = 0; i < w.pellets; i++) {
    const spread = w.pellets > 1 ? (i - (w.pellets - 1) / 2) * 0.11 + rng.range(-0.03, 0.03) : rng.range(-0.015, 0.015);
    shoot(G, { ...m, dir: dir + spread, speed: speed * rng.range(0.95, 1.05), range: w.range + 1.5, team: 'p', dmg: () => weaponHit(S, mult), weapon: true, pierce: pierces(S), heft: w.pellets > 1 ? 0.4 : 1, look, color, ...extra });
  }
  flash(G, m.x, m.y, 0.8, color, 0.08);
  if (w.gun) burst(G, m.x, m.y, '#ffcf7a', 3, { dir, spread: 0.5, speed: 4, life: 0.15, glow: true, up: 10 });
  sfx(`shot_${w.type}`, w.grade);
}
/** What an Engineer's tool does besides hitting: a spark from there to one more enemy the swing did not reach. */
const SPARK = { r: 3.4, dmg: 0.6 };
function spark(G, hit, mult) {
  const from = hit[0], next = G.level.mons.filter((m) => alive(m) && !m.hidden && !hit.includes(m) && dist(m, from) < SPARK.r && canSee(G, from, m)).sort((a, b) => dist(a, from) - dist(b, from))[0]; burst(G, from.x, from.y, '#a8f4ff', 5, { speed: 3, z: 22, life: 0.25, glow: true });
  if (!next) return; const { min, max } = G.S.weapon; beam(G, from.x, from.y, next.x, next.y, '#a8f4ff', 0.18, { w: 2 }); hurtMonster(G, next, el('volt', ((min + max) / 2) * mult * SPARK.dmg), { src: 'player', proc: true });
}
/** Melee arc. Hits everything in front, not just the one target. */
export function meleeSwing(G, dir, mult = 1, o = {}) {
  const { S, p } = G, w = S.weapon, reach = w.range + 0.35 + (o.reach || 0);
  swing(G, p.x, p.y, dir, reach, o.color || (w.arc ? '#a8f4ff' : '#dfe9ff'));
  sfx(['blade', 'hammer', 'tool'].includes(w.type) ? `swing_${w.type}` : 'swing', w.type === 'fist' ? 0.5 : w.grade);
  let n = 0; const hit = [];
  for (const m of foesIn(G, p.x, p.y, reach)) {
    if (Math.abs(angleDiff(dir, Math.atan2(m.y - p.y, m.x - p.x))) > 1.05 && dist(m, p) > 0.6) continue;
    hurtMonster(G, m, weaponHit(S, mult * (n ? 0.6 : 1)), { src: 'player', weapon: true, knock: { x: Math.cos(dir), y: Math.sin(dir), d: 0.12 }, ...o });
    n++; hit.push(m);
  }
  if (w.arc && n) spark(G, hit, mult);
  hitProps(G, p.x + Math.cos(dir) * reach * 0.7, p.y + Math.sin(dir) * reach * 0.7, 0.7, { hammer: 2.5, fist: 0.5 }[w.type] || 1.2);
  if (n) G.shake = Math.max(G.shake, 1.5);
  return n;
}

/** How far apart the canisters of several drones land, in tiles. Close enough that whatever is in the middle is in all of them. */
const GAS_SPREAD = 0.6;
const spell = (c, base) => sd(base, c.l) * c.S.spellMult;

function summon(G, kind, c, o, max) {
  const at = nearestFree(G.level, c.x, c.y, 0.3) || { x: G.p.x, y: G.p.y };
  const same = G.pets.filter((t) => t.kind === kind && t.life > 0);
  while (same.length >= max) Object.assign(same.shift(), { life: 0, spent: true });
  if (kind !== 'mine') touchDown(G, at, c);
  const life = o.life || 1;
  G.pets.push({ kind, pid: ++G.ids.n, l: c.l, ...at, r: 0.3, face: G.p.face, cd: rng.range(0, 0.4), life, maxLife: life, t: 0, walk: 0, ...o });
  flash(G, at.x, at.y, 1, '#8df0ff', 0.3); ring(G, at.x, at.y, 0.7, '#8df0ff', 0.3); sfx('summon');
}
/** A machine arriving on top of a crowd hurts it and buys you a moment. Unlike a blast it leaves scenery alone, and wakes only what it lands on. */
function touchDown(G, at, c) {
  const hit = foesIn(G, at.x, at.y, LANDING.r).filter((m) => hasLOS(G.level, at.x, at.y, m.x, m.y)); if (!hit.length) return; const dmg = machineSd(LANDING.dmg, c.l) * c.S.minionMult;
  for (const m of hit) { const a = Math.atan2(m.y - at.y, m.x - at.x); hurtMonster(G, m, el('phys', dmg), { src: 'pet', stun: LANDING.stun, knock: { x: Math.cos(a), y: Math.sin(a), d: 0.35 } }); }
  ring(G, at.x, at.y, LANDING.r, '#ffd9a0', 0.35, { thick: true }); smoke(G, at.x, at.y, 3); G.shake = Math.max(G.shake, 3); sfx('slam', 0.6, 1, at);
}
const petLife = (c, base) => machineSd(base, c.l) * c.S.minionLifeMult;

export const EFFECT = {
  attack: (G, c) => (c.S.weapon.ranged ? fireWeapon(G, c.dir) : meleeSwing(G, c.dir)),

  // Marine
  burst(G, c) {
    const k = SKILLS.burst.pct(c.l) / 100;
    for (let i = 0; i < 3; i++) G.after(i * 0.07, () => fireWeapon(G, c.dir + rng.range(-0.05, 0.05), k));
  },
  grenade(G, c) {
    const r = 2 + c.l * 0.04, d = spell(c, 14);
    lob(G, { x: G.p.x, y: G.p.y, x1: c.x, y1: c.y, land: (x, y) => explode(G, x, y, r, { heat: d * 0.6, phys: d * 0.4 }) });
    sfx('throw');
  },
  rail(G, c) {
    const k = SKILLS.rail.pct(c.l) / 100, p = G.p, cos = Math.cos(c.dir), sin = Math.sin(c.dir);
    flash(G, p.x + cos * 0.5, p.y + sin * 0.5, 1.4, '#a8d8ff', 0.15);
    let len = 13;
    for (let d = 0.4; d < 13; d += 0.2) if (!hasLOS(G.level, p.x, p.y, p.x + cos * d, p.y + sin * d)) { len = d; break; }
    beam(G, p.x + cos * 0.5, p.y + sin * 0.5, p.x + cos * len, p.y + sin * len, '#a8d8ff', 0.3, { jag: 0, w: 5 });
    for (const m of [...G.level.mons]) {
      if (!alive(m)) continue;
      const dx = m.x - p.x, dy = m.y - p.y, along = dx * cos + dy * sin;
      if (along > 0 && along < len && Math.abs(-dx * sin + dy * cos) < m.r + 0.35) hurtMonster(G, m, weaponHit(c.S, k * (c.S.weapon.pellets > 1 ? 2.2 : 1)), { src: 'player', weapon: true, stun: 0.25 });
    }
    for (let d = 1; d < len; d += 0.6) hitProps(G, p.x + cos * d, p.y + sin * d, 0.2);
    G.shake = Math.max(G.shake, 5); sfx('rail');
  },
  strike: (G, c) => { if (meleeSwing(G, c.dir, SKILLS.strike.pct(c.l) / 100, { stun: 0.6, color: '#ffd27a', reach: 0.1 })) { sfx('slam', 0.5); G.shake = Math.max(G.shake, 3); } },
  charge(G, c) {
    const p = G.p, d = Math.min(7, Math.max(2, Math.hypot(c.x - p.x, c.y - p.y)));
    p.dash = { vx: Math.cos(c.dir) * 17, vy: Math.sin(c.dir) * 17, t: d / 17, hit: new Set(), k: SKILLS.charge.pct(c.l) / 100 };
    sfx('charge');
  },
  slam(G, c) {
    const r = 2.5 + 0.06 * c.l, p = G.p, k = SKILLS.slam.pct(c.l) / 100;
    ring(G, p.x, p.y, r, '#ffcf8a', 0.4, { thick: true }); burst(G, p.x, p.y, '#8a7a66', 26, { speed: r * 2, up: 110 }); smoke(G, p.x, p.y, 8, '#6b6154'); decal(G, p.x, p.y, '#15110d', r * 0.5);
    for (const m of foesIn(G, p.x, p.y, r)) hurtMonster(G, m, weaponHit(c.S, k), { src: 'player', weapon: true, stun: 1 });
    hitProps(G, p.x, p.y, r, 3); G.shake = 9; G.rumble?.(1, 0.5, 220); sfx('slam');
  },
  stims(G, c) { G.p.life = Math.max(1, G.p.life - c.S.maxLife * 0.06); G.buff('stims', SKILLS.stims.dur(c.l), SKILLS.stims.buff(c.l)); flash(G, G.p.x, G.p.y, 1.2, '#7dff9a'); sfx('stim'); },
  rally(G, c) { G.buff('rally', 20, SKILLS.rally.buff(c.l)); G.wire?.('aid', G.p.x, G.p.y, 8, 'rally', 20, SKILLS.rally.buff(c.l)); ring(G, G.p.x, G.p.y, 4, '#ffb347', 0.5, { thick: true }); for (const m of foesIn(G, G.p.x, G.p.y, 4)) hurtMonster(G, m, { phys: 1 }, { src: 'env', stun: 1 }); G.shake = 5; sfx('shout'); },

  // Psion
  ember(G, c) {
    const d = spell(c, 7.7);
    shoot(G, { ...muzzle(G, G.p, c.dir), dir: c.dir, speed: 12, range: 11, r: 0.22, team: 'p', pierce: pierces(c.S), dmg: () => el('heat', d), look: 'fire', color: '#ff8a3c',
      onHit: (x, y, hit) => { flash(G, x, y, 1.1, '#ff8a3c'); burst(G, x, y, '#ffb060', 8, { glow: true }); for (const m of foesIn(G, x, y, 0.9)) if (m !== hit) hurtMonster(G, m, el('heat', d * 0.4), { src: 'player', proc: true }); hitProps(G, x, y, 0.3, 0); } });
    sfx('fire');
  },
  immolate(G, c) { cloud(G, c.x, c.y, 1.8, spell(c, 6.5), 4, 'heat'); flash(G, c.x, c.y, 2.4, '#ff8a3c'); sfx('fire'); hitProps(G, c.x, c.y, 1.2, 0); },
  flare(G, c) {
    const r = 2.5 + 0.04 * c.l, d = spell(c, 30);
    area(G, { x: c.x, y: c.y, r, t: 0.75, marker: true, color: '#ff8a3c', meteor: true, team: 'p' });
    G.after(0.75, () => { explode(G, c.x, c.y, r, { heat: d }); cloud(G, c.x, c.y, r * 0.6, d * 0.15, 2, 'heat'); G.rumble?.(0.9, 0.5, 250); });
    sfx('charge');
  },
  shard(G, c) {
    const n = 3 + Math.floor(c.l / 6), d = spell(c, 4);
    for (let i = 0; i < n; i++) shoot(G, { ...muzzle(G, G.p, c.dir), dir: c.dir + (i - (n - 1) / 2) * 0.13, speed: 14, range: 9, team: 'p', pierce: pierces(c.S), heft: 0.5, dmg: () => el('cryo', d), slow: 2, look: 'ice', color: '#9be4ff' });
    sfx('ice', 0.5);
  },
  nova: (G, c) => frostNova(G, G.p.x, G.p.y, 3.4, spell(c, 9), 0.9 + 0.06 * c.l),
  barrier(G, c) { G.p.barrier = G.p.barrierMax = SKILLS.barrier.absorb(c.l) * (1 + (c.S.spellMult - 1) * 0.5); G.p.barrierT = 30; ring(G, G.p.x, G.p.y, 1.2, '#c8f2ff', 0.4); sfx('ice'); },
  spark(G, c) {
    const n = 3 + Math.floor(c.l / 3), d = spell(c, 4.2);
    for (let i = 0; i < n; i++) shoot(G, { ...muzzle(G, G.p, c.dir), dir: c.dir + rng.range(-0.35, 0.35), speed: rng.range(6, 8), range: 9, team: 'p', pierce: pierces(c.S), heft: 0.4, dmg: () => el('volt', d), look: 'spark', color: '#c9a2ff', erratic: true });
    sfx('volt', 0.5);
  },
  blink(G, c) {
    const p = G.p, max = 5 + 0.25 * c.l, d = Math.min(max, Math.hypot(c.x - p.x, c.y - p.y));
    let at = null;
    // Lands on the furthest seen floor towards the cursor. Never into rock or an unseen room.
    for (let k = d; k > 0.5 && !at; k -= 0.25) { const x = p.x + Math.cos(c.dir) * k, y = p.y + Math.sin(c.dir) * k; if (isFree(G.level, x, y, 0.32) && G.level.explored[(y | 0) * G.level.w + (x | 0)] && hasLOS(G.level, p.x, p.y, x, y)) at = { x, y }; }
    if (!at) return;
    burst(G, p.x, p.y, '#c9a2ff', 14, { glow: true }); flash(G, p.x, p.y, 1.2, '#c9a2ff');
    Object.assign(p, at); p.intent = null; p.path = null;
    burst(G, p.x, p.y, '#c9a2ff', 14, { glow: true }); flash(G, p.x, p.y, 1.4, '#e0c8ff'); sfx('blink');
  },
  chain(G, c) {
    const near = G.level.mons.filter((m) => alive(m) && !m.hidden && dist(m, { x: c.x, y: c.y }) < 2 && dist(m, G.p) < 10 && canSee(G, G.p, m)).sort((a, b) => dist(a, c) - dist(b, c))[0];
    if (!chainArc(G, G.p.x, G.p.y, 3 + Math.floor(c.l / 2), spell(c, 14), { first: c.target || near })) { beam(G, G.p.x, G.p.y, G.p.x + Math.cos(c.dir) * 4, G.p.y + Math.sin(c.dir) * 4, '#cbb0ff'); sfx('volt'); }
  },

  // Engineer
  drone: (G, c) => summon(G, 'drone', c, { life: petLife(c, 29), fly: true }, crewed(G, droneCount(c.l))),
  walker: (G, c) => summon(G, 'walker', c, { life: petLife(c, 100), r: 0.42, taunt: true }, crewed(G, 1)),
  turret: (G, c) => summon(G, 'turret', c, { life: petLife(c, 30), ttl: 25, fixed: true }, crewed(G, turretCount(c.l))),
  flamer: (G, c) => summon(G, 'flamer', c, { life: petLife(c, 45), ttl: 25, fixed: true }, crewed(G, turretCount(c.l))),
  pylon: (G, c) => summon(G, 'pylon', c, { life: petLife(c, 34), ttl: 25, fixed: true }, crewed(G, turretCount(c.l))),
  mine: (G, c) => summon(G, 'mine', c, { life: 1, ttl: 60, fixed: true, untargetable: true, arm: 0.4, dmg: spell(c, 17) }, 6),
  /** With drones out, each of them drops a canister and you keep your hands free. They share the damage, so more drones cover more ground rather than hit harder. */
  gas(G, c) {
    const crew = G.pets.filter((t) => t.kind === 'drone' && t.life > 0), n = crew.length || 1, d = spell(c, 6) / n, turn = Math.atan2(c.y - G.p.y, c.x - G.p.x), out = n > 1 ? GAS_SPREAD : 0;
    (crew.length ? crew : [G.p]).forEach((from, i) => {
      const a = turn + (i / n) * 6.283, x1 = c.x + Math.cos(a) * out, y1 = c.y + Math.sin(a) * out; if (from !== G.p) { from.face = Math.atan2(y1 - from.y, x1 - from.x); from.shot = 0.12; }
      lob(G, { x: from.x, y: from.y, x1, y1, z: from === G.p ? 16 : 26, color: '#9be564', land: (x, y) => { cloud(G, x, y, 2.2, d, 5, 'toxin'); burst(G, x, y, '#9be564', Math.ceil(12 / n)); if (!i) sfx('gas'); } });
    }); sfx('throw');
  },
  overclock(G, c) { G.buff('overclock', SKILLS.overclock.dur(c.l), SKILLS.overclock.buff(c.l)); for (const t of G.pets) flash(G, t.x, t.y, 1, '#ffb347'); flash(G, G.p.x, G.p.y, 1.2, '#ffb347'); sfx('stim'); },
};

// ---------- machines ----------

const PET = { drone: { range: 7, rate: 1.5, base: 2.8 }, walker: { range: 6.5, rate: 0.55, base: 12 }, turret: { range: 8, rate: 2.7, base: 2.6 }, flamer: { range: 3, rate: 8, base: 7.5 / 8 }, pylon: { range: 4.8, rate: 1, base: 9 } };

/** How the Siege Walker gets about: it follows at your heel and stands still when you do, walks up to what it is shelling, and takes its time to start, stop and turn. from and to: how far off you are when it sets out, and when it is content. reach: the same for a target. grip: how fast it picks up speed. turn: radians a second. */
const GAIT = { from: 2.3, to: 1.5, near: 0.8, reach: [3.7, 3], top: 4.4, grip: 6, turn: 4.5 };
function stroll(G, t, foe, dt) {
  const { p, level: L } = G, far = dist(t, p); t.vx ||= 0; t.vy ||= 0;
  if (far > 13) { Object.assign(t, nearestFree(L, p.x, p.y, 0.42) || {}, { vx: 0, vy: 0, route: null }); flash(G, t.x, t.y, 0.8, '#8df0ff'); }
  const near = foe ? dist(foe, t) : 0, hunt = foe && far < 7 && near > (t.hunt ? GAIT.reach[1] : GAIT.reach[0]); t.hunt = Boolean(hunt); t.go = !hunt && far > (t.go ? GAIT.to : GAIT.from);
  let gx = t.x, gy = t.y, v = 0; const wet = L.traps.find((o) => RUIN[o.kind] && !o.off && !o.hush && Math.hypot(o.x - t.x, o.y - t.y) < o.r + 0.4), other = G.pets.find((q) => q !== t && q.kind === 'walker' && q.life > 0 && dist(q, t) < 1.1);
  if (hunt) { gx = foe.x; gy = foe.y; v = Math.min(3.1, 1 + (near - GAIT.reach[1]) * 2); }
  else if (t.go) { gx = p.x; gy = p.y; v = Math.min(GAIT.top, 1.2 + (far - GAIT.to) * 1.7); }
  else { const q = wet || (far < GAIT.near ? p : other); if (q) { const d = Math.hypot(t.x - q.x, t.y - q.y), a = d > 0.05 ? Math.atan2(t.y - q.y, t.x - q.x) : p.face + 1.6; gx = t.x + Math.cos(a); gy = t.y + Math.sin(a); v = wet ? 2.4 : 1.3; } } // it does not stand about in a hazard, or on your feet
  if (v && !walkLine(L, t.x, t.y, gx, gy, 0.3)) { // something is in the way, so it goes round
    if (!t.route?.length || (t.routeT -= dt) <= 0) { t.route = findPath(L, t.x, t.y, gx, gy, 0.42) || findPath(L, t.x, t.y, gx, gy); t.routeT = 0.6; } while (t.route?.length && Math.hypot(t.route[0].x - t.x, t.route[0].y - t.y) < 0.3) t.route.shift(); if (t.route?.length) { gx = t.route[0].x; gy = t.route[0].y; }
  } else t.route = null;
  const m = Math.hypot(gx - t.x, gy - t.y) || 1, k = Math.min(1, dt * GAIT.grip); t.vx += (((gx - t.x) / m) * v - t.vx) * k; t.vy += (((gy - t.y) / m) * v - t.vy) * k; const s = Math.hypot(t.vx, t.vy), moved = s > 0.04 ? moveBody(L, t, t.vx * dt, t.vy * dt) : 0; t.walk += moved * 3; seep(G, t, moved < 0.4 * dt, dt);
  const want = foe ? Math.atan2(foe.y - t.y, foe.x - t.x) : s > 0.3 ? Math.atan2(t.vy, t.vx) : t.face; t.face += Math.max(-GAIT.turn * dt, Math.min(GAIT.turn * dt, angleDiff(t.face, want)));
  t.stuck = v > 1 && moved < s * dt * 0.2 && far > 2.5 ? (t.stuck || 0) + dt : 0; if (t.stuck > 1.5) { Object.assign(t, nearestFree(L, p.x, p.y, 0.42) || {}, { vx: 0, vy: 0, route: null, stuck: 0 }); flash(G, t.x, t.y, 0.8, '#8df0ff'); }
}
/** ring: how far from you a drone keeps. grip: how hard it is pulled to its place there. top: tiles a second. turn: how quickly it faces something. */
const AIR = { ring: 1.2, grip: 4.2, top: 8, turn: 9 };
/** A drone hangs in its own place in a slow ring around you, like a weight on a soft spring, and goes along with you. So it never stops dead, jumps or snaps round. k: which part of the ring is its own, 0 to 1. */
function hover(G, t, k, foe, dt) {
  const { p, level: L } = G, back = () => Object.assign(t, nearestFree(L, p.x, p.y, 0.3) || {}, { vx: 0, vy: 0, stuck: 0 }); t.vx ||= 0; t.vy ||= 0; if (!(dt > 0)) return;
  if (dist(t, p) > 13) { back(); flash(G, t.x, t.y, 0.8, '#8df0ff'); }
  const mx = (p.x - (t.px ?? p.x)) / dt, my = (p.y - (t.py ?? p.y)) / dt, fast = Math.max(1, Math.hypot(mx, my) / AIR.top), e = Math.min(1, dt * 10); t.px = p.x; t.py = p.y; t.lx = (t.lx || 0) + (mx / fast - (t.lx || 0)) * e; t.ly = (t.ly || 0) + (my / fast - (t.ly || 0)) * e;
  const a = k * Math.PI * 2 + G.time * 0.25, r = AIR.ring + Math.sin(G.time * 0.7 + k * 9) * 0.12, dx = p.x + Math.cos(a) * r - t.x, dy = p.y + Math.sin(a) * r - t.y, g = AIR.grip;
  t.vx += (dx * g * g + (t.lx - t.vx) * 2 * g) * dt; t.vy += (dy * g * g + (t.ly - t.vy) * 2 * g) * dt; const over = Math.max(1, Math.hypot(t.vx, t.vy) / AIR.top); t.vx /= over; t.vy /= over;
  const s = Math.hypot(t.vx, t.vy), x = t.x, y = t.y, moved = moveBody(L, t, t.vx * dt, t.vy * dt); t.walk += moved * 3; if (moved < s * dt * 0.9) { t.vx = (t.x - x) / dt; t.vy = (t.y - y) / dt; }
  const want = foe ? Math.atan2(foe.y - t.y, foe.x - t.x) : s > 0.8 ? Math.atan2(t.vy, t.vx) : t.face; t.face += angleDiff(t.face, want) * Math.min(1, dt * AIR.turn);
  t.stuck = Math.hypot(dx, dy) > 2.5 && moved < s * dt * 0.2 ? (t.stuck || 0) + dt : 0; if (t.stuck > 1.2) back(); // caught behind a corner: it hops to you rather than getting lost
}

export function updatePets(G, dt) {
  const { p, S, level: L } = G, haste = 1 + (S.minionSpeed || 0) / 100, crew = G.pets.filter((t) => t.kind === 'drone' && t.life > 0), first = S.knack?.mark ? p.kn?.mark : null;
  G.pets.forEach((t, i) => {
    G.spot = t;
    t.t += dt; t.cd -= dt * haste; t.flash = Math.max(0, (t.flash || 0) - dt);
    if (t.ttl && t.t > t.ttl) t.life = 0;
    if (t.life <= 0) return; // nothing below may heal a wreck back to life
    if (t.kind === 'mine') {
      if (t.t > t.arm && foesIn(G, t.x, t.y, 0.9).length) { t.life = 0; t.done = true; explode(G, t.x, t.y, 1.8, { phys: t.dmg * 0.7, heat: t.dmg * 0.3 }, { stun: MINE_STUN }); }
      return;
    }
    if (S.minionRegen) t.life = Math.min(t.maxLife, t.life + (t.maxLife * S.minionRegen * dt) / 100);
    const d = PET[t.kind], foe = L.mons.filter((m) => alive(m) && !m.hidden && !calm(m) && dist(m, t) < d.range + 1.5).sort((a, b) => dist(a, t) - dist(b, t) - (a === first ? 99 : 0) + (b === first ? 99 : 0)).find((m) => (t.kind === 'drone' || t.kind === 'turret' ? clearShot : hasLOS)(L, t.x, t.y, m.x, m.y));
    if (t.kind === 'walker') stroll(G, t, foe, dt); else if (foe && t.fixed) t.face = Math.atan2(foe.y - t.y, foe.x - t.x);
    if (!t.fixed && t.kind !== 'walker') hover(G, t, crew.indexOf(t) / Math.max(1, crew.length), foe, dt);
    if (!foe || t.cd > 0) return;
    const dmg = machineSd(d.base, t.l) * S.minionMult, dst = dist(foe, t);
    if (dst > d.range) return;
    t.cd = 1 / d.rate; t.shot = 0.08; G.noise(MACHINE_NOISE[t.kind], t);
    if (t.kind === 'drone' || t.kind === 'turret') { const to = Math.atan2(foe.y - t.y, foe.x - t.x); shoot(G, { x: t.x + Math.cos(to) * 0.3, y: t.y + Math.sin(to) * 0.3, dir: to + rng.range(-0.04, 0.04), speed: 17, range: d.range + 2, team: 'p', src: 'pet', heft: 0.3, dmg: () => el('phys', dmg), color: '#9dffe0', z: t.fly ? 26 : 14 }); sfx('shot_drone'); }
    else if (t.kind === 'walker') { lob(G, { x: t.x, y: t.y, x1: foe.x, y1: foe.y, color: '#d8a24a', z: 26, land: (x, y) => explode(G, x, y, 1.6, { heat: dmg }, { src: 'pet' }) }); sfx('throw'); }
    else if (t.kind === 'flamer') { for (const m of foesIn(G, t.x, t.y, d.range)) if (Math.abs(angleDiff(t.face, Math.atan2(m.y - t.y, m.x - t.x))) < 0.6) hurtMonster(G, m, el('heat', dmg), { src: 'pet', dot: true }); burst(G, t.x + Math.cos(t.face) * 0.3, t.y + Math.sin(t.face) * 0.3, rng.pick(['#ff8a3c', '#ffd060', '#ff5a2c']), 4, { dir: t.face, spread: 0.7, speed: 6.5, life: 0.45, g: 20, up: 14, size: 4.5, glow: true, z: 12 }); if (rng.chance(0.2)) sfx('flame'); }
    else if (t.kind === 'pylon') { const hit = foesIn(G, t.x, t.y, d.range).filter((m) => !calm(m) && hasLOS(L, t.x, t.y, m.x, m.y)).slice(0, 4); for (const m of hit) { beam(G, t.x, t.y, m.x, m.y, '#cbb0ff', 0.2, { z: 40 }); hurtMonster(G, m, el('volt', dmg), { src: 'pet', slow: PYLON_SLOW }); } sfx('volt', 0.4); }
  });
  for (const t of G.pets) if (t.life <= 0 && !t.done) { t.done = true; burst(G, t.x, t.y, '#ffc46b', 12, { glow: true }); smoke(G, t.x, t.y, 3); sfx('petdie'); onWreck(G, t); }
  G.pets = G.pets.filter((t) => t.life > 0);
}
