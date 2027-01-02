// Damage in and out, plus the effects shared by skills, item procs and monsters.
// In co-op each player's own browser decides what they hit and what hits them. Only the host's (G.auth) changes a monster's life.
import { ELEMENT_COLOR } from '../data/stats.js';
import { ELITE_MODS, LURE, FAN } from '../data/monsters.js';
import { armourReduction } from './hero.js';
import { hasLOS, moveBody, isRock } from './path.js';
import { SCENERY } from '../data/scenery.js';
import { brittle } from './skully.js';
import { burst, ring, flash, float, beam, smoke, decal } from './fx.js';
import { DUEL } from './duel.js';
import { calm, inDark } from './senses.js';
import { AMBUSH, blastNoise } from '../data/senses.js';
import { unseen } from './arrive.js';
import { POWERS } from '../data/office.js';
import { team } from './staff.js';
import { wetAt, CONDUCT } from './water.js';
import { SHARE, shareOf } from '../data/classes.js';
import { eased, foamed, hatted, snag, soothed, tally, warm } from './memos.js';
import { MEMOS } from '../data/memos.js';
import { temper } from './kettle.js';
import { frailty, feed, ignite, mirrored, missed, struck, braced } from './forms.js';
import { isLoose, light, parried, seated, steady } from './hewer.js';
import { edge, finish, onBlock, onHit, onMachineHit, onStruck, soften, spared } from './knacks.js';
import { sfx } from '../core/audio.js';
import { rng, dist, angleDiff } from '../core/util.js';

const CHITIN = ['bug', 'nipper', 'shellback'];
const TOTAL = (d) => (d.phys || 0) + (d.heat || 0) + (d.cryo || 0) + (d.volt || 0) + (d.toxin || 0);
export const vary = (v) => v * rng.range(0.8, 1.2);
export const el = (kind, v) => ({ [kind]: vary(v) });

/** One weapon hit: physical roll times a skill multiplier, plus flat elemental from gear. hand: which of two pistols it came from. */
export function weaponHit(S, mult = 1, hand = S.weapon) {
  const w = S.weapon, k = 0.5 + mult * 0.5;
  const d = { phys: rng.range(hand.min, hand.max) * mult };
  for (const e in w.elem) if (w.elem[e]) d[e] = vary(w.elem[e]) * k;
  return d;
}

/** Takes some seconds off what is recharging. */
export const sooner = (p, s, ...ids) => { if (s > 0) for (const id of ids) if (p.cds?.[id] > 0) p.cds[id] = Math.max(0, p.cds[id] - s); };
/** How many enemies or pieces of scenery one shot goes through. Every one is a fresh roll of your chance to pierce. */
export function pierces(S) { let n = 0; while (S.pierce && n < 9 && rng.chance(S.pierce / 100)) n++; return n; }

export const alive = (m) => m.life > 0;
export const foesIn = (G, x, y, r) => G.level.mons.filter((m) => { if (!alive(m) || m.hidden) return false; const dx = m.x - x, dy = m.y - y, rr = r + m.r; return dx * dx + dy * dy < rr * rr; });
export const canSee = (G, a, b) => hasLOS(G.level, a.x, a.y, b.x, b.y);

/** True while a Warding monster stands close enough to protect this one. */
export const warded = (G, m) => { const list = G.level.warders; if (list) return list.length > 0 && list.some((o) => o !== m && alive(o) && dist(o, m) < ELITE_MODS.warding.aura); return G.level.mons.some((o) => o !== m && o.mods.includes('warding') && alive(o) && dist(o, m) < ELITE_MODS.warding.aura); };

/** Whether a hit lands on the front of something with a shell. A blast counts from where it went off, anything else from where you stand. Stunned or frozen, it cannot cover itself. */
const shelled = (G, m, o) => { if (!m.def?.guard || isLoose(G, m) || o.dot || o.over || o.src === 'env' || calm(m) || m.stun > 0 || m.frozen > 0) return false; const x = o.knock ? m.x - o.knock.x : G.p.x, y = o.knock ? m.y - o.knock.y : G.p.y; return Math.abs(angleDiff(m.face, Math.atan2(y - m.y, x - m.x))) < 1.15; };
/** Volts run through water into whatever else is standing in it. */
function conduct(G, m, v, o) {
  const L = G.level; if (!wetAt(L, m.x, m.y)) return; let n = 0; ring(G, m.x, m.y, CONDUCT.reach * 0.7, '#9fd8ff', 0.3);
  for (const q of foesIn(G, m.x, m.y, CONDUCT.reach)) if (q !== m && wetAt(L, q.x, q.y) && n++ < CONDUCT.most) { beam(G, m.x, m.y, q.x, q.y, '#9fd8ff', 0.18, { w: 1.6, z: 3, z1: 3 }); hurtMonster(G, q, { volt: v * CONDUCT.share }, { src: o.src, proc: true, conducted: true }); }
}

/** @param o src 'player' | 'pet' | 'env', weapon (leech and hit procs), stun, slow, freeze, knock {x, y, d}, pull {x, y}: where a chain brings it, conducted: it came through water, so it goes no further, over: it fell on them from above, past anything they hold in front */
export function hurtMonster(G, m, dmg, o = {}) {
  if (!alive(m) || m.hidden) return 0;
  if (m.rival !== undefined) return clash(G, m, dmg, o);
  if (m.def.delegates && !o.passed) { const to = team(G, m); if (to.length) { delegate(G, m, to, dmg, o); return 0; } }
  const S = G.S;
  let total = 0, top = 'phys', topV = 0;
  for (const e in dmg) {
    const res = Math.min(85, (m.res[e] || 0)), v = dmg[e] * (1 - res / 100);
    total += v;
    if (v > topV) { topV = v; top = e; }
  }
  total *= seated(G, m, o); if (m.ward > 0) total *= POWERS.shield.guard; if (m.key === 'skully') total *= brittle(m); if (warded(G, m)) total *= 1 - ELITE_MODS.warding.guard; { const k = temper(G.level, m); total *= isLoose(G, m) ? Math.max(1, k) : k; } const shell = shelled(G, m, o); if (shell) { total *= m.def.guard; o = { ...o, knock: undefined }; }
  if (S.night && o.src !== 'env' && inDark(G)) total *= 1 + S.night / 100; total *= edge(G, m, o); if (o.src !== 'env') total *= frailty(G, m);
  if (!o.dot && o.src !== 'env' && calm(m)) { // it had not noticed you. Every pellet of the same shot counts
    if (m.caught === undefined) { m.caught = G.time; float(G, m.x, m.y - 0.5, 'Ambush', '#9fdcff', 13); } if (G.time - m.caught < 0.12) total *= AMBUSH + (S.knack?.ambush || 0) / 100;
  }
  let crit = false;
  if (o.src === 'player' && !o.dot && !o.spilt && rng.chance(S.crit / 100)) { crit = true; total *= S.critMult; }
  total = finish(G, m, total, o); if (G.auth) m.life -= total;
  m.flash = 0.1;
  if (tells(G, m, o)) m.wake = true;
  if (!o.dot || rng.chance(0.25)) {
    if (crit || o.dot || !(G.time - (m._floatT ?? -1) < 0.08)) { m._floatT = G.time; float(G, m.x, m.y, String(Math.max(1, Math.round(o.dot ? total * 4 : total))), crit ? '#ffe45c' : top === 'phys' ? '#fff' : ELEMENT_COLOR[top], crit ? 18 : 12); }
    burst(G, m.x, m.y, m.def.machine ? '#ffc46b' : m.def.blood, crit ? 9 : 4, { z: 18 * m.def.size, speed: 2.4, glow: m.def.machine });
  }
  const blow = { stun: o.stun, freeze: o.freeze, slow: o.slow || (dmg.cryo ? 1 : 0), knock: o.knock, pull: o.pull };
  if (G.auth) afflict(G, m, blow); else G.party.hurt(m, total, blow);
  if (dmg.volt && !o.dot && !o.conducted) conduct(G, m, dmg.volt, o);
  if (shell) { if (!(G.time - m.rang < 0.5)) { m.rang = G.time; float(G, m.x, m.y - 0.6, 'Shell', '#d8c8a8', 12); sfx('shell', undefined, 1, m); } burst(G, m.x + Math.cos(m.face) * 0.5, m.y + Math.sin(m.face) * 0.5, '#ffe2a0', 3, { glow: true, z: 14 }); }
  if (o.weapon) {
    if (S.lifeSteal) G.p.life = Math.min(S.maxLife, G.p.life + (total * S.lifeSteal) / 100);
    if (S.energySteal) G.p.energy = Math.min(S.maxEnergy, G.p.energy + (total * S.energySteal) / 100);
  }
  if (o.src === 'player' && !o.proc && !o.dot) { runProcs(G, 'hit', m); if (crit) runProcs(G, 'crit', m); onHit(G, m, crit); } else if (o.src === 'pet') { feed(G); if (!o.proc && !o.dot) onMachineHit(G, m); }
  if (m.mods?.includes('charged') && !o.dot && rng.chance(0.3)) sparks(G, m, 3);
  if (!o.dot) { G.lastHit = { m, t: 2.5 }; if (o.weapon) sfx(m.def.machine ? 'hit_metal' : CHITIN.includes(m.def.look) ? 'hit_bug' : 'hit', Math.min(1, (total / m.maxLife) * 1.5), 1, m); if (crit) sfx('crit', undefined, 0.9, m); }
  if (G.auth && m.life <= 0) G.killMonster(m, o);
  return total;
}
/** Whether being hurt tells it where you are. Walking into a hazard on its way to a noise does not, and nor does any hazard while you have only just come in. */
const tells = (G, m, o) => o.src !== 'env' || (m.state !== 'search' && !unseen(G));
/** A Middle Manager does not take damage. It sees that the right people do, in equal shares. */
function delegate(G, m, to, dmg, o) {
  m.flash = 0.1; if (!o.dot || rng.chance(0.25)) { float(G, m.x, m.y, 'Delegated', '#ffd0e0', 12); for (const q of to) beam(G, m.x, m.y, q.x, q.y, '#ffd0e0', 0.25, { w: 1.6, jag: 0 }); }
  if (calm(m) && tells(G, m, o)) { if (G.auth) m.wake = true; else G.party.hurt(m, 0, {}); }
  const d = {}; for (const e in dmg) d[e] = dmg[e] / to.length; for (const q of to) hurtMonster(G, q, d, { src: o.src, dot: o.dot, proc: true, conducted: true, passed: true });
}
/** A hit on another player in a duel. Their computer takes off armour and resistance, so the number shown is before those. */
function clash(G, m, dmg, o) {
  const S = G.S, crit = o.src === 'player' && !o.dot && rng.chance(S.crit / 100), k = crit ? S.critMult : o.src === 'pet' ? DUEL.machines : 1, d = {}; for (const e in dmg) d[e] = dmg[e] * k;
  const total = TOTAL(d) * DUEL.scale; m.flash = 0.1;
  G.party.smack(m.rival, m.pid || 0, d, o.dot || o.src === 'env' ? 2 : o.proc ? 1 : 0, Boolean(o.stun || o.freeze || o.slow || dmg.cryo));
  if (!o.dot || rng.chance(0.25)) { float(G, m.x, m.y, String(Math.max(1, Math.round(o.dot ? total * 4 : total))), crit ? '#ffe45c' : '#fff', crit ? 18 : 12); burst(G, m.x, m.y, m.def.blood, crit ? 9 : 4, { z: 18, speed: 2.4, glow: m.def.machine }); }
  if (o.weapon) { if (S.lifeSteal) G.p.life = Math.min(S.maxLife, G.p.life + (total * S.lifeSteal) / 100); if (S.energySteal) G.p.energy = Math.min(S.maxEnergy, G.p.energy + (total * S.energySteal) / 100); }
  if (o.src === 'player' && !o.proc && !o.dot) runProcs(G, 'hit', m);
  if (!o.dot) { G.lastHit = { m, t: 2.5 }; if (o.weapon) sfx(m.def.machine ? 'hit_metal' : 'hit', 0.5, 1, m); if (crit) sfx('crit', undefined, 0.9, m); }
  return total;
}
/** What a blow does besides damage. */
export function afflict(G, m, b) {
  if (b.stun && !m.def.boss) { m.stun = Math.max(m.stun, m.elite || m.def.unique ? b.stun * 0.4 : b.stun); if (m.state === 'wind') m.state = 'chase'; }
  if (b.freeze && !m.def.boss) m.frozen = Math.max(m.frozen, m.elite || m.def.unique ? b.freeze * 0.4 : b.freeze);
  if (b.slow) m.slow = Math.max(m.slow, b.slow);
  if (b.pull && light(m)) m.reel = { x: b.pull.x, y: b.pull.y, t: 0.9 };
  if (b.knock && !m.def.boss && m.def.speed) moveBody(G.level, m, b.knock.x * b.knock.d, b.knock.y * b.knock.d);
}
/** A teammate's hit, already worked out on their computer. */
export function wound(G, m, total, blow, by) {
  if (!alive(m) || m.hidden) return;
  m.life -= total; m.flash = 0.1; m.wake = true;
  afflict(G, m, blow);
  if (m.life <= 0) G.killMonster(m, {}, by);
}

export function runProcs(G, on, at) {
  for (const p of G.S.procs) {
    if (p.on !== on || !rng.chance(p.chance / 100)) continue;
    const base = (6 + G.hero.level * 4.5) * p.power;
    if (p.fx === 'frostNova') frostNova(G, at.x, at.y, 2.6, base * 0.7, 0.8, { proc: true });
    else if (p.fx === 'arc') chainArc(G, at.x, at.y, 4, base * 0.9, { proc: true });
    else if (p.fx === 'blast') explode(G, at.x, at.y, 1.9, { heat: base * 1.1 }, { proc: true });
    else if (p.fx === 'cloud') cloud(G, at.x, at.y, 1.8, base * 0.6, 3.5, 'toxin');
    else if (p.fx === 'heal') G.p.life = Math.min(G.S.maxLife, G.p.life + G.S.maxLife * 0.15);
    else if (p.fx === 'shards') { burst(G, at.x, at.y, '#dff4ff', 16, { glow: true, speed: 4 }); explode(G, at.x, at.y, 1.7, { phys: base * 1.2 }, { proc: true }); }
    else if (p.fx === 'hold') { if (alive(at)) hurtMonster(G, at, { phys: base * 0.4 }, { src: 'player', proc: true, stun: 1.2 }); }
    else if (p.fx === 'daze') { ring(G, at.x, at.y, 3.2, '#b9a6e8', 0.45, { thick: true }); for (const m of foesIn(G, at.x, at.y, 3.2)) hurtMonster(G, m, { phys: base * 0.3 }, { src: 'player', proc: true, stun: 1.5 }); sfx('slam', 0.4, 0.8, at); }
    else if (p.fx === 'pocket') { if (!G.level.arena) /* nobody makes money out of a duel */ G.scatter([{ kind: 'credits', n: Math.round((4 + (G.level.mlvl || 1) * 2.4) * p.power * rng.range(0.7, 1.4)) }], at.x, at.y); }
  }
}

// ---------- area effects ----------

export function explode(G, x, y, r, dmg, o = {}) {
  const c = dmg.toxin ? '#b8e04a' : dmg.volt ? '#c9a2ff' : dmg.phys && !dmg.heat ? '#ffd9a0' : '#ff8a3c';
  flash(G, x, y, r * 1.5, c, 0.3, 'lit'); ring(G, x, y, r, c, 0.35, { as: o.as || 'blast' });
  burst(G, x, y, c, Math.min(26, 10 + r * 5), { speed: r * 2.6, up: 90, glow: true, size: 3 });
  smoke(G, x, y, 5); decal(G, x, y, '#0c0a08', r * 0.55);
  sfx('explode', Math.min(1, r / 2.6), 1, { x, y }); G.shake = Math.max(G.shake, Math.min(7, r * 2));
  for (const m of foesIn(G, x, y, r)) {
    const d = {}; for (const e in dmg) d[e] = vary(dmg[e]);
    const a = Math.atan2(m.y - y, m.x - x);
    hurtMonster(G, m, d, { src: 'player', knock: { x: Math.cos(a), y: Math.sin(a), d: 0.35 }, ...o });
  }
  hitProps(G, x, y, r, 3); G.noise(blastNoise(r), { x, y }); ignite(G, x, y, r);
  // Walls caught in the blast lose a few stones
  for (let i = 0; i < 6; i++) { const a = i * 1.047 + rng.range(0, 1); for (let d = 0.4; d < r; d += 0.3) if (isRock(G.level, x + Math.cos(a) * d, y + Math.sin(a) * d)) { G.scar(x + Math.cos(a) * (d - 0.3), y + Math.sin(a) * (d - 0.3), 3); break; } }
}
/** Breaks crates, sets off barrels, and wears down other scenery by k hits. Every skill that hits an area does this, just like a swing. prop: whether it touches pit props too, which brings the roof down */
export function hitProps(G, x, y, r, k = 1, prop = true) {
  for (const o of [...G.level.objs]) if ((o.breakable || (k && SCENERY[o.type])) && (prop || o.type !== 'timber') && !o.gone && Math.hypot(o.x - x, o.y - y) < r + 0.4) G.dent(o, k);
}
export function frostNova(G, x, y, r, dmg, freeze, o = {}) {
  ring(G, x, y, r, '#9be4ff', 0.45, { thick: true, as: 'nova' }); burst(G, x, y, '#c8f2ff', 24, { speed: r * 2.4, up: 30, g: 60, glow: true });
  sfx('ice');
  for (const m of foesIn(G, x, y, r)) hurtMonster(G, m, el('cryo', dmg), { src: 'player', freeze, slow: 2.5 + freeze, ...o }); if (!o.proc) hitProps(G, x, y, r, 2);
}
export function chainArc(G, x, y, jumps, dmg, o = {}) {
  let from = { x, y }; const hit = new Map();
  let next = o.first || null;
  for (let i = 0; i < jumps; i++) {
    if (!next) next = G.level.mons.filter((m) => alive(m) && !m.hidden && !hit.has(m) && dist(m, from) < (i ? 4.5 : 5.5) && canSee(G, from, m)).sort((a, b) => dist(a, from) - dist(b, from))[0]; if (!next && o.loop) next = [...hit.keys()].filter((m) => alive(m) && hit.get(m) < o.loop && dist(m, from) < 4.5 && canSee(G, from, m)).sort((a, b) => hit.get(a) - hit.get(b) || dist(b, from) - dist(a, from))[0]; // round again
    if (!next) break;
    beam(G, from.x, from.y, next.x, next.y, '#cbb0ff', 0.22, { w: 2.5, as: 'chain' });
    hit.set(next, (hit.get(next) || 0) + 1); hurtMonster(G, next, el('volt', dmg * 0.94 ** i), { src: o.src || 'player', proc: true, conducted: i > 0, ...o, first: undefined }); o.each?.(next); if (!o.proc) hitProps(G, next.x, next.y, 0.7);
    from = next; next = null;
  }
  if (hit.size) sfx('volt');
  return hit.size;
}
export function cloud(G, x, y, r, dps, t, kind, o = {}) { area(G, { x, y, r, t, dps, el: kind, team: 'p', ...o }); }
/** A patch of ground: something burning there, or a warning that something is about to land. */
export function area(G, a) {
  if (a.harm && a.el === 'heat') { if (foamed(G.level, a.x, a.y)) return; const k = snag(G.level, 'heat'); if (k) a = { ...a, t: a.t * MEMOS.heat.last(k.rev) }; } // cheap flooring
  G.wire?.('area', { x: a.x, y: a.y, r: a.r, t: a.t, el: a.el, marker: a.marker, color: a.color, meteor: a.meteor, harm: a.harm, foe: a.foe });
  G.level.areas.push({ life: a.t, dps: 0, harm: 0, tick: 0, ...a });
}

// ---------- projectiles ----------

/** What a shot does to you: less if it is from a fan that has hit you already. See FAN. */
export function stung(G, b) {
  const p = G.p; if (!b.fan) return b.dmg; if (p.fan?.by === b.src && G.time - p.fan.at < FAN.gap) return Object.fromEntries(Object.entries(b.dmg).map(([k, v]) => [k, v * FAN.rest])); p.fan = { by: b.src, at: G.time }; return b.dmg;
}
export function shoot(G, o) {
  const a = o.dir, sp = o.speed || 14;
  G.wire?.('shoot', { x: o.x, y: o.y, dir: a, speed: sp, range: o.range || 10, r: o.r, z: o.z, pierce: o.pierce, look: o.look, color: o.color, erratic: o.erratic, fan: o.fan || undefined, dmg: o.team === 'm' ? o.dmg : undefined, id: o.src?.id });
  G.level.projs.push({ x0: o.x, y0: o.y, r: 0.16, life: (o.range || 10) / sp, pierce: 0, hits: new Set(), look: 'bullet', color: '#ffe2a0', z: 17, ...o, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, a });
}
export function lob(G, o) {
  const d = Math.hypot(o.x1 - o.x, o.y1 - o.y);
  G.wire?.('lob', { x: o.x, y: o.y, x1: o.x1, y1: o.y1, z: o.z, color: o.color });
  G.level.projs.push({ lob: true, x0: o.x, y0: o.y, t: 0, dur: 0.28 + d * 0.055, z: 16, look: 'grenade', color: '#6d7a5a', ...o });
}
export function sparks(G, m, n) {
  for (let i = 0; i < n; i++) shoot(G, { x: m.x, y: m.y, dir: rng.range(0, 6.28), speed: 5, range: 4, team: 'm', dmg: { volt: 3 * m.dmgK }, look: 'spark', color: '#c9a2ff', src: m });
}

// ---------- hurting the player's side ----------

/** Nobody dies on floor 1 while the tutorial is still teaching them, up to the beacon home. FIRST: the share of their life that stays. See ui/lessons.js */
const FIRST = 0.3;
export const novice = (G) => { const l = G.hero.lesson; return Boolean(l) && !l.off && Array.isArray(l.did) && !l.did.includes('beacon') && G.level.floor === 1 && !G.duel; };
export function hurtPlayer(G, dmg, m, o = {}) {
  const p = G.p, S = G.S;
  if (p.dead || G.level.town || p.safe > 0 || hatted(G, m)) return; { const all = dmg; dmg = eased(G, dmg); if (dmg !== all && !(TOTAL(dmg) > 0)) return; }
  if (parried(G, m, o) || missed(G, m, o)) return;
  if (!o.dot && !o.area && S.block && rng.chance(S.block / 100)) { float(G, p.x, p.y, 'Blocked', '#9fc4ff', 12); sfx('block'); onBlock(G); return; }
  let total = 0; const parts = {}; if (dmg.volt && wetAt(G.level, p.x, p.y)) dmg = { ...dmg, volt: dmg.volt * CONDUCT.you };
  if (o.dot && S.knack?.canary && dmg.toxin) dmg = { ...dmg, toxin: 0 }; if (o.dot && S.knack?.oven && dmg.heat) dmg = { ...dmg, heat: 0 };
  for (const e in dmg) total += parts[e] = e === 'phys' ? dmg.phys * (1 - armourReduction(S.armour, m?.lvl || G.level.mlvl || 1)) : dmg[e] * (1 - (S.res[e] || 0) / 100);
  if (!o.dot) total = Math.max(1, total - (S.dr || 0)); { const cap = o.cap || m?.def?.cap; if (cap) total = Math.min(total, S.maxLife * cap); }
  total = soften(G, shielded(G, total, o), m) * soothed(G) * (1 - Math.min(60, (S.guard || 0) + braced(G) + steady(G)) / 100); const was = p.life;
  if (p.barrier > 0) {
    if (o.shot && !G.level.arena) mirrored(G, m);
    const soak = Math.min(p.barrier, total);
    p.barrier -= soak; total -= soak;
    if (m && !m.def.boss) m.slow = Math.max(m.slow, 1.5);
    if (p.barrier <= 0) { burst(G, p.x, p.y, '#c8f2ff', 20, { glow: true }); sfx('ice'); }
  }
  // Cold slows you, unless a barrier took it. The more Cryo Resistance, the shorter.
  if (dmg.cryo && !(p.barrier > 0) && !warm(G.level, p)) { const t = 1.5 * (1 - Math.max(0, S.res.cryo || 0) / 100); if (!(p.chill > 0)) { float(G, p.x, p.y, 'Chilled', '#9be4ff', 12); sfx('chill'); } p.chill = Math.max(p.chill || 0, t); }
  tally(G, parts, total, m, o); p.life -= total; if (p.life < S.maxLife * FIRST && novice(G)) p.life = Math.min(was, S.maxLife * FIRST);
  if (total > 0 && o.dot && dmg.heat) { sfx('burn'); p.hurt = Math.max(p.hurt, 0.1); burst(G, p.x, p.y, '#ff8a3c', 2, { glow: true, up: 70, speed: 0.8, z: 6 }); }
  if (total > 0 && !o.dot) {
    p.hurt = 0.18; p.hitA = m && Number.isFinite(m.x) ? Math.atan2(m.y - p.y, m.x - p.x) : null; sfx('hurt');
    burst(G, p.x, p.y, '#b3262a', 4, { z: 20 });
    if (total > S.maxLife * 0.12) { G.shake = Math.max(G.shake, 5); G.rumble?.(0.6, 0.4, 140); }
  }
  if (m && !o.dot) { if (S.thorns && !o.area) hurtMonster(G, m, { phys: S.thorns }, { src: 'env' }); runProcs(G, 'struck', p); onStruck(G, was); struck(G); }
  if (p.life <= 0 && !spared(G)) G.playerDied(m);
}
/** With Repair Swarm, the drone or Siege Walker near you with the most life left takes a share of every hit, and loses as much of its life as you would have lost of yours. Returns what is left for you. */
function shielded(G, total, o) {
  const k = shareOf(G.S.skill('repair')); if (!k || G.level.arena || !(total > 0)) return total;
  let best = null; for (const t of G.pets) if (t.life > 0 && (t.kind === 'drone' || t.kind === 'walker') && !(t.steel > G.time) && dist(t, G.p) < SHARE.reach && (!best || t.life / t.maxLife > best.life / best.maxLife)) best = t; if (!best) return total;
  best.life -= (best.maxLife * total * k) / G.S.maxLife; best.flash = 0.1; if (!o.dot) beam(G, G.p.x, G.p.y, best.x, best.y, '#7dffd8', 0.15, { w: 1.5, jag: 0 });
  return total * (1 - k);
}
export function hurtPet(G, t, dmg) {
  if (t.steel > G.time) return; if (dmg.volt && G.level.fuse > 0) dmg = { ...dmg, volt: 0 };
  t.life -= TOTAL(dmg) * LURE.hurt * (1 - (G.S.knack?.ghost || 0) / 100); t.flash = 0.1;
  burst(G, t.x, t.y, '#ffc46b', 3, { glow: true });
}
/** seat marks a teammate or one of their machines: their own browser works out what the hit does. */
export const hurtTarget = (G, t, dmg, m, o) => (t.seat !== undefined ? G.party.strike(t, dmg, m, o) : t === G.p ? hurtPlayer(G, dmg, m, o) : hurtPet(G, t, dmg));

/** Everything standing in water takes a charge, whichever side it is on. Only the one who sent it is used to that. told: this came from the host. */
export function surge(G, dmg, m, told = false) {
  const L = G.level, wet = (o) => wetAt(L, o.x, o.y); L.zap = G.time;
  if (!told) { G.wire?.('surge', dmg, m.id); flash(G, m.x, m.y, 9, '#9fd8ff', 0.35); sfx('volt', 1, 1, m); }
  if (!G.p.dead && wet(G.p)) { hurtPlayer(G, dmg, m, { area: true }); ring(G, G.p.x, G.p.y, 0.8, '#cfeaff', 0.3); }
  for (const t of G.pets) if (t.life > 0 && !t.untargetable && t.kind !== 'drone' && wet(t)) hurtPet(G, t, dmg);
  if (G.auth) for (const q of [...L.mons]) if (q !== m && alive(q) && !q.def.floats && wet(q)) hurtMonster(G, q, { volt: q.maxLife * 0.35 }, { src: 'env', conducted: true });
}
/** Damage from a monster effect to everyone on the player's side inside a circle. */
export function blastPlayers(G, x, y, r, dmg, m) {
  G.wire?.('blast', x, y, r, dmg, m?.id);
  if (Math.hypot(G.p.x - x, G.p.y - y) < r + G.p.r) hurtPlayer(G, dmg, m, { area: true });
  for (const t of G.pets) if (t.life > 0 && Math.hypot(t.x - x, t.y - y) < r + t.r) hurtPet(G, t, dmg);
}
