// Spawning and AI for the swarm, including the bosses.
import { MONSTERS, FAN, PITS, ELITE_MODS, ELITE_FIRST, ELITE_LAST, CROWD, heads, LURE, hunters, HEARTY, WALL, FIT, TOUGHER, suits, scale, small, pace, PACE } from '../data/monsters.js';
import { BOX } from '../data/contracts.js';
import { nth, likeness, bossOf } from '../data/depth.js';
import { wetAt, stroke, setTide } from './water.js';
import { STAND_IN } from '../data/overtime.js';
import { STAR, GREETING, GOLD } from '../data/star.js';
import { flowField, flowDir, hasLOS, walkLine, moveBody, isFree, nearestFree, clearShot } from './path.js';
import { calm, exposure, spots, search } from './senses.js';
import { trapsOnThem, TRAIL } from './traps.js';
import { tickClock, late, working } from './office.js';
import { NOTICE } from '../data/senses.js';
import { hushed } from './arrive.js';
import { NIGHT } from '../data/office.js';
import { staffAI, boardAI, stamp, audited, noted, caught } from './staff.js';
import { skullyAI, lastWords } from './skully.js';
import { SKULLY } from '../data/skully.js';
import { drawn } from './hewer.js';
import { crewAI, contractorAI, shriek, throwStick, letGo } from './crew.js';
import { tickRoof } from './seam.js';
import { climb, scorch, snag, tickFit } from './memos.js';
import { burstPipe, castOf, pep, press, tickKettle } from './kettle.js';
import { handsAI, regulatorAI } from './stokers.js';
import { PRESSURE } from '../data/kettle.js';
import { MEMOS } from '../data/memos.js';
import { shoot, area, hurtTarget, blastPlayers, surge, alive, sparks, vary } from './combat.js';
import { burst, ring, flash, swing, beam, smoke, decal, quake } from './fx.js';
import { sfx } from '../core/audio.js';
import { rng, dist, angleDiff, lerp } from '../core/util.js';

const size = (def, elite) => def.r * (elite === 2 ? 1.15 : 1); // leaders are bigger
export function makeMonster(key, lvl, x, y, { elite = 0, mods = [], name, kin = false, star = null } = {}) {
  const def = MONSTERS[key], k = scale(lvl), m = {
    key, def, lvl, x, y, r: size(def, elite), face: rng.range(0, 6.28), state: 'sleep', t: 0, cd: rng.range(0, 1), stun: 0, slow: 0, frozen: 0, flash: 0, walk: rng.range(0, 6),
    elite, mods, kin, star, hidden: Boolean(def.lurks), name: name || def.name, res: { ...def.res }, speed: def.speed * rng.range(0.92, 1.08), cdK: 1, dmgK: k.dmg, regen: 0, adds: [], loot: 1,
  };
  let life = def.life * k.life * rng.range(0.9, 1.1), xp = def.xp * k.xp;
  if (elite === 1) { life *= 2.2; m.dmgK *= 1.3; xp *= 3; m.speed *= 1.1; }
  if (elite === 2) { life *= 4; m.dmgK *= 1.4; xp *= 6; }
  if (kin) { life *= 1.3; m.dmgK *= 1.1; xp *= 1.5; }
  const heft = Math.min(1, HEARTY / def.life); if (star) { life *= 1 + (STAR.life - 1) * heft; m.dmgK *= STAR.dmg; }
  if (def.chills) m.adds.push('cryo');
  for (const id of mods) {
    const e = ELITE_MODS[id];
    m.speed *= e.speed || 1; m.cdK *= e.cd || 1; m.dmgK *= e.dmg || 1; life *= e.life || 1; m.regen += e.regen || 0; m.loot *= e.loot || 1;
    for (const r in e.res) m.res[r] = Math.max(m.res[r] || 0, Math.min(WALL, (m.res[r] || 0) + e.res[r]));
    if (e.add) m.adds.push(e.add);
  }
  m.heal = (heft / (star ? STAR.life : 1)) * Math.min(1, scale(FIT).life / k.life) / TOUGHER; m.regen *= m.heal; // more life does not mean more healing
  return Object.assign(m, { life, maxLife: life, xp });
}

/** How much room a body needs to stand and walk. The same limit as in moveBody. */
const girth = (m) => Math.min(m.r, 0.42);
/** The hidden room somewhere belongs to, counting the passage behind its wall. The nearest free spot can be on the wrong side of the rock. */
export const walled = (L, x, y) => L.vaults.find((v) => { const a = x | 0, b = y | 0; return (a >= v.x && a < v.x + v.w && b >= v.y && b < v.y + v.h) || (Math.abs(a - v.door.x) + Math.abs(b - v.door.y) === 1 && Math.hypot(a - v.cx, b - v.cy) < Math.hypot(v.door.x - v.cx, v.door.y - v.cy)); });

/** What lives on a floor, and how common each kind is. In Overtime that goes by the floor it is shaped like. */
export const locals = (floor) => { const f = likeness(floor); return Object.entries(MONSTERS).filter(([, d]) => d.w && f >= d.floors[0] && f <= d.floors[1]).map(([key, d]) => ({ key, w: d.w })); };
/** The ones that can lead a pack or stand guard, which takes legs. */
export const movers = (table) => table.filter((t) => MONSTERS[t.key].speed > 0 && !MONSTERS[t.key].solo);
/** Things made for water start in it, if there is any in the room. */
const bedFor = (L, d, o, x, y, r) => { if (!(d.swims?.[0] > 1.3)) return [x, y]; for (let i = 0; i < 12 && !wetAt(L, x, y); i++) { x = r.range(o.x + 1, o.x + o.w - 1); y = r.range(o.y + 1, o.y + o.h - 1); } return [x, y]; };
/** How many affixes a leader has. One more deeper down, and one more with each Threat Level. */
export const marks = (mlvl, floor) => Math.min(4, (mlvl > 20 ? 3 : mlvl > 9 ? 2 : 1) + (floor > 2 ? 1 : 0));
export const leaderName = (r = rng) => r.pick(ELITE_FIRST) + r.pick(ELITE_LAST);
/** Adds a monster at the nearest spot with room for it, but never close to where you come in. */
export function put(L, key, mlvl, x, y, o) {
  const s = nearestFree(L, x, y, girth({ r: size(MONSTERS[key], o?.elite) }), 4); if (!s || Math.hypot(s.x - L.start.x, s.y - L.start.y) <= 7 || walled(L, s.x, s.y) !== walled(L, x, y)) return null;
  const m = makeMonster(key, mlvl, s.x, s.y, o); L.mons.push(m); return m;
}
export function spawnFloor(L, mlvl) {
  const r = rng, floor = L.floor, rooms = L.rooms.filter((o) => o.role !== 'start' && o.role !== 'boss' && o.role !== 'den' && !o.quiet), table = locals(floor);
  const tier = mlvl > 57 ? 4 : mlvl > 20 ? 3 : mlvl > 9 ? 2 : 1, led = [0, 0, 0], queue = snag(L, 'crowd'), more = queue ? MEMOS.crowd.more(queue.rev) : 0; // room for more, now that there are barriers
  const pack = (o, eliteChance, want = 0) => {
    const lead = eliteChance * L.rules.elites, x0 = r.range(o.x + 1, o.x + o.w - 1), y0 = r.range(o.y + 1, o.y + o.h - 1), key = r.weighted(want ? movers(table) : table).key, d = MONSTERS[key], [x, y] = bedFor(L, d, o, x0, y0, r);
    let n = r.int(...d.pack) + (d.pack[1] > 1 ? more : 0), kin = null;
    const roll = want === 2 ? 0 : want === 1 ? lead : r.next(), mods = r.shuffle(Object.keys(ELITE_MODS).filter((k) => suits(k, d))), id = {};
    const around = () => [x + r.range(-1.6, 1.6), y + r.range(-1.6, 1.6)];
    if (d.speed && !d.solo && roll < lead) {
      const m = put(L, key, mlvl, x, y, { elite: 2, mods: mods.slice(0, marks(mlvl, floor)), name: leaderName(r) });
      if (m) { m.pack = id; led[2]++; kin = { kin: true, mods: m.mods.filter((k) => ELITE_MODS[k].share).slice(0, 1) }; }
      n = Math.max(n + 1, d.life > 30 ? 2 : 3);
    } else if (d.speed && !d.solo && roll < lead + eliteChance * 1.4) {
      for (let i = 0; i < 2; i++) { const m = put(L, key, mlvl, ...around(), { elite: 1, mods: mods.slice(0, [0, 1, 2, 2, 3][tier]) }); /* on Midnight even the small ones have three */ if (m) { m.pack = id; led[1]++; } }
      n -= 1;
    }
    for (let i = 0; i < n; i++) { const m = put(L, key, mlvl, ...around(), kin || undefined); if (m) m.pack = id; }
    if (d.brings) for (let i = r.int(d.brings[1], d.brings[2]); i > 0; i--) { const m = put(L, d.brings[0], mlvl, ...around()); if (m) m.pack = id; }
  };
  for (const o of rooms) { const n = Math.max(1, Math.round(((o.w * o.h) / 58 + r.int(0, 1)) * L.rules.packs)); for (let i = 0; i < n; i++) pack(o, 0.1); }
  // Every floor has at least one leader with a pack, and one group of champions
  for (const want of [2, 1]) for (let i = 0; i < 12 && !led[want]; i++) pack(r.pick(rooms), 0.1, want);
  // Whatever was walled in with the treasure has been waiting. It cannot hear the rest of the floor.
  for (const v of L.vaults) { const from = L.mons.length; if (v.lair) { const m = put(L, SKULLY.key, mlvl, v.cx + 0.5, v.cy + 0.5); if (m) m.vault = v; continue; } pack(v, 0.1, r.chance(0.6) ? 2 : 1); pack(v, 0); for (const m of L.mons.slice(from)) m.vault = v; }
  // The Training Wing: whatever it was that got you, one exhibit at a time
  L.shows.forEach((q, i) => {
    const id = {}, from = L.mons.length, bed = L.rooms.find((o) => o.x === q.x && o.y === q.y), spare = r.shuffle(['swift', 'brutal', 'vampiric', 'rallying', 'warding']);
    for (const [key, n, o] of castOf(q.id, spare.slice(0, Math.max(1, marks(mlvl, floor) - 1)))) for (let k = 0; k < n; k++) { const m = put(L, key, mlvl, r.range(bed.x + 1.5, bed.x + bed.w - 1.5), r.range(bed.y + 1.5, bed.y + bed.h - 1.5), o && !k ? { ...o, name: leaderName(r) } : undefined); if (m) Object.assign(m, { pack: id, show: i }); }
    if (L.mons.length === from) L.mons.push(Object.assign(makeMonster('boilerhand', mlvl, bed.cx + 0.5, bed.cy + 0.5), { pack: id, show: i }));
  });
  // Whoever got to the sandbags first
  if (L.nests?.length) { const shy = table.filter((t) => MONSTERS[t.key].ranged), from = shy.length ? shy : movers(table); for (const q of L.nests) put(L, r.weighted(from).key, mlvl, q.x, q.y); }
  // A contract's guards: a leader and its pack, asleep to one side of what they guard and never right beside it
  if (L.post) {
    const from = L.mons.length, { x, y, box } = L.post, bed = { x: x - 1.2, y: y - 1.2, w: 2.4, h: 2.4 };
    for (let i = 0; i < 8 && L.mons.length === from; i++) { pack(bed, 0.1, 2); const all = L.mons.splice(from).filter((m) => Math.hypot(m.x - box.x, m.y - box.y) >= BOX.gap); if (all.some((m) => m.elite === 2)) L.mons.push(...all.map((m) => Object.assign(m, { post: true }))); }
  }
  if (L.den) { const { key } = L.den, s = nearestFree(L, L.den.x, L.den.y, girth(MONSTERS[key])) || L.den; L.mons.push(makeMonster(key, mlvl + 1, s.x, s.y)); } // a crate may stand on its spot
  if (L.bossAt) PITS[bossOf(floor)].forEach((key, i, all) => { const m = makeMonster(key, mlvl + 1, L.bossAt.x + [0, -3, 3][i], L.bossAt.y, nth(floor) ? { name: all.length > 1 ? MONSTERS[key].name.replace('The', 'The Acting') : STAND_IN[bossOf(floor)] } : {}); if (all.length > 1) { m.pack = all; m.face = Math.PI / 2; } L.mons.push(m); });
  for (const m of L.mons) if (m.def.round && !m.vault && !m.post) m.state = 'search'; // on their rounds already
}

/** With more players about, a waking monster may dig up another. Those are worth less, so a group does not level faster. */
function digUp(G, m) {
  if (!(m.crowd > 1) || m.noLoot || !m.def.speed || m.def.solo || m.elite || m.def.unique || m.def.boss || !rng.chance(CROWD.extra * (m.crowd - 1))) return;
  const L = G.level, s = nearestFree(L, m.x + rng.range(-1.6, 1.6), m.y + rng.range(-1.6, 1.6), m.r); if (!s) return;
  const o = makeMonster(m.key, m.lvl, s.x, s.y); o.state = 'chase'; o.cd = rng.range(0.4, 1); o.xp *= 0.3; o.loot *= 0.3; L.born.push(o); burst(G, s.x, s.y, wetAt(L, s.x, s.y) ? '#a8f0ea' : '#6b5a48', 10, { up: 70 });
}
function wake(G, m) {
  digUp(G, m); m.state = 'chase'; if (m.hidden) { m.hidden = false; burst(G, m.x, m.y, '#a8f0ea', 26, { up: 130, speed: 3 }); ring(G, m.x, m.y, 2.2, '#ffb45a', 0.4, { thick: true }); } m.cd = Math.max(m.cd, 0.25); m.alertT = G.time; G.wire?.('alert', m.id);
  if (m.def.round) caught(G); if (m.def.shrieks) shriek(G, m);
  if (m.def.shout) { G.shout(m.name, `“${m.def.shout}”`, '#ff6a4a'); sfx('boss'); if (m.def.boss) quake(G, 8); } else if (m.star) { G.shout(m.name, `“${rng.pick(GREETING)}”`, GOLD); sfx('boss'); } else if (m.elite === 2) G.shout(m.name, m.mods.map((k) => ELITE_MODS[k].name).join(' · '), '#ffb347');
  for (const o of G.level.mons) if (o !== m && calm(o) && !o.hidden && o.vault === m.vault && ((m.pack && o.pack === m.pack) || m.vault || dist(o, m) < 3.2 || (!working(G.level) && dist(o, m) < NOTICE.friends && hasLOS(G.level, m.x, m.y, o.x, o.y)))) { digUp(G, o); o.state = 'chase'; o.cd = rng.range(0.1, 0.6); }
}

/** What the shift's special rules do to a monster. Once each, when it first appears. */
export function bend(m, { speed, life, dmg, xp }) { m.speed *= speed; m.life *= life; m.maxLife *= life; m.dmgK *= dmg; m.xp *= xp; }

const EVEN = { life: 1, dmg: 1 };
/** Matches a monster to the number of players on its floor, and to how strong they are. Its share of life left stays the same, and it heals no faster than before. @param by from pace() */
export function toughen(m, n, by = EVEN) {
  const was = m.crowd || 1, had = m.pace || EVEN; if (was === n && had.life === by.life && had.dmg === by.dmg) return;
  { const k = by.life / had.life, hit = (q) => (m.def.boss ? 1 + (q.dmg - 1) * PACE.boss : q.dmg); m.life *= k; m.maxLife *= k; m.dmgK *= hit(by) / hit(had); m.regen /= k; m.heal /= k; m.pace = by; }
  const big = m.def.boss || m.def.unique || m.elite === 2, { fewer } = CROWD, step = (per, less) => (1 + per * heads(n, less)) / (1 + per * heads(was, less)), k = step(big ? CROWD.leader : CROWD.life, fewer.life);
  m.life *= k; m.maxLife *= k; m.dmgK *= step(big ? CROWD.leaderDmg : CROWD.dmg, fewer.dmg); m.crowd = n;
}

/** Every player standing on this floor. Alone, that is just you. */
const players = (G) => { const l = G.allies.filter((a) => !a.p.dead).map((a) => a.p); if (!G.p.dead) l.unshift(G.p); return l; };

/** One step for everything hostile on a floor. Runs in the host's browser for every floor with someone on it. */
export function swarm(G, dt) {
  const L = G.level, crew = G.crew = players(G), n = (G.here ? 1 : 0) + G.allies.length; tickClock(G, dt); tickFit(G, dt); tickKettle(G, dt); for (const p of crew) { if (p !== G.p && p.stamped > 0) p.stamped -= dt; p.shown = hushed(L, p, G.time) ? 0 : exposure(L, p); }
  const at = crew.map((p) => (p.y | 0) * L.w + (p.x | 0)).join();
  if (!L.town && crew.length && at !== G.flowAt) { G.flowAt = at; G.flow = flowField(L, crew[0].x, crew[0].y, G.flow, 46, crew.slice(1)); }
  const least = Math.min(...(G.here ? [G.hero.level] : []), ...G.allies.map((a) => a.hero.level)), by = L.town || !n ? EVEN : pace(least, L.mlvl, G.run.tier, nth(L.floor) > 0); // in a group, the one with the lowest level sets the pace
  for (const m of L.mons) toughen(m, n, by);
  trapsOnThem(G, dt); updateMonsters(G, dt); tickRoof(G, dt);
  if (L.born.length) { for (const m of L.born) { m.id = ++G.ids.n; bend(m, L.rules); toughen(m, n, by); } G.party?.born(L, L.born); L.mons.push(...L.born); L.born = []; }
  applyPush(L);
}

/** Nearest thing worth biting. Hunters ignore machines, apart from the Siege Walker. LURE says how much closer or further machines look, and a monster is slow to change its mind between players. */
export function pickTarget(G, m) {
  let best = null, bd = Infinity;
  for (const p of G.crew) { const d = dist(m, p) * (p === m.prey && G.crew.length > 1 ? 0.75 : 1); if (d < bd) { bd = d; best = p; } }
  m.prey = best; m.hunt ??= m.elite === 2 || Boolean(m.def.unique || m.def.boss) || rng.chance(hunters(m.lvl));
  for (const t of G.allies.length ? [...G.pets, ...G.allies.flatMap((a) => a.pets)] : G.pets) {
    if (t.life <= 0 || t.untargetable || (m.hunt && !t.taunt)) continue;
    const d = dist(m, t) * (t.taunt ? LURE.walker : LURE.machine);
    if (d < bd && hasLOS(G.level, m.x, m.y, t.x, t.y)) { bd = d; best = t; }
  }
  return best;
}

export const hitDmg = (m) => { const d = { [m.def.el || 'phys']: rng.range(...m.def.dmg) * m.dmgK }; for (const a of m.adds) d[a] = (d[a] || 0) + vary(2.2 * m.dmgK); return d; };

function updateMonsters(G, dt) {
  const L = G.level;
  for (const m of L.mons) {
    if (!alive(m)) continue;
    m.flash = Math.max(0, m.flash - dt);
    G.spot = m;
    if (calm(m)) {
      if (m.wake || spots(G, m)) { wake(G, m); continue; }
      if (m.state === 'sleep') { m.rest = Math.max(0, (m.rest || 0) - dt); continue; }
    }
    if (m.regen) m.life = Math.min(m.maxLife, m.life + m.maxLife * m.regen * dt);
    m.cd -= dt; m.slow = Math.max(0, m.slow - dt); m.haste = Math.max(0, (m.haste || 0) - dt);
    if (m.reel && drawn(G, m, dt)) continue; // on the end of a Hewer's chain
    if (m.frozen > 0) { m.frozen -= dt; continue; }
    if (m.stun > 0) { m.stun -= dt; continue; }
    const k = (m.slow > 0 ? 0.6 : 1) * stroke(L, m) * (m.haste > 0 ? ELITE_MODS.rallying.haste : 1) * (m.def.staff && late(L) ? NIGHT.haste : 1) * pep(L, m);
    if (m.mods.length) affixes(G, m, dt);
    if (m.state === 'search') { search(G, m, dt * k, walkTo); continue; }
    if (m.state === 'rise') { if ((m.t += dt) > RISE) { m.state = 'chase'; m.cd = 0.5; } continue; }
    if (m.hidden && !under(m)) m.hidden = false; // up and about, so no more pretending
    if (m.def.boss) { BOSS[m.key](G, m, dt * k, dt); continue; }
    if (skullyAI(G, m, dt * k) || staffAI(G, m, dt * k) || crewAI(G, m, dt * k) || handsAI(G, m, dt * k)) continue;
    if (m.def.spawns) { sacAI(G, m, Math.min(...G.crew.map((p) => dist(m, p)))); continue; }
    normalAI(G, m, dt * k);
  }
  separate(L.mons);
  G.party?.sweep?.(L); L.mons = L.mons.filter(alive);
}

/** What affixes do while their owner is up and about. */
function affixes(G, m, dt) {
  const L = G.level, has = (k) => m.mods.includes(k), every = (k, t) => { if ((m[k] = (m[k] ?? t * rng.next()) - dt) > 0) return false; m[k] = t; return true; };
  if (has('phasing') && every('phaseT', 0.4) && m.prey && m.state === 'chase') {
    const t = m.prey, d = dist(m, t), a = rng.range(0, 6.28), k = m.def.ranged ? 4 : 1.6 + m.r, x = t.x + Math.cos(a) * k, y = t.y + Math.sin(a) * k;
    if (d > k + 1 && d < 9 && isFree(L, x, y, Math.min(m.r, 0.42)) && hasLOS(L, x, y, t.x, t.y)) {
      burst(G, m.x, m.y, '#e07aff', 12, { glow: true }); flash(G, m.x, m.y, 1.1, '#e07aff'); sfx('blink');
      m.x = x; m.y = y; m.face = Math.atan2(t.y - y, t.x - x); burst(G, x, y, '#e07aff', 12, { glow: true }); flash(G, x, y, 1.3, '#f0b8ff');
      m.cd = Math.max(m.cd, 0.55); m.phaseT = rng.range(3.5, 5.5); // long enough to see it land before it bites
    }
  }
  if (has('rallying') && every('cheerT', 0.4)) for (const o of L.mons) if (o !== m && o.state !== 'sleep' && dist(o, m) < ELITE_MODS.rallying.aura) o.haste = 0.6;
  if (has('chilling') && every('coldT', 0.5)) for (const p of G.crew) if (dist(p, m) < ELITE_MODS.chilling.aura + p.r && hasLOS(L, m.x, m.y, p.x, p.y)) hurtTarget(G, p, { cryo: 0.6 * m.dmgK }, m, { dot: true });
  if (has('scorching') && m.def.speed && Math.hypot(m.x - (m.sx ?? -9), m.y - (m.sy ?? -9)) > 0.85) { m.sx = m.x; m.sy = m.y; area(G, { x: m.x, y: m.y, r: 0.62, t: 3.2, el: 'heat', team: 'm', harm: 3.4 * m.dmgK, foe: TRAIL * scale(m.lvl).life, src: m }); }
}
/** A bite that lands. A Vampiric monster gets some life back from it. */
function bite(G, m, target) {
  hurtTarget(G, target, hitDmg(m), m);
  if (m.mods.includes('vampiric') && m.life < m.maxLife) { m.life = Math.min(m.maxLife, m.life + m.maxLife * ELITE_MODS.vampiric.leech * m.heal); beam(G, target.x, target.y, m.x, m.y, '#ff2f5a', 0.22, { w: 1.5 }); }
}

export function walkTo(G, m, x, y, dt, speed = m.speed) {
  // Anything that ends up half inside a wall or a crate steps out first. Otherwise every step it tries is refused, and it stands there for ever.
  // It picks one way out and keeps to it, or in a tight corner it would dither between two.
  if (isFree(G.level, m.x, m.y, girth(m))) m.exit = null; else { const s = m.exit ||= nearestFree(G.level, m.x, m.y, girth(m), 1.5); if (s) { const n = Math.hypot(s.x - m.x, s.y - m.y), k = Math.min(1, (speed * dt) / n); m.x += (s.x - m.x) * k; m.y += (s.y - m.y) * k; return speed * dt; } }
  speed *= climb(G.level, m); let dx = x - m.x, dy = y - m.y;
  const n = Math.hypot(dx, dy) || 1; dx /= n; dy /= n;
  const want = Math.atan2(dy, dx);
  m.face += angleDiff(m.face, want) * Math.min(1, dt * 9 * (m.def.turn || 1));
  const moved = moveBody(G.level, m, dx * speed * dt, dy * speed * dt);
  m.walk += moved * 4 / m.def.size;
  return moved;
}

export function chase(G, m, target, dt) {
  const L = G.level;
  // Seeing the target is not enough: a wide body can snag on a corner that a glance passes. Only the walk up to the target counts.
  const d = dist(m, target), k = Math.max(0, d - 0.8) / (d || 1), x = m.x + (target.x - m.x) * k, y = m.y + (target.y - m.y) * k;
  const f = walkLine(L, m.x, m.y, x, y, Math.min(m.r, 0.42)) ? null : flowDir(L, G.flow, m.x, m.y);
  if (f) walkTo(G, m, m.x + f.x, m.y + f.y, dt);
  else if (hasLOS(L, m.x, m.y, target.x, target.y)) walkTo(G, m, target.x, target.y, dt);
}

function normalAI(G, m, dt) {
  const L = G.level, def = m.def, target = pickTarget(G, m), turn = def.turn || 1;
  if (!target) return;
  const d = dist(m, target) - target.r - m.r * 0.5;
  if (m.state === 'wind') {
    m.t += dt;
    m.face += angleDiff(m.face, Math.atan2(target.y - m.y, target.x - m.x)) * Math.min(1, dt * 5 * turn);
    if (m.t >= def.wind) strike(G, m, target, d);
    return;
  }
  if (m.state === 'leap') {
    m.t += dt / 0.4;
    const x = lerp(m.lx0, m.lx1, Math.min(1, m.t)), y = lerp(m.ly0, m.ly1, Math.min(1, m.t));
    if (isFree(L, x, y, 0.25)) { m.x = x; m.y = y; }
    m.hop = Math.sin(Math.min(1, m.t) * Math.PI) * 34;
    if (m.t >= 1) { m.state = 'chase'; m.hop = 0; m.cd = def.cd * m.cdK; if (dist(m, target) < 1.1) bite(G, m, target); }
    return;
  }
  const see = hasLOS(L, m.x, m.y, target.x, target.y);
  if (def.ranged && see && clearShot(L, m.x, m.y, target.x, target.y)) { // behind cover you are safe from it, until it finds a better spot
    if (d < 3 && m.cd > 0) { walkTo(G, m, m.x * 2 - target.x, m.y * 2 - target.y, dt); return; }
    if (d < def.range) { if (m.cd <= 0) { m.state = 'wind'; m.t = 0; } else m.face += angleDiff(m.face, Math.atan2(target.y - m.y, target.x - m.x)) * dt * 5 * turn; return; }
  }
  if (!def.ranged && d < def.range) { const off = angleDiff(m.face, Math.atan2(target.y - m.y, target.x - m.x)); if (m.cd <= 0 && (turn === 1 || Math.abs(off) < 0.9)) { m.state = 'wind'; m.t = 0; } else m.face += off * Math.min(1, dt * 6 * turn); return; }
  if (def.leap && see && m.cd <= 0 && d > 2 && d < 5.5 && rng.chance(dt * 1.6)) {
    const a = Math.atan2(target.y - m.y, target.x - m.x), k = Math.max(0, d - 0.1);
    Object.assign(m, { state: 'leap', t: 0, lx0: m.x, ly0: m.y, lx1: m.x + Math.cos(a) * k, ly1: m.y + Math.sin(a) * k, face: a }); sfx('screech');
    return;
  }
  chase(G, m, target, dt);
}

function strike(G, m, target, d) {
  const def = m.def, a = Math.atan2(target.y - m.y, target.x - m.x);
  m.state = 'chase'; m.t = 0; m.cd = def.cd * m.cdK * rng.range(0.85, 1.15);
  if (def.bursts) { m.life = 0; G.killMonster(m, { self: true }); return; } if (def.throws) { for (let i = m.elite === 2 ? 3 : 1; i > 0; i--) throwStick(G, m, target, i > 1 ? 2.2 : 0.7); return; }
  if (def.ranged) {
    const n = m.elite === 2 ? FAN.n : 1;
    const volt = def.el === 'volt';
    for (let i = 0; i < n; i++) shoot(G, { x: m.x + Math.cos(a) * 0.4, y: m.y + Math.sin(a) * 0.4, dir: a + (i - (n - 1) / 2) * 0.22, speed: 7, range: def.range + 2, team: 'm', dmg: hitDmg(m), look: volt ? 'spark' : def.fines ? 'memo' : def.whistles ? 'steam' : 'acid', color: def.glow, r: 0.2, src: m, fan: n > 1 });
    sfx(volt ? 'zap' : def.fines ? 'paper' : def.whistles ? 'toot' : 'spit'); if (def.fines) audited(G, m); if (def.whistles) press(G, PRESSURE.shot); return;
  }
  const big = def.unique || def.life > 45;
  if (big) { swing(G, m.x, m.y, m.face, def.range + 0.6, def.glow, 0.2); sfx('swing', 0.8); }
  if (d < def.range + 0.35) { bite(G, m, target); if (def.stamps) stamp(G, target); }
}

function sacAI(G, m, d) {
  if (m.noLoot) return; // the boss is dead, and this is about to be
  if (d < 11 && m.cd <= 0) {
    m.cd = m.def.cd;
    if (G.level.mons.filter((o) => o.from === m && alive(o)).length >= 5) return;
    for (let i = 0; i < 2; i++) { const s = nearestFree(G.level, m.x + rng.range(-1, 1), m.y + rng.range(-1, 1), 0.3); if (s) { const o = makeMonster(m.def.spawns, m.lvl, s.x, s.y); o.state = 'chase'; o.from = m; o.xp *= 0.3; o.noLoot = true; G.level.born.push(o); } }
    burst(G, m.x, m.y, m.def.blood, 12); sfx('spit');
  }
}

// ---------- The Foreman ----------

function bossAI(G, m, dt) {
  const target = pickTarget(G, m);
  if (!target) return;
  const L = G.level, a = Math.atan2(target.y - m.y, target.x - m.x), d = dist(m, target) - target.r, hp = m.life / m.maxLife, fury = hp < 0.35 ? 1.35 : 1;
  m.phase ||= 0; m.special = (m.special ?? 3) - dt * fury;
  if ((m.phase === 0 && hp < 0.68) || (m.phase === 1 && hp < 0.36)) {
    m.phase++; m.state = 'call'; m.t = 0; G.shout(null, m.phase === 1 ? '“Overtime starts NOW.”' : '“NOBODY. LEAVES. THE SHIFT.”', '#ff6a4a'); sfx('boss'); quake(G, 8);
  }
  m.t += dt * fury;
  if (m.state === 'call') {
    if (m.t > 0.9) {
      for (let i = 0; i < help(m, 5); i++) { const s = nearestFree(L, m.x + rng.range(-4, 4), m.y + rng.range(-4, 4), 0.3); if (s) { const o = makeMonster(i % 4 === 3 ? 'miner' : 'skitter', m.lvl - 1, s.x, s.y); o.state = 'chase'; o.noLoot = true; o.xp *= 0.4; L.born.push(o); smoke(G, s.x, s.y, 3); } }
      m.state = 'chase'; m.cd = 0.6;
    }
    return;
  }
  if (m.state === 'aim') { // charge warning
    if (m.t < 0.55) { m.dir = a; m.face = a; }
    if (m.t > 0.85) { m.state = 'rush'; m.t = 0; m.hitRush = false; sfx('charge'); }
    return;
  }
  if (m.state === 'rush') {
    m.face = m.dir;
    const v = 12.5 * dt, moved = moveBody(L, m, Math.cos(m.dir) * v, Math.sin(m.dir) * v);
    m.walk += moved * 2; smoke(G, m.x, m.y, 1, '#5b5248');
    if (!m.hitRush && dist(m, target) < m.r + target.r + 0.35) { m.hitRush = true; hurtTarget(G, target, { phys: rng.range(...m.def.dmg) * m.dmgK * 1.5 }, m, { rush: true }); quake(G, 8); }
    if (moved < v * 0.3 || m.t > 0.75) { m.state = 'chase'; m.cd = 0.7; m.special = 3.4; if (moved < v * 0.3) { quake(G, 9); sfx('slam'); burst(G, m.x, m.y, '#8a7a66', 18, { up: 120 }); m.stun = 0.9; } }
    return;
  }
  if (m.state === 'slam') {
    if (m.t > 0.95) {
      const r = 3.3; ring(G, m.x, m.y, r, '#ffb27a', 0.4, { thick: true }); burst(G, m.x, m.y, '#8a7a66', 34, { speed: 8, up: 130 }); smoke(G, m.x, m.y, 10, '#6b6154'); decal(G, m.x, m.y, '#15110d', 2);
      blastPlayers(G, m.x, m.y, r, { phys: rng.range(...m.def.dmg) * m.dmgK * 1.35 }, m); quake(G, 12); G.rumble?.(1, 1, 300); sfx('slam');
      if (m.phase === 2) for (let i = 0; i < 10; i++) shoot(G, { x: m.x, y: m.y, dir: (i / 10) * 6.283, speed: 5.5, range: 9, team: 'm', dmg: { heat: 5 * m.dmgK }, look: 'fire', color: '#ff8a3c', r: 0.25, src: m });
      m.state = 'chase'; m.cd = 0.8; m.special = 3.2;
    }
    return;
  }
  if (m.state === 'wind') {
    if (m.t >= m.def.wind) {
      swing(G, m.x, m.y, m.face, m.def.range + 0.9, '#ffcf8a', 0.22, 2.4); sfx('swing', 1);
      if (d < m.def.range + 0.5 && Math.abs(angleDiff(m.face, a)) < 1.2) hurtTarget(G, target, hitDmg(m), m);
      m.state = 'chase'; m.cd = m.def.cd / fury;
    } else m.face += angleDiff(m.face, a) * dt * 3;
    return;
  }
  m.face += angleDiff(m.face, a) * Math.min(1, dt * 6);
  if (m.special <= 0 && hasLOS(L, m.x, m.y, target.x, target.y)) {
    if (d < 3.2) { m.state = 'slam'; m.t = 0; area(G, { x: m.x, y: m.y, r: 3.3, t: 0.95 / fury, marker: true, color: '#ff4a2a', team: 'm' }); return; }
    if (d < 11) { m.state = 'aim'; m.t = 0; m.dir = a; sfx('screech'); return; }
  }
  if (d < m.def.range) { if (m.cd <= 0) { m.state = 'wind'; m.t = 0; } return; }
  chase(G, m, target, dt * fury);
}

// ---------- The Safety Officer ----------

/** Warning before the water goes live. Everyone needs time to wade to dry ground. */
const LIVE = 1.9;
/** It works with the water: a hook on a chain that drags you in, a charge through everything wet, and at two points in the fight it opens the sluices. */
/** How many come when a boss calls: more in each phase, and more for each extra player. crowd is not set for one alone. */
export const help = (m, n) => n + m.phase * 2 + CROWD.adds * ((m.crowd || 1) - 1);
function officerAI(G, m, dt) {
  const target = pickTarget(G, m);
  if (!target) return;
  const L = G.level, a = Math.atan2(target.y - m.y, target.x - m.x), d = dist(m, target) - target.r, hp = m.life / m.maxLife, fury = hp < 0.35 ? 1.3 : 1;
  m.phase ||= 0; m.special = (m.special ?? 2.4) - dt * fury;
  if ((m.phase === 0 && hp < 0.68) || (m.phase === 1 && hp < 0.36)) {
    m.phase++; m.state = 'call'; m.t = 0; G.shout(null, m.phase === 1 ? '“This area is now a SPLASH ZONE.”' : '“EVACUATE. CALMLY. DOWNWARDS.”', '#7dfff0'); sfx('boss'); setTide(G, m.phase); quake(G, 8);
  }
  m.t += m.state === 'surge' ? dt : dt * fury;
  if (m.state === 'call') {
    if (m.t > 1.1) {
      for (let i = 0; i < help(m, 4); i++) { const s = nearestFree(L, m.x + rng.range(-6, 6), m.y + rng.range(-6, 6), 0.3); if (s) { const o = makeMonster(i % 5 === 4 ? 'drowned' : 'nipper', m.lvl - 1, s.x, s.y); o.state = 'chase'; o.noLoot = o.risen = true; o.xp *= 0.4; L.born.push(o); burst(G, s.x, s.y, '#a8f0ea', 8, { up: 90 }); } }
      m.state = 'chase'; m.cd = 0.6; m.special = 2; m.last = 'call';
    }
    return;
  }
  if (m.state === 'surge') { // everything wet is about to go live
    m.face += angleDiff(m.face, a) * Math.min(1, dt * 3);
    if (m.t > LIVE) { surge(G, { volt: rng.range(...m.def.dmg) * m.dmgK * 1.5 }, m); quake(G, 9); m.state = 'chase'; m.cd = 0.8; m.special = 3; }
    return;
  }
  if (m.state === 'aim') { // the hook
    if (m.t < 0.5) { m.dir = a; m.face = a; }
    if (m.t > 0.8) { shoot(G, { x: m.x + Math.cos(m.dir) * 0.7, y: m.y + Math.sin(m.dir) * 0.7, dir: m.dir, speed: 12.5, range: 9.5, team: 'm', dmg: { phys: rng.range(...m.def.dmg) * m.dmgK * 0.8 }, look: 'anchor', color: '#d8c08a', r: 0.32, src: m }); sfx('chain'); m.state = 'chase'; m.cd = 0.5; m.special = 2.4; }
    return;
  }
  if (m.state === 'slam') {
    if (m.t > 0.95) {
      const r = 3.2, wet = wetAt(L, m.x, m.y); ring(G, m.x, m.y, r, wet ? '#a8f0ea' : '#ffb27a', 0.4, { thick: true }); burst(G, m.x, m.y, wet ? '#a8f0ea' : '#8a7a66', 34, { speed: 8, up: 150 }); if (!wet) smoke(G, m.x, m.y, 10, '#6b6154');
      blastPlayers(G, m.x, m.y, r, { phys: rng.range(...m.def.dmg) * m.dmgK * 1.3 }, m); quake(G, 12); G.rumble?.(1, 1, 300); sfx('slam'); m.state = 'chase'; m.cd = 0.8; m.special = 2.8;
    }
    return;
  }
  if (m.state === 'wind') {
    if (m.t >= m.def.wind) {
      swing(G, m.x, m.y, m.face, m.def.range + 0.9, '#d8e8c8', 0.22, 2.4); sfx('swing', 1);
      if (d < m.def.range + 0.5 && Math.abs(angleDiff(m.face, a)) < 1.2) hurtTarget(G, target, hitDmg(m), m);
      m.state = 'chase'; m.cd = m.def.cd / fury;
    } else m.face += angleDiff(m.face, a) * dt * 3;
    return;
  }
  m.face += angleDiff(m.face, a) * Math.min(1, dt * 6);
  if (m.special <= 0 && hasLOS(L, m.x, m.y, target.x, target.y)) { // never the same thing twice running
    // The charge comes round every third time, or whenever you keep your distance
    m.turn = (m.turn || 0) + 1; const next = m.turn % 3 === 0 || d >= 9 ? 'surge' : d < 3 && m.last !== 'slam' ? 'slam' : m.last !== 'aim' ? 'aim' : d < 3 ? 'slam' : 'surge'; m.state = m.last = next; m.t = 0;
    if (next === 'slam') area(G, { x: m.x, y: m.y, r: 3.2, t: 0.95 / fury, marker: true, color: '#ff4a2a', team: 'm' }); else if (next === 'aim') { m.dir = a; sfx('chain', 0.5); } else sfx('charge_up');
    return;
  }
  if (d < m.def.range) { if (m.cd <= 0) { m.state = 'wind'; m.t = 0; } return; }
  chase(G, m, target, dt * fury);
}
const BOSS = { foreman: bossAI, officer: officerAI, chair: boardAI, treasurer: boardAI, secretary: boardAI, contractor: contractorAI, regulator: regulatorAI };

/** Something killed in water that will not stay down. True if it is only having a rest. Kill it on dry ground, or hit it again while it lies there. */
export const RISE = 1.7;
export function risesAgain(G, m) {
  if (!m.def.rises || m.risen || m.noLoot || !wetAt(G.level, m.x, m.y)) return false;
  Object.assign(m, { risen: true, life: m.maxLife * 0.4, state: 'rise', t: 0, frozen: 0, stun: 0, slow: 0 }); burst(G, m.x, m.y, '#a8f0ea', 14, { up: 80 }); ring(G, m.x, m.y, 1.1, '#8fe6e0', 0.5); sfx('slosh', undefined, 1, m); return true;
}

function separate(mons) {
  const awake = mons.filter((m) => m.state !== 'sleep' && m.def.speed && alive(m) && !m.hidden);
  for (let i = 0; i < awake.length; i++) for (let j = i + 1; j < awake.length; j++) {
    const a = awake[i], b = awake[j], dx = b.x - a.x, dy = b.y - a.y, min = (a.r + b.r) * 0.95, q = dx * dx + dy * dy;
    if (q >= min * min || q === 0) continue;
    const d = Math.sqrt(q), push = (min - d) * 0.25, wa = a.def.boss ? 0 : 1, wb = b.def.boss ? 0 : 1;
    a.px = (a.px || 0) - (dx / d) * push * wa; a.py = (a.py || 0) - (dy / d) * push * wa;
    b.px = (b.px || 0) + (dx / d) * push * wb; b.py = (b.py || 0) + (dy / d) * push * wb;
  }
}
function applyPush(L) {
  for (const m of L.mons) if (m.px || m.py) { moveBody(L, m, m.px, m.py); m.px = m.py = 0; }
}

const STATES = ['sleep', 'chase', 'wind', 'leap', 'call', 'aim', 'rush', 'slam', 'search', 'surge', 'rise', 'flee', 'print', 'dig', 'burrow', 'heave', 'stuck', 'stoke', 'heap', 'sulk'];
/** Down under the floor, where nothing but the roof can touch it. */
export const under = (m) => m.state === 'burrow' || m.state === 'heave';
/** What teammates need to see of each monster that is up, many times a second. */
export const showMonsters = (L) => L.mons.filter((m) => m.state !== 'sleep' || m.rest > 0 || m.life < m.maxLife).map((m) => [m.id, m.x, m.y, m.face, STATES.indexOf(m.state), m.t, Math.max(0.001, m.life / m.maxLife), (m.frozen > 0 ? 1 : 0) + (m.stun > 0 ? 2 : 0) + (m.slow > 0 ? 4 : 0) + (m.ward > 0 ? 8 : 0) + (m.bare ? 16 : 0)]);
/** The other end of it. The monster then walks to where the host says it is. */
export function heedMonster(m, [, x, y, face, st, t, life, bits], due) {
  const state = STATES[st] || 'chase';
  if (m.state === 'sleep' || Math.hypot(x - m.x, y - m.y) > 3) { m.x = x; m.y = y; m.face = face; }
  Object.assign(m, { tx: x, ty: y, tface: face, due });
  if (state !== m.state || Math.abs(t - m.t) > 0.15) m.t = t;
  m.state = state; m.hidden = (Boolean(m.def.lurks) && state === 'sleep') || under(m); if (life * m.maxLife < m.life - 0.01) m.flash = 0.1;
  m.life = life * m.maxLife; m.frozen = bits & 1 ? 0.3 : 0; m.stun = bits & 2 ? 0.3 : 0; m.slow = bits & 4 ? 0.3 : 0; m.ward = bits & 8 ? 0.3 : 0; m.bare = Boolean(bits & 16);
}
/** Smooths the steps between two messages from the host. */
export function glideMonsters(L, dt) {
  for (const m of L.mons) {
    m.flash = Math.max(0, m.flash - dt); if (m.tx === undefined) continue;
    const k = Math.min(1, dt / Math.max(dt, m.due)), x = m.x, y = m.y; m.due -= dt;
    m.x += (m.tx - x) * k; m.y += (m.ty - y) * k; m.face += angleDiff(m.face, m.tface) * k; const gone = Math.hypot(m.x - x, m.y - y); m.walk += (gone * 4) / m.def.size; m.going = gone > dt * 0.3;
    if (m.state !== 'chase' && !(m.frozen > 0) && !(m.stun > 0)) m.t += m.state === 'leap' ? dt / 0.4 : dt;
    m.hop = m.state === 'leap' ? Math.sin(Math.min(1, m.t) * Math.PI) * 34 : 0;
  }
}

/** The ones that crunch. */
export const BUGS = ['bug', 'nipper', 'shellback'];
/** Everything that happens where a monster dies, apart from rewards. */
export function deathEffects(G, m) {
  const def = m.def; noted(G, m); letGo(G, m); if (m.key === SKULLY.key) lastWords(G, m);
  burst(G, m.x, m.y, def.machine ? '#ffc46b' : def.blood, 14 * def.size, { speed: 3.6, up: 90, z: 14, glow: def.machine });
  decal(G, m.x, m.y, def.machine ? '#14120f' : def.blood, 0.55 * def.size + 0.2);
  if (def.machine) smoke(G, m.x, m.y, 6);
  sfx(def.machine ? 'die_machine' : BUGS.includes(def.look) ? 'die_bug' : 'die');
  if (def.scalds) burstPipe(G, m);
  if (def.bursts) {
    ring(G, m.x, m.y, 1.9, '#d8ff6a', 0.35, { thick: true }); flash(G, m.x, m.y, 2.6, '#d8ff6a'); sfx('explode', 0.6);
    blastPlayers(G, m.x, m.y, 1.9, { toxin: rng.range(...def.dmg) * m.dmgK }, null);
  }
  if (m.mods.includes('molten')) { area(G, { x: m.x, y: m.y, r: 2, t: 0.8, marker: true, color: '#ff8a3c', team: 'm' }); const { x, y } = m, d = 8 * m.dmgK; G.after(0.8, () => { flash(G, x, y, 3, '#ff8a3c'); ring(G, x, y, 2, '#ff8a3c', 0.35, { thick: true }); sfx('explode'); blastPlayers(G, x, y, 2, { heat: d }, null); scorch(G, x, y, 2); }); }
  if (m.mods.includes('frozen')) for (let i = 0; i < 10; i++) shoot(G, { x: m.x, y: m.y, dir: (i / 10) * 6.283, speed: 5, range: 5, team: 'm', dmg: { cryo: 5 * m.dmgK }, look: 'ice', color: '#9be4ff', src: null });
  if (m.mods.includes('charged')) sparks(G, m, 8);
  if (m.mods.includes('brooding') && !m.noLoot) { // not once the boss is dead and the swarm goes with it
    for (let i = 0; i < 3; i++) { const s = nearestFree(G.level, m.x + rng.range(-0.8, 0.8), m.y + rng.range(-0.8, 0.8), 0.3); if (s) { const o = makeMonster(small(G.level.floor), m.lvl, s.x, s.y); o.state = 'chase'; o.cd = 0.5; o.xp *= 0.3; o.noLoot = true; G.level.born.push(o); } }
    burst(G, m.x, m.y, MONSTERS[small(G.level.floor)].blood, 16, { up: 90 }); sfx('spit');
  }
}
