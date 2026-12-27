// Who works in the Kettle, apart from walking, biting and shooting, which is in monsters.js. The numbers are in data/kettle.js, and pressure is in kettle.js.
// All of this runs where the monsters are decided.
import { WARDEN, STOKER, REGULATOR, STAGE, PADS } from '../data/kettle.js';
import { MEMOS } from '../data/memos.js';
import { makeMonster, walkTo, chase, pickTarget, hitDmg, help } from './monsters.js';
import { hurtTarget, blastPlayers, hitProps, shoot, area, alive } from './combat.js';
import { throwStick } from './crew.js';
import { KINDS } from './traps.js';
import { press, high, repertoire, STEAM, PUFF } from './kettle.js';
import { findPath, hasLOS, isFree, nearestFree } from './path.js';
import { burst, ring, flash, smoke, swing, quake, decal } from './fx.js';
import { sfx } from '../core/audio.js';
import { rng, dist, angleDiff } from '../core/util.js';

const toward = (a, b) => Math.atan2(b.y - a.y, b.x - a.x), look = (m, a, dt, k = 6) => { m.face += angleDiff(m.face, a) * Math.min(1, dt * k); };
const roll = (m, k = 1) => rng.range(...m.def.dmg) * m.dmgK * k;

/** Anything they do on top of the usual, once awake. True if that was all for this step. */
export function handsAI(G, m, dt) { return m.def.assembles ? wardenAI(G, m, dt) : m.def.stokes ? stokerAI(G, m, dt) : false; }

/** Breathes in, then blows a whistle, and everything that hears it makes for the assembly point. The assembly point is you. */
function wardenAI(G, m, dt) {
  const L = G.level, t = pickTarget(G, m); m.blowT = (m.blowT ?? rng.range(0.6, 1.8)) - dt;
  if (m.state === 'aim') {
    m.t += dt; if (t) look(m, toward(m, t), dt); if (m.t < WARDEN.aim) return true; m.state = 'chase'; m.blowT = WARDEN.gap * m.cdK; sfx('warden', undefined, 1, m); ring(G, m.x, m.y, 5, '#ffe45c', 0.5, { thick: true, as: 'tell' }); G.noise(WARDEN.reach, m);
    for (const o of L.mons) if (o !== m && alive(o) && o.def.speed && !o.hidden && !o.post && o.vault === m.vault && dist(o, m) < WARDEN.reach && hasLOS(L, m.x, m.y, o.x, o.y)) { o.wake = true; o.haste = WARDEN.haste; } return true;
  }
  if (!t || m.state !== 'chase' || m.blowT > 0 || dist(m, t) > 10 || !hasLOS(L, m.x, m.y, t.x, t.y)) return false; m.state = 'aim'; m.t = 0; sfx('inhale', undefined, 1, m); return true;
}

/** Walks to somewhere the long way round, since what it wants is not you. False if there is no way there, or it has arrived. */
function follow(G, m, to, dt, speed) {
  const L = G.level; if (m.wayTo !== to || (m.wayT = (m.wayT || 0) - dt) <= 0) { m.wayTo = to; m.wayT = 1.4; m.way = findPath(L, m.x, m.y, to.x, to.y, Math.min(m.r, 0.42)) || []; }
  while (m.way.length && Math.hypot(m.way[0].x - m.x, m.way[0].y - m.y) < 0.3) m.way.shift(); if (!m.way.length) return false;
  if (walkTo(G, m, m.way[0].x, m.way[0].y, dt, speed) < speed * dt * 0.2) { if ((m.snagT = (m.snagT || 0) + dt) > 0.7) { m.snagT = 0; m.wayT = 0; } } else m.snagT = 0; return true;
}
const BUSY = ['“Can’t stop. She’s NEARLY there.”', '“Mind out. Hot coal. HOT COAL.”', '“You are letting the heat out!”'];
/** Runs from furnace to furnace and feeds them, dropping coals all the way. Hurt it enough, or let it do its rounds, and it turns on you. */
function stokerAI(G, m, dt) {
  const L = G.level, t = pickTarget(G, m); m.fed ||= 0;
  if (m.state === 'stoke') {
    const was = m.t; m.t += dt; if (m.goal) look(m, toward(m, m.goal.o), dt, 9); press(G, STOKER.feed * dt);
    if (Math.floor(was / 0.6) !== Math.floor(m.t / 0.6)) { sfx('shovel', undefined, 1, m); if (m.goal) { burst(G, m.goal.o.x, m.goal.o.y + 0.3, '#ff9a4c', 12, { glow: true, up: 110, z: 12 }); flash(G, m.goal.o.x, m.goal.o.y, 2.2, '#ff8a3c', 0.3); } }
    if (m.t < STOKER.time && m.life / m.maxLife > STOKER.fights) return true; m.state = 'chase'; m.fed++; m.last = m.goal?.o; m.goal = null; m.cd = 0.3; return true;
  }
  if (!m.mad && (m.life / m.maxLife < STOKER.fights || m.fed >= STOKER.rounds)) { m.mad = true; m.speed *= 1.12; G.shout(m.name, '“RIGHT. In you GO, then.”', '#ff8a4c'); sfx('boss'); quake(G, 5); }
  if (m.mad) { // coal by the shovelful
    m.toss = (m.toss ?? 1) - dt; if (m.state !== 'chase' || !t || m.toss > 0 || dist(m, t) < 2.4 || dist(m, t) > 8 || !hasLOS(L, m.x, m.y, t.x, t.y)) return false; m.toss = 3.6; const a = toward(m, t); m.face = a; sfx('shovel', undefined, 1, m);
    for (let i = -2; i <= 2; i++) shoot(G, { x: m.x + Math.cos(a) * 0.6, y: m.y + Math.sin(a) * 0.6, dir: a + i * 0.2, speed: rng.range(6.5, 8), range: 9, team: 'm', dmg: { heat: roll(m, 0.5) }, look: 'fire', color: '#ff8a3c', r: 0.22, src: m }); return true;
  }
  if (m.state === 'wind' || (t && m.cd <= 0 && dist(m, t) - t.r - m.r * 0.5 < m.def.range)) return false; // it hits whatever is in its way
  if (!m.goal) {
    const all = L.objs.filter((o) => o.type === 'furnace' && o !== m.last), away = (o) => Math.min(...G.crew.map((p) => dist(p, o)), 40); const o = all.sort((a, b) => away(b) - away(a))[rng.int(0, Math.min(1, all.length - 1))], at = o && nearestFree(L, o.x, o.y + 0.9, Math.min(m.r, 0.42), 3);
    if (!at) { m.fed = STOKER.rounds; return false; } m.goal = { o, ...at }; if (rng.chance(0.6) && G.time - (m.said ?? -9) > 8) { m.said = G.time; G.shout(m.name, rng.pick(BUSY), '#ffb06a'); }
  }
  const { x, y } = m, going = follow(G, m, m.goal, dt, m.speed * STOKER.speed);
  if (Math.hypot(m.x - (m.sx ?? -9), m.y - (m.sy ?? -9)) > STOKER.coals) { m.sx = m.x; m.sy = m.y; area(G, { x, y, r: 0.55, t: 3.4, el: 'heat', team: 'm', harm: 3 * m.dmgK, foe: 3 * m.dmgK, src: m }); }
  if (Math.hypot(m.goal.x - m.x, m.goal.y - m.y) < STOKER.near) { m.state = 'stoke'; m.t = 0; m.snagT = 0; } else if (!going) { m.last = m.goal.o; m.goal = null; if ((m.lost = (m.lost || 0) + 1) > 12) m.fed = STOKER.rounds; }
  return true;
}

// ---------- The Regulator ----------

/** Its plates open only when pressure is high. It reads to you from your own Accident Book, and has the room fitted out to match. */
export function regulatorAI(G, m, dt) {
  const L = G.level, t = pickTarget(G, m); if (!t) return; const a = toward(m, t), d = dist(m, t) - t.r, hp = m.life / m.maxLife, open = high(L), fury = (hp < 0.34 ? 1.25 : hp < 0.67 ? 1.1 : 1) * (open ? 1.12 : 1);
  m.phase ||= 0; m.special = (m.special ?? 2.6) - dt * fury; m.t += dt * fury; m.list ||= repertoire(G.books, REGULATOR.reads.length);
  if (open !== Boolean(m.wide)) { m.wide = open; sfx(open ? 'plates_open' : 'plates_shut', undefined, 1, m); if (open) { ring(G, m.x, m.y, 2.6, '#ffb45a', 0.5, { thick: true, as: 'tell' }); smoke(G, m.x, m.y, 8, PUFF); if (!m.taught) { m.taught = true; G.shout(null, 'The pressure is up, and its plates are open. Hit it now', '#7dffb0'); } } }
  if (m.state !== 'surge' && m.phase < REGULATOR.reads.length && hp < REGULATOR.reads[m.phase]) { m.state = 'call'; m.t = 0; m.page = m.list[m.phase++]; readTo(G, m); }
  if (m.state === 'call') { look(m, a, dt, 3); if (m.t < 2.1) return; if (m.page) fitUp(G, m, m.page.id); m.page = null; m.state = 'chase'; m.cd = 0.6; m.special = 1.4; return; }
  if (m.state === 'aim') { if (m.t < REGULATOR.aim * 0.62) { m.dir = a; look(m, a, dt, 7); } if (rng.chance(dt * 16)) smoke(G, m.x + Math.cos(m.face) * 1.2, m.y + Math.sin(m.face) * 1.2, 1, PUFF); if (m.t > REGULATOR.aim) { m.state = 'surge'; m.t = 0; m.shots = 0; m.face = m.dir; sfx('jet', 1, 1, m); } return; }
  if (m.state === 'surge') { // a jet of steam, sweeping a little
    while (m.shots < 12 && m.t > m.shots * 0.07) { const s = m.dir + Math.sin((m.shots / 11 - 0.5) * 2.2) * 0.34; m.face = s; shoot(G, { x: m.x + Math.cos(s) * 1.1, y: m.y + Math.sin(s) * 1.1, dir: s + rng.range(-0.05, 0.05), speed: 10.5, range: REGULATOR.jet, team: 'm', dmg: { heat: roll(m, 0.42) }, look: 'steam', color: STEAM, r: 0.26, src: m }); m.shots++; }
    if (m.shots >= 12) { m.state = 'chase'; m.cd = 0.7; m.special = 2.4; } return;
  }
  if (m.state === 'slam') {
    if (m.t < 0.95) return; const r = REGULATOR.slam; ring(G, m.x, m.y, r, '#ffd9a0', 0.4, { thick: true }); burst(G, m.x, m.y, STEAM, 34, { speed: 8, up: 130 }); smoke(G, m.x, m.y, 10, '#c8d4d0'); decal(G, m.x, m.y, '#15110d', 2);
    blastPlayers(G, m.x, m.y, r, { phys: roll(m, 0.7), heat: roll(m, 0.4) }, m); hitProps(G, m.x, m.y, r, 9); quake(G, 12); G.rumble?.(1, 1, 300); sfx('slam', undefined, 1, m); m.state = 'chase'; m.cd = 0.8; m.special = 2.4; return;
  }
  if (m.state === 'wind') {
    look(m, a, dt, 3); if (m.t < m.def.wind) return; m.state = 'chase'; m.cd = m.def.cd / fury; swing(G, m.x, m.y, m.face, m.def.range + 0.9, '#ffe2b0', 0.22, 2.2); sfx('swing', 1, 1, m);
    if (d < m.def.range + 0.5 && Math.abs(angleDiff(m.face, a)) < 1.15) hurtTarget(G, t, hitDmg(m), m); return;
  }
  look(m, a, dt, 5); if (m.special <= 0 && hasLOS(L, m.x, m.y, t.x, t.y)) {
    m.turn = (m.turn || 0) + 1; m.t = 0; const next = d < 2.6 && m.did !== 'slam' ? 'slam' : m.throws && m.turn % 2 === 0 ? 'throw' : 'aim'; m.did = next;
    if (next === 'throw') { for (let i = 0; i < 3; i++) throwStick(G, m, t, 2.4); m.cd = 0.8; m.special = 2.6; return; }
    m.state = next; if (next === 'slam') area(G, { x: m.x, y: m.y, r: REGULATOR.slam, t: 0.95 / fury, marker: true, color: '#ff4a2a', team: 'm' }); else { m.dir = a; sfx('hiss', undefined, 1, m); } return;
  }
  if (d < m.def.range) { if (m.cd <= 0 && Math.abs(angleDiff(m.face, a)) < 0.8) { m.state = 'wind'; m.t = 0; } return; }
  chase(G, m, t, dt * fury);
}
/** Out loud, for everybody. */
function readTo(G, m) {
  const { id, who } = m.page, blank = !m.list.some((q) => q.who.length), M = MEMOS[id]; sfx('boss'); quake(G, 6);
  if (blank && m.phase === 1) G.shout(m.name, '“It says here… It does not SAY anything. You have a clean record?” It uses the standard ones', '#ffcf8a');
  else G.shout(m.name, `“${who.length ? `${who.join(' and ')}. ` : ''}${M.was}. ${M.name.toUpperCase()}. For your own good.”`, M.color);
}
/** What goes with that memo is let into the room: things on the floor, or people through the door. */
export function fitUp(G, m, id) {
  const L = G.level, S = STAGE[id], room = L.rooms.find((o) => o.role === 'boss'), at = L.bossAt || m; let put = [];
  if (S.traps) for (let i = 0; i < 160 && put.length < S.traps[1] + 1; i++) {
    const a = rng.range(0, 6.28), d = Math.sqrt(rng.next()) * 7.6, x = at.x + Math.cos(a) * d, y = at.y + Math.sin(a) * d, r = S.traps[0] === 'spikes' ? 0.95 : 1.25; if (!isFree(L, x, y, 0.5) || (room && PADS.some(([u, v]) => Math.hypot(at.x + u - x, at.y + v - y) < r + 1.7)) || G.crew.some((p) => Math.hypot(p.x - x, p.y - y) < r + 1)) continue;
    if ([...L.traps, ...put].every((q) => Math.hypot(q.x - x, q.y - y) > q.r + r + 0.6)) put.push({ kind: S.traps[0], x, y, r, beat: rng.next(), read: true });
  }
  if (put.length) { put = put.map((q) => ({ ...q, x: Math.round(q.x * 100) / 100, y: Math.round(q.y * 100) / 100, beat: Math.round(q.beat * 1000) / 1000 })); G.wire?.('fitted', put.map((q) => [KINDS.indexOf(q.kind), q.x, q.y, q.r, q.beat])); for (const q of put) fitted(G, q); }
  if (S.throws) m.throws = true;
  for (const [key, n] of S.calls || []) for (let i = 0, most = n + (n > 1 ? help(m, 0) >> 1 : 0); i < most; i++) { const s = nearestFree(L, m.x + rng.range(-6, 6), m.y + rng.range(-6, 6), 0.3); if (!s) continue; const o = makeMonster(key, m.lvl - 1, s.x, s.y); Object.assign(o, { state: 'chase', noLoot: true }); o.xp *= 0.4; L.born.push(o); smoke(G, s.x, s.y, 3, PUFF); }
}
/** A trap that has just been put there, on everyone's screen. */
export function fitted(G, q) { G.level.traps.push(q); const wire = G.wire; G.wire = null; if (G.here) { smoke(G, q.x, q.y, 3, '#d8d0c0'); ring(G, q.x, q.y, q.r, MEMOS.boss.color, 0.5); sfx('fit', undefined, 1, q); } G.wire = wire; }
