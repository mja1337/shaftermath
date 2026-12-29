// The staff of Head Office: what each of them does apart from walking, biting and shooting, which is in monsters.js. The numbers are in data/office.js.
// All of this runs where the monsters are decided. The few things that happen to a player (a fine, a motion) are worked out in that player's own browser.
import { unseen } from './arrive.js';
import { AUDIT, COPY, DELEGATE, HOURS, MOTIONS, POWERS, SPARE_TRICKS, STAMP, TERM, TRICKS, VOTE } from '../data/office.js';
import { BASES } from '../data/bases.js';
import { makeMonster, walkTo, chase, pickTarget, hitDmg, help, walled } from './monsters.js';
import { hurtTarget, hurtPlayer, blastPlayers, shoot, lob, area, alive } from './combat.js';
import { calm } from './senses.js';
import { working, setClock, callTime } from './office.js';
import { clearShot, findPath, hasLOS, isFree, moveBody, nearestFree } from './path.js';
import { burst, ring, flash, beam, smoke, float, swing, quake } from './fx.js';
import { sfx } from '../core/audio.js';
import { rng, dist, angleDiff } from '../core/util.js';

const toward = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);
const look = (m, a, dt, k = 6) => { m.face += angleDiff(m.face, a) * Math.min(1, dt * k); };

// ---------- the ordinary staff ----------

/** Anything staff do on top of the usual, once awake. True if that was all for this step. */
export function staffAI(G, m, dt) {
  if (m.def.term && !m.elite) { m.left = (m.left ?? TERM) - dt; if (m.left <= 0) { G.leave(m); return true; } }
  if (m.def.prints) { copierAI(G, m, dt); return true; }
  if (m.def.delegates) { managerAI(G, m, dt); return true; }
  if (m.state === 'flee') { fleeAI(G, m, dt); return true; }
  if (m.key === 'double') { doubleAI(G, m, dt); return true; }
  return false;
}

/** Everything near knows where you are now. The host keeps count for everyone, and tells whoever it was. */
export function stamp(G, p) {
  if (p !== G.p && p.seat === undefined) return; if (p.pid) return; // machines have no name to write down
  p.stamped = STAMP.time; ring(G, p.x, p.y, STAMP.reach * 0.5, '#ff5a5a', 0.5); sfx('stamp', undefined, 1, p); if (p === G.p) stamped(G); else G.wire?.('stamp', p.seat);
}
/** It was you. */
export function stamped(G) { G.p.stamped = STAMP.time; float(G, G.p.x, G.p.y, 'Noted', '#ff7a6a', 14); if (!G.warned.stamp) { G.warned.stamp = 1; G.message('You have been stamped. Everything near knows where you are for five seconds', '#ff9a8a'); } }

/** An Auditor's shot has hit you. It keeps what it takes until it dies or gets away. */
export function fined(G, m) {
  const h = G.hero, n = Math.floor(Math.min(h.credits * AUDIT.most, AUDIT.fine * (1 + m.lvl * 0.6))); if (n < 1) return;
  h.credits -= n; G.fines[m.id] = (G.fines[m.id] || 0) + n; float(G, G.p.x, G.p.y, `-${n}`, '#ffd76a', 13); sfx('till');
}
/** It is dead, so everybody gets their own back. */
export function refund(G, m) { const n = G.fines[m.id]; if (!n) return; delete G.fines[m.id]; G.hero.credits += n; G.message(`You got ${n.toLocaleString()} credits back from the Auditor`, '#ffd76a'); sfx('credits'); }
/** Off to the nearest way out, with whatever it has taken. */
function fleeAI(G, m, dt) {
  const L = G.level;
  if (!m.route) { const doors = L.objs.filter((o) => ['lift', 'up', 'down', 'sealed'].includes(o.type)).map((o) => ({ o, to: nearestFree(L, o.x, o.y + 1.1, 0.34, 2) })).filter((d) => d.to).sort((a, b) => dist(a.to, m) - dist(b.to, m)); for (const { to } of doors) { m.route = findPath(L, m.x, m.y, to.x, to.y, Math.min(m.r, 0.42)); if (m.route) break; } if (!m.route) { m.state = 'chase'; m.shots = -99; return; } }
  while (m.route.length && Math.hypot(m.route[0].x - m.x, m.route[0].y - m.y) < 0.35) m.route.shift();
  if (!m.route.length) { G.leave(m); return; }
  const v = m.speed * 1.15; m.stuck = walkTo(G, m, m.route[0].x, m.route[0].y, dt, v) < v * dt * 0.2 ? (m.stuck || 0) + dt : 0; if (m.stuck > 0.7) { m.route = null; m.stuck = 0; }
}
/** After a certain number of shots the audit is over. */
export function audited(G, m) { m.shots = (m.shots || 0) + 1; if (m.shots >= AUDIT.shots) { m.state = 'flee'; m.route = null; float(G, m.x, m.y - 0.5, 'Audit complete', '#ffd76a', 12); sfx('paper', undefined, 1, m); } }

/** Nobody hears or passes on anything through the wall of a hidden room. Once it is down, being seen is enough. */
const together = (L, a, b) => walled(L, a.x, a.y) === walled(L, b.x, b.y) || hasLOS(L, a.x, a.y, b.x, b.y);
/** Who a Manager can hand a hit to: staff close by, whoever they are, so long as they are not management. */
export const team = (G, m) => G.level.mons.filter((o) => o !== m && alive(o) && o.def.staff && !o.def.delegates && dist(o, m) < DELEGATE.reach && together(G.level, m, o)).sort((a, b) => dist(a, m) - dist(b, m)).slice(0, DELEGATE.most);
/** Keeps well away from you, and gets everyone else up. */
function managerAI(G, m, dt) {
  const L = G.level, t = pickTarget(G, m); if (!t) return; const d = dist(m, t), a = toward(m, t);
  if (m.cd <= 0) { m.cd = 2.5; let n = 0; for (const o of L.mons) if (calm(o) && o.def.staff && alive(o) && dist(o, m) < DELEGATE.reach && together(L, m, o)) { o.wake = true; n++; } if (n) { ring(G, m.x, m.y, DELEGATE.reach * 0.6, '#ffd0e0', 0.5); sfx('shout', undefined, 0.7, m); } }
  if (d < 6.5) { // backs off, sideways if there is a wall in the way
    if ((m.sideT = (m.sideT || 0) - dt) <= 0) { m.sideT = 0.5; let best = -1e9; for (let i = 0; i < 12; i++) { const g = i * 0.5236, x = m.x + Math.cos(g) * 1.3, y = m.y + Math.sin(g) * 1.3; if (!isFree(L, x, y, Math.min(m.r, 0.42)) || !hasLOS(L, m.x, m.y, x, y)) continue; const v = Math.hypot(x - t.x, y - t.y) - Math.abs(angleDiff(a + Math.PI, g)) * 0.15; if (v > best) { best = v; m.way = g; } } if (best < -1e8) m.way = null; }
    if (m.way !== null && m.way !== undefined) { walkTo(G, m, m.x + Math.cos(m.way), m.y + Math.sin(m.way), dt); return; }
  } else if (d > 10) { chase(G, m, t, dt); return; }
  look(m, a, dt);
}

/** Something has died. Any Copier close by takes an interest. */
export function noted(G, m) {
  if (m.def.boss || m.def.unique || m.def.prints || m.def.delegates || !m.def.speed) return;
  for (const c of unseen(G) ? [] : G.level.mons) if (c.def.prints && alive(c) && dist(c, m) < COPY.reach && together(G.level, m, c)) { c.last = { key: m.key, lvl: m.lvl }; if (calm(c)) { c.wake = true; c.cd = COPY.gap * 0.5; } }
}
function copierAI(G, m, dt) {
  const L = G.level;
  if (m.state === 'print') {
    m.t += dt; if (m.t < 1.1) return; m.state = 'chase'; m.cd = COPY.gap;
    let s = nearestFree(L, m.x + rng.range(-1, 1), m.y + 1 + rng.range(-0.3, 0.6), 0.34, 3); if (!s || !hasLOS(L, m.x, m.y, s.x, s.y)) s = nearestFree(L, m.x, m.y, 0.34); if (!s) return; // never on the far side of a wall
    const o = makeMonster(m.last.key, m.last.lvl, s.x, s.y); Object.assign(o, { state: 'chase', cd: 0.6, copy: true, from: m, vault: m.vault, noLoot: true, left: o.def.term ? TERM : undefined }); o.life *= COPY.life; o.maxLife *= COPY.life; o.dmgK *= COPY.dmg; o.xp *= 0.1; L.born.push(o);
    burst(G, s.x, s.y, '#f4f6f2', 14, { up: 90 }); return;
  }
  if (!m.last || m.cd > 0 || L.mons.filter((o) => o.from === m && alive(o)).length >= COPY.most || !G.crew.some((p) => dist(p, m) < 13)) return;
  m.state = 'print'; m.t = 0; sfx('printer', undefined, 1, m); flash(G, m.x, m.y, 1.2, '#8dffb0', 0.4);
}

/** Security has seen you. Office Hours end early. */
export function caught(G) { if (callTime(G)) G.shout('Security', '“Clocking you out.”', '#8fb0ff'); }

// ---------- The Replacement ----------

const WORN = ['weapon', 'offhand', 'chest', 'helm', 'gloves', 'belt', 'boots'];
/** Your two best skills that it can copy, or two that go with your weapon. */
export function bestTricks(h) {
  const known = Object.keys(h.skills || {}).filter((id) => Object.hasOwn(TRICKS, id) && h.skills[id] > 0).sort((a, b) => h.skills[b] - h.skills[a]), out = [];
  const weapon = h.equip?.weapon ? BASES[h.equip.weapon.base].type : 'fist'; for (const id of [...known, ...SPARE_TRICKS[weapon]]) if (out.length < 2 && !out.some((o) => TRICKS[o][0] === TRICKS[id][0])) out.push(id); return out;
}
/** Everything it takes from a player: their looks, their weapon and two of their skills. tricks: worked out by a teammate's own browser. */
export const kitOf = (h) => ({ name: h.name, cls: h.cls, weapon: h.equip?.weapon ? BASES[h.equip.weapon.base].type : 'fist', equip: Object.fromEntries(WORN.map((s) => [s, h.equip?.[s] ? { base: h.equip[s].base, rarity: h.equip[s].rarity, protocol: Boolean(h.equip[s].protocol) } : null])), tricks: (h.tricks?.length === 2 ? h.tricks : bestTricks(h)).slice(0, 2) });
const FAR = ['pistol', 'rifle', 'shotgun', 'focus'];
const roll = (m, k = 1) => rng.range(...m.def.dmg) * m.dmgK * k;

/** Fights the way you do: keeps its distance with a gun, closes in with a blade, and uses your own skills on you. Each one gives you time to move. */
function doubleAI(G, m, dt) {
  const t = pickTarget(G, m), K = m.kit; if (!t || !K) return; const L = G.level, a = toward(m, t), d = dist(m, t) - t.r, see = hasLOS(L, m.x, m.y, t.x, t.y), far = FAR.includes(K.weapon), mad = m.life / m.maxLife < 0.4 ? 1.35 : 1;
  m.special = (m.special ?? 2) - dt * mad; m.t += dt * mad; m.fast = Math.max(0, (m.fast || 0) - dt); m.ward = Math.max(0, (m.ward || 0) - dt);
  if (m.state === 'aim') { if (m.t < 0.45) { m.dir = a; look(m, a, dt, 10); } if (m.t > 0.75) { m.state = 'chase'; m.special = 3; m.cd = 0.5; cast(G, m, t); } return; }
  if (m.state === 'slam') { if (m.t > 0.85) { const [, e, c] = TRICKS[m.trick]; ring(G, m.x, m.y, 2.8, c, 0.4, { thick: true }); burst(G, m.x, m.y, c, 26, { speed: 7, up: 90, glow: true }); blastPlayers(G, m.x, m.y, 2.8, { [e]: roll(m, 1.3) }, m); quake(G, 7); sfx(e === 'cryo' ? 'ice' : e === 'volt' ? 'volt' : 'slam', undefined, 1, m); m.state = 'chase'; m.special = 3; m.cd = 0.6; } return; }
  if (m.state === 'rush') { m.face = m.dir; const v = 13 * dt, moved = moveBody(L, m, Math.cos(m.dir) * v, Math.sin(m.dir) * v); m.walk += moved * 2; smoke(G, m.x, m.y, 1, '#8a8f94'); if (!m.hitRush && dist(m, t) < m.r + t.r + 0.35) { m.hitRush = true; hurtTarget(G, t, { [TRICKS[m.trick][1]]: roll(m, 1.4) }, m, { rush: true }); quake(G, 5); } if (moved < v * 0.3 || m.t > 0.55) { m.state = 'chase'; m.special = 3; m.cd = 0.5; } return; }
  if (m.state === 'wind') {
    look(m, a, dt, 5); if (m.t < m.def.wind) return; m.state = 'chase'; m.cd = m.def.cd / mad;
    if (far) { const shots = K.weapon === 'shotgun' ? 4 : 1, e = K.weapon === 'focus' ? 'volt' : 'phys'; for (let i = 0; i < shots; i++) shoot(G, { x: m.x + Math.cos(a) * 0.4, y: m.y + Math.sin(a) * 0.4, dir: a + (i - (shots - 1) / 2) * 0.14, speed: 10, range: 10, team: 'm', dmg: { [e]: roll(m, shots > 1 ? 0.45 : 0.9) }, look: e === 'volt' ? 'bolt' : 'bullet', color: e === 'volt' ? '#c9a2ff' : '#ffd070', r: 0.18, src: m }); sfx(`shot_${K.weapon}`, 1, 1, m); } else { swing(G, m.x, m.y, m.face, m.def.range + 0.6, '#dfe9ff', 0.2); sfx('swing', 0.9, 1, m); if (d < m.def.range + 0.35) hurtTarget(G, t, { phys: roll(m) }, m); }
    return;
  }
  look(m, a, dt, 7); const k = dt * (m.fast > 0 ? 1.5 : 1);
  if (m.special <= 0 && see) { m.trick = K.tricks[(m.turn = (m.turn || 0) + 1) % K.tricks.length]; if (begin(G, m, t, d, a)) return; }
  if (far ? d < 7.5 && clearShot(L, m.x, m.y, t.x, t.y) : d < m.def.range) { if (m.cd <= 0) { m.state = 'wind'; m.t = 0; return; } if (far && d < 3.4) walkTo(G, m, m.x * 2 - t.x, m.y * 2 - t.y, k); return; }
  chase(G, m, t, k);
}
/** Starts one of your skills. True if it has to stand still for it. */
function begin(G, m, t, d, a) {
  const [kind, , color] = TRICKS[m.trick]; m.t = 0; m.special = 1.2;
  if (kind === 'slam') { if (d > 3) return false; m.state = 'slam'; area(G, { x: m.x, y: m.y, r: 2.8, t: 0.85, marker: true, color, team: 'm' }); return true; }
  if (kind === 'dash') { if (d > 8) return false; m.state = 'aim'; m.dir = a; sfx('charge_up', undefined, 1, m); return true; }
  if (kind === 'haste') { m.fast = 5; m.special = 7; flash(G, m.x, m.y, 1.4, color); ring(G, m.x, m.y, 1.2, color, 0.4); sfx('stim', undefined, 1, m); return false; }
  if (kind === 'shield') { m.ward = 4; m.special = 9; ring(G, m.x, m.y, 1.3, color, 0.5, { thick: true, as: 'tell' }); sfx('ice', undefined, 1, m); return false; }
  if (kind === 'blink') { for (let i = 0; i < 12; i++) { const g = rng.range(0, 6.28), x = t.x + Math.cos(g) * 3.2, y = t.y + Math.sin(g) * 3.2; if (!isFree(G.level, x, y, 0.36) || !hasLOS(G.level, x, y, t.x, t.y)) continue; for (const q of [m, { x, y }]) { burst(G, q.x, q.y, color, 12, { glow: true }); flash(G, q.x, q.y, 1.2, color); } sfx('blink', undefined, 1, m); Object.assign(m, { x, y, special: 4, cd: Math.max(m.cd, 0.55) }); break; } return false; }
  m.state = 'aim'; m.dir = a; if (kind === 'beam') beam(G, m.x, m.y, m.x + Math.cos(a) * 9, m.y + Math.sin(a) * 9, '#ff5a5a', 0.45, { jag: 0, w: 0.8 }); return true;
}
function cast(G, m, t) {
  const [kind, e, color] = TRICKS[m.trick], from = { x: m.x + Math.cos(m.dir) * 0.45, y: m.y + Math.sin(m.dir) * 0.45 }, L = G.level, look = { phys: 'bullet', heat: 'fire', cryo: 'ice', volt: 'spark' }[e] || 'bolt', name = { heat: 'fire', cryo: 'ice', volt: 'volt' }[e] || 'shot_rifle';
  if (kind === 'dash') { m.state = 'rush'; m.t = 0; m.hitRush = false; sfx('charge', undefined, 1, m); } else if (kind === 'volley') { for (let i = -2; i <= 2; i++) shoot(G, { ...from, dir: m.dir + i * 0.16, speed: 9, range: 10, team: 'm', dmg: { [e]: roll(m, 0.7) }, look, color, r: 0.2, src: m }); sfx(name, 0.8, 1, m); } else if (kind === 'spray') { for (let i = 0; i < 9; i++) shoot(G, { ...from, dir: m.dir + rng.range(-0.6, 0.6), speed: rng.range(5, 7), range: 9, team: 'm', dmg: { [e]: roll(m, 0.5) }, look, color, r: 0.18, erratic: true, src: m }); sfx(name, 0.6, 1, m); } else if (kind === 'bomb') {
    const { x, y } = t, r = 2; lob(G, { ...from, x1: x, y1: y, color, land() {} }); area(G, { x, y, r, t: 0.8, marker: true, color, team: 'm' }); sfx('throw', undefined, 1, m); const dmg = { [e]: roll(m, 1.4) };
    G.after(0.8, () => { flash(G, x, y, 2.8, color, 0.3); ring(G, x, y, r, color, 0.35, { thick: true }); smoke(G, x, y, 4); sfx('explode', 0.7, 1, { x, y }); blastPlayers(G, x, y, r, dmg, m); });
  } else if (kind === 'beam') {
    const c = Math.cos(m.dir), s = Math.sin(m.dir); let len = 11; for (let d = 0.4; d < 11; d += 0.2) if (!hasLOS(L, m.x, m.y, m.x + c * d, m.y + s * d)) { len = d; break; }
    beam(G, from.x, from.y, m.x + c * len, m.y + s * len, color, 0.3, { jag: e === 'volt' ? 8 : 0, w: 5 }); sfx(e === 'volt' ? 'volt' : 'rail', undefined, 1, m);
    for (const p of G.crew) { const dx = p.x - m.x, dy = p.y - m.y, along = dx * c + dy * s; if (along > 0 && along < len && Math.abs(dy * c - dx * s) < p.r + 0.4) hurtTarget(G, p, { [e]: roll(m, 1.4) }, m, { area: true }); }
  }
}

// ---------- The Board ----------

/** The members still in the room. */
const seats = (L) => L.mons.filter((o) => o.def.seat && alive(o) && !calm(o));
/** One member's turn. Each has a power of its own, and any that belonged to someone who is dead. */
export function boardAI(G, m, dt, real = dt) {
  const L = G.level, all = seats(L); if (all[0] === m) meeting(G, all, real);
  const t = pickTarget(G, m); if (!t) return;
  const a = toward(m, t), d = dist(m, t) - t.r, see = hasLOS(L, m.x, m.y, t.x, t.y), alone = all.length === 1, mad = alone ? 1.3 : 1, gaps = m.gaps ||= { gavel: rng.range(1.5, 3), shield: rng.range(4, 7), temps: rng.range(5, 8) };
  m.phase = 3 - all.length; m.t += dt * mad; for (const k in gaps) gaps[k] -= dt * mad; m.ward = Math.max(0, (m.ward || 0) - dt);
  if (m.state === 'slam') { // the gavel comes down, here or where you were
    if (m.t < 0.95) return; const { x, y, r } = m.aim; ring(G, x, y, r, '#ffcf6a', 0.4, { thick: true }); burst(G, x, y, '#8a6a4a', 30, { speed: 7, up: 120 }); smoke(G, x, y, 7, '#6b6154'); blastPlayers(G, x, y, r, { phys: roll(m, 1.3) }, m); quake(G, 11); G.rumble?.(1, 1, 260); sfx('gavel', undefined, 1, m.aim); m.state = 'chase'; m.cd = Math.max(m.cd, 0.6); return;
  }
  if (m.state === 'call') { if (m.t > 0.8) { m.state = 'chase'; m.cd = 0.5; temps(G, m); } return; }
  if (m.state === 'wind') {
    look(m, a, dt, m.def.ranged ? 6 : 3); if (m.t < m.def.wind) return; m.state = 'chase'; m.cd = m.def.cd / mad;
    if (m.def.ranged) { const n = m.key === 'secretary' ? 3 : 1; for (let i = 0; i < n; i++) shoot(G, { x: m.x + Math.cos(a) * 0.6, y: m.y + Math.sin(a) * 0.6, dir: a + (i - (n - 1) / 2) * 0.24, speed: 7.5, range: 10, team: 'm', dmg: { phys: roll(m, n > 1 ? 0.6 : 1) }, look: n > 1 ? 'memo' : 'bullet', color: n > 1 ? '#f4f0e0' : '#ffd76a', r: n > 1 ? 0.2 : 0.26, src: m }); sfx(n > 1 ? 'paper' : 'till', undefined, 1, m); } else { swing(G, m.x, m.y, m.face, m.def.range + 0.9, '#ffcf8a', 0.22, 2.4); sfx('swing', 1, 1, m); if (d < m.def.range + 0.5 && Math.abs(angleDiff(m.face, a)) < 1.2) hurtTarget(G, t, hitDmg(m), m); }
    return;
  }
  look(m, a, dt); const can = (k) => m.def.seat === k || !all.some((o) => o.def.seat === k);
  if (see && can('gavel') && gaps.gavel <= 0 && d < 10) { gaps.gavel = POWERS.gavel.gap; const close = d < 3; m.aim = close ? { x: m.x, y: m.y, r: POWERS.gavel.reach } : { x: t.x, y: t.y, r: POWERS.gavel.far }; m.state = 'slam'; m.t = 0; area(G, { ...m.aim, t: 0.95 / mad, marker: true, color: '#ff4a2a', team: 'm' }); return; }
  if (can('shield') && gaps.shield <= 0) { gaps.shield = POWERS.shield.gap; const weak = [...all].sort((p, q) => p.life / p.maxLife - q.life / q.maxLife)[0]; weak.ward = POWERS.shield.time; beam(G, m.x, m.y, weak.x, weak.y, '#ffe27a', 0.5, { jag: 0, w: 3 }); ring(G, weak.x, weak.y, 1.6, '#ffe27a', 0.6, { thick: true, as: 'tell' }); sfx('till', undefined, 1, m); }
  if (can('temps') && gaps.temps <= 0) { gaps.temps = POWERS.temps.gap; m.state = 'call'; m.t = 0; G.shout(null, '“Send in the Temps.”', '#d8b0ff'); sfx('paper', undefined, 1, m); return; }
  if (d < m.def.range && (!m.def.ranged || clearShot(L, m.x, m.y, t.x, t.y))) { if (m.cd <= 0) { m.state = 'wind'; m.t = 0; } else if (m.def.ranged && d < 3.2) walkTo(G, m, m.x * 2 - t.x, m.y * 2 - t.y, dt); return; }
  chase(G, m, t, dt * mad);
}
function temps(G, m) {
  const L = G.level, room = POWERS.temps.most - L.mons.filter((o) => o.key === 'temp' && o.noLoot && alive(o)).length;
  for (let i = Math.min(room, help({ phase: 0, crowd: m.crowd }, 4)); i > 0; i--) { let s = null; for (let n = 0; n < 5 && !s; n++) { s = nearestFree(L, m.x + rng.range(-6, 6), m.y + rng.range(-4, 6), 0.3); if (s && !hasLOS(L, m.x, m.y, s.x, s.y)) s = null; } if (!s) continue; const o = makeMonster('temp', m.lvl - 1, s.x, s.y); Object.assign(o, { state: 'chase', noLoot: true, left: TERM }); o.xp *= 0.4; L.born.push(o); smoke(G, s.x, s.y, 3, '#cfd6dc'); }
}
/** The meeting itself: it stops the clock, and every so often there is a vote. */
function meeting(G, all, dt) {
  const L = G.level, B = L.board ||= { t: VOTE.every * 0.45, next: null, n: rng.int(0, 2) }; if (!L.held) setClock(G, Math.min(Math.max(0, working(L) ? L.clock : 0), HOURS.open - HOURS.bell - 1), true);
  if (L.motion && L.motion.k !== 'dark' && L.motion.t <= 0) L.motion = null; if (L.motion?.k === 'dark' && L.motion.t <= 0) { L.motion = null; setClock(G, 5, true); }
  if (!G.crew.length) return; B.t -= dt;
  if (!B.next && B.t <= VOTE.notice) { // never the same twice running, and no sharing out what is even already
    const share = all.map((o) => o.life / o.maxLife), even = all.length < 2 || Math.max(...share) - Math.min(...share) < 0.12, order = Object.keys(MOTIONS); do B.n = (B.n + 1) % order.length; while (order[B.n] === 'level' && even);
    B.next = order[B.n]; const M = MOTIONS[B.next]; G.shout(`Motion: ${M.name}`, `“${M.say}. All in favour?”`, M.color); sfx('gavel', undefined, 1, all[0]); G.wire?.('motion', B.next, 0);
  }
  if (B.t > 0 || !B.next) return; const k = B.next; B.next = null; B.t = VOTE.every; pass(G, k, VOTE.last); G.wire?.('motion', k, VOTE.last);
  if (k === 'dark') setClock(G, HOURS.open, true);
  if (k === 'level') { const v = all.reduce((s, o) => s + o.life / o.maxLife, 0) / all.length; for (const o of all) { o.life = o.maxLife * v; for (const q of all) if (q.id > o.id) beam(G, o.x, o.y, q.x, q.y, '#c98bff', 0.7, { w: 3 }); } }
}
/** A motion applies from now. Everyone's own browser sees to whether they are standing still. */
export function pass(G, k, t) { G.level.motion = { k, t }; G.p.idle = 0; if (G.auth) sfx('gavel'); }
export function tickMotion(G, dt) {
  const M = G.level.motion, { p } = G; if (!M) return; M.t -= dt; if (M.t <= 0 && !G.auth) { G.level.motion = null; return; } if (M.k !== 'still' || M.t <= 0 || p.dead) return;
  p.idle = p.moving || p.dash ? 0 : (p.idle || 0) + dt; if (p.idle < VOTE.idle) return; p.idle = VOTE.idle - 0.6;
  float(G, p.x, p.y, 'Look busy!', '#ffb45a', 13); hurtPlayer(G, { phys: 1e7 }, { name: 'the Board', lvl: G.level.mlvl, def: {}, slow: 0, hazard: true }, { area: true, cap: VOTE.hurt });
}
/** What is in force and what to do about it, for the list under the map: { name, say, bad }. Null if nothing is. */
export const motionLine = (L) => (L.motion?.t > 0 ? { name: MOTIONS[L.motion.k].name, bad: true, say: `${MOTIONS[L.motion.k].tip}, for ${Math.ceil(L.motion.t)} s` } : null);
/** The last of them is dead, and the clock starts again. */
export function adjourn(G) { const L = G.level; L.motion = null; if (L.held) setClock(G, 0); }
