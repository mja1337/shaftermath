// The player's body: orders, walking, and the timing of attacks and skills.
import { recharge, setupTime } from '../data/classes.js';
import { EFFECT } from './skills.js';
import { V } from '../data/forms.js';
import { arrive, cover, fly, rush } from './forms.js';
import { again, onSpend, onTheHouse } from './knacks.js';
import { hurry } from './spree.js';
import { findPath, moveBody, nearestFree, isFree, hasLOS, clearShot } from './path.js';
import { weaponHit, hurtMonster, foesIn, alive, hitProps, cloud } from './combat.js';
import { loudness } from './senses.js';
import { wetAt, splash, WADE } from './water.js';
import { burst, chips, flash, float, ring, smoke } from './fx.js';
import { sfx } from '../core/audio.js';
import { FIX, REACH } from './traps.js';
import { onShift, quicker, through, tickHewer } from './hewer.js';
import { standing } from './seam.js';
import { BRACE } from '../data/hewer.js';
import { clamp, dist, angleDiff, lerp } from '../core/util.js';

export const makePlayer = () => ({ x: 0, y: 0, r: 0.3, life: 1, energy: 1, face: 0.8, walk: 0, gait: 0, moving: false, act: null, intent: null, path: null, buffs: [], cds: {}, lamp: true, glow: 1, lit: 0, shown: 0, barrier: 0, barrierMax: 1, barrierT: 0, dash: null, hurt: 0, dead: false, safe: 0, stimT: 0, cellT: 0, chill: 0 });

const useReach = (G, sk, target) => {
  const w = G.S.weapon;
  if (sk.id === 'attack') return w.range + (target?.r || 0) + (w.melee ? 0 : -0.5);
  return sk.aim === 'melee' ? (sk.far || w.range) + (target?.r || 0) : Infinity;
};

/** The same for a piece of the wall itself, or a stone that fills its tile: up to its near side. */
const beside = (G, t) => { const { p } = G, k = Math.max(0, 1 - 0.75 / Math.max(0.01, dist(p, t))); return hasLOS(G.level, p.x, p.y, p.x + (t.x - p.x) * k, p.y + (t.y - p.y) * k); };
/** True if nothing is in the way of hitting the target from here. Scenery stops shots, but not blades and lightning. */
const open = (G, sk, t) => (!t.def && (t.type === 'crack' || t.f) ? beside(G, t) : (G.S.weapon.ranged && sk.id === 'attack' ? clearShot : hasLOS)(G.level, G.p.x, G.p.y, t.x, t.y, t));

/** Whether there is anything left of it to hit. A crate is gone when it breaks, a cracked wall leaves rubble, and fallen stones slump. */
export const stands = (o) => !o.gone && o.type !== 'rubble' && !(o.f && !standing(o));

/** Starts the skill in a bar slot. Returns 'ok', 'walk' (closing in first) or null. */
export function tryUse(G, slot, aim) {
  const { p, S, hero } = G, id = hero.slots[slot];
  if (!id || p.act || p.dash || p.dead) return null;
  const sk = S.sk(id), f = S.form(id), l = id === 'attack' ? 1 : S.skill(id), target = aim.target && (aim.target.def ? alive(aim.target) : stands(aim.target)) ? aim.target : null;
  if (!l || G.level.town) return null;
  if (sk.needs === 'gun' && !S.weapon.gun) return G.warn(`${sk.name} needs a gun`);
  if (sk.needs === 'melee' && !S.weapon.melee) return G.warn(`${sk.name} needs a melee weapon`);
  if (p.cds[id] > 0) return null; if (id === 'bringdown' && G.level.arena) return G.warn('There is no roof to bring down in here');
  const back = id === 'blink' && f === 2 && p.mark, cost = back ? 0 : sk.cost(l); if (back && !back.free) return null; // Return Ticket: let go first
  if (p.energy < cost) return G.warn('Not enough energy');
  if (target) {
    const reach = useReach(G, sk, target);
    if (reach < Infinity && (dist(p, target) > reach || !open(G, sk, target))) { p.intent = { type: 'use', slot, target }; return 'walk'; }
  }
  let x = target ? target.x : aim.x, y = target ? target.y : aim.y;
  const dir = Math.hypot(x - p.x, y - p.y) < 0.05 ? p.face : Math.atan2(y - p.y, x - p.x);
  if (sk.aim === 'point') {
    // Out of range means at full range in that direction, stopping short of rock.
    let d = Math.min(sk.range || 8, Math.hypot(x - p.x, y - p.y));
    if (id !== 'blink' && id !== 'charge' && id !== 'shoulder') while (d > 0.5 && !hasLOS(G.level, p.x, p.y, p.x + Math.cos(dir) * d, p.y + Math.sin(dir) * d)) d -= 0.25;
    x = p.x + Math.cos(dir) * d; y = p.y + Math.sin(dir) * d;
  }
  const swings = sk.weaponSpeed && S.weapon.melee ? quicker(p) : 1, dur = id === 'brace' ? (f === 2 ? V.picks.window : BRACE.window) : sk.weaponSpeed ? 1 / (S.weapon.speed * swings * (id === 'burst' && f === 2 ? rush(G) : 1)) : setupTime(sk, S) || sk.time / S.castMult, pay = () => { if (!cost || !onTheHouse(G)) { p.energy -= cost; if (cost) onSpend(G, cost); } if (sk.cd) p.cds[id] = recharge(sk, S) * (id === 'brace' && G.level.arena ? BRACE.duel : 1); };
  if (sk.aim !== 'self') p.face = dir;
  if (sk.setup) sfx('ratchet'); else pay(); // a machine is paid for once it stands
  p.path = null; if (id === 'brace' && f === 2) cover(G);
  if (p.intent && p.intent.type !== 'use') p.intent = null;
  const act = p.act = { id, slot, charge: sk.hold ? sk.hold / S.castMult : 0, k: 0, set: sk.setup ? { ...(nearestFree(G.level, x, y, 0.3) || { x, y }) } : null, t: 0, dur, fireAt: sk.setup ? dur - 0.02 : dur * (sk.weaponSpeed && S.weapon.ranged ? 0.15 : 0.38), look: id === 'attack' || sk.weaponSpeed || sk.needs ? (S.weapon.melee ? 'swing' : 'shoot') : 'cast', fire: () => { // aimed again from where you are now, because you may have moved since pressing
    if (sk.setup) { if (p.energy < cost) return G.warn('Not enough energy'); pay(); }
    if (act.aim) { x = act.aim.x; y = act.aim.y; } if (act.k > 0) { act.k = Math.min(act.k, p.energy / Math.max(1, cost * V.held.cost)); p.energy -= act.k * cost * V.held.cost; }
    const now = act.aim ? p.face : Math.hypot(x - p.x, y - p.y) > 1 ? Math.atan2(y - p.y, x - p.x) : dir; const go = () => EFFECT[id](G, { l, S: G.S, b: G.S.boost(id), p, x, y, dir: now, target, f, sk, slot, k: act.k }); go(); again(G, id, go); G.noise(loudness(id, G.S), p);
  } };
  return 'ok';
}

const standNear = (L, p, o) => {
  let best = null, bd = Infinity;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * 6.283, x = o.x + Math.cos(a) * 1.05, y = o.y + Math.sin(a) * 1.05, d = Math.hypot(x - p.x, y - p.y);
    if (d < bd && isFree(L, x, y, 0.3)) { bd = d; best = { x, y }; }
  }
  return best || nearestFree(L, o.x, o.y, 0.3, 3);
};

/** Walking speed right now. Cold takes a third off it, and water a quarter, unless you are on a Double Shift. */
export const pace = (G) => G.S.moveSpeed * (1 + hurry(G) / 100) * (onShift(G.p) ? 1 : (G.p.chill > 0 ? 0.65 : 1) * (!G.S.wade && wetAt(G.level, G.p.x, G.p.y) ? WADE.slow : 1));

function follow(G, dt, gx, gy, repath) {
  const p = G.p;
  p.repath = (p.repath || 0) - dt;
  if (!p.path || (repath && p.repath <= 0) || Math.hypot(p.gx - gx, p.gy - gy) > 0.4) {
    if (p.path && p.repath > 0 && !repath) { /* keep walking until the short timer runs out */ } else {
      const to = nearestFree(G.level, gx, gy, 0.3);
      p.path = to ? findPath(G.level, p.x, p.y, to.x, to.y, 0.29) : null; p.gx = gx; p.gy = gy; p.repath = 0.2;
      if (!p.path) return false;
    }
  }
  while (p.path.length && Math.hypot(p.path[0].x - p.x, p.path[0].y - p.y) < 0.12) p.path.shift();
  if (!p.path.length) { p.path = null; return false; }
  const n = p.path[0], dx = n.x - p.x, dy = n.y - p.y, d = Math.hypot(dx, dy), step = Math.min(d, pace(G) * dt);
  return walk(G, dt, dx / d, dy / d, step);
}
function walk(G, dt, dx, dy, step) {
  const p = G.p;
  p.face += angleDiff(p.face, Math.atan2(dy, dx)) * Math.min(1, dt * 14);
  const moved = moveBody(G.level, p, dx * step, dy * step);
  p.walk += moved * 3.4; p.gait = 0; p.moving = true; splash(G, moved);
  p.block = moved < step * 0.1 ? (p.block || 0) + dt : 0;
  if (p.block > 0.4) { p.block = 0; p.path = null; return false; }
  return true;
}

/** How fast you can move in the middle of an attack, as a share of walking speed. Slow enough that skitters and stalkers still catch you. */
export const BRACED = { shoot: 0.45, cast: 0.45, swing: 0.3 };
/** At the edge of a trap, on the side you are coming from. */
function besideTrap(L, p, o) { const a = Math.atan2(p.y - o.y, p.x - o.x), d = o.r + REACH * 0.6; return nearestFree(L, o.x + Math.cos(a) * d, o.y + Math.sin(a) * d, p.r); }
/** Moving while attacking, with the keys or the stick: slower, and still facing the target. gait turns the legs towards where you are going. */
function shuffle(G, move, dt) {
  const p = G.p, m = move ? Math.min(1, Math.hypot(move.x, move.y)) : 0; if (m <= 0.01 || !p.act) return;
  const a = Math.atan2(move.y, move.x), rel = angleDiff(p.face, a), back = Math.abs(rel) > 1.8, gait = back ? rel - Math.sign(rel) * Math.PI : rel;
  const step = pace(G) * (p.act.look === 'swing' && onShift(p) ? 1 : BRACED[p.act.look]) * dt * clamp(m * 1.15, 0.35, 1), moved = moveBody(G.level, p, Math.cos(a) * step, Math.sin(a) * step);
  p.gait = back === p.back ? lerp(p.gait, gait, Math.min(1, dt * 14)) : gait; p.back = back;
  splash(G, moved); p.walk += moved * 3.4 * (back ? -1 : 1); p.moving = moved > step * 0.1; p.path = null;
}

/** @param ctl { move: {x, y} | null, order, held: bool[6], aim: {x, y, target} } */
export function updatePlayer(G, ctl, dt) {
  const { p, S } = G;
  p.moving = false; p.hurt = Math.max(0, p.hurt - dt); p.safe = Math.max(0, p.safe - dt); p.chill = Math.max(0, p.chill - dt); tickHewer(G, dt);
  if (p.dead) return;
  p.life = Math.min(S.maxLife, p.life + S.lifeRegen * dt * (G.level.town ? 8 : 1));
  p.energy = Math.min(S.maxEnergy, p.energy + S.energyRegen * dt * (G.level.town ? 5 : 1));
  if (p.stimT > 0) { p.stimT -= dt; p.life = Math.min(S.maxLife, p.life + p.stimRate * dt); }
  if (p.cellT > 0) { p.cellT -= dt; p.energy = Math.min(S.maxEnergy, p.energy + p.cellRate * dt); }
  if (p.barrier > 0 && (p.barrierT -= dt) <= 0) p.barrier = 0;
  for (const k in p.cds) if (p.cds[k] > 0) p.cds[k] = G.S.ready ? 0 : p.cds[k] - dt;
  let expired = false;
  for (const b of p.buffs) if ((b.t -= dt) <= 0) expired = true;
  if (expired) { p.buffs = p.buffs.filter((b) => b.t > 0); G.refresh(); }

  if (p.reel) { // on the end of a chain: the Safety Officer's, or your own in something that would not budge
    const q = p.reel; if (q.m) { q.x = q.m.x; q.y = q.m.y; } const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy), step = Math.min(d, 12 * dt); q.t -= dt; Object.assign(p, { act: null, dash: null, path: null, intent: null });
    if (d < (q.gap || 1.5) || q.t <= 0 || moveBody(G.level, p, (dx / d) * step, (dy / d) * step) < step * 0.3) { p.reel = null; if (q.zip) arrive(G); } return;
  }
  if (p.dash?.leap) { fly(G, dt); return; } if (p.dash?.ram) { through(G, dt); return; }
  if (p.dash) {
    const d = p.dash; d.t -= dt;
    const want = Math.hypot(d.vx, d.vy) * dt, moved = moveBody(G.level, p, d.vx * dt, d.vy * dt);
    smoke(G, p.x, p.y, 1, '#c87a3c'); burst(G, p.x, p.y, '#ff9a4c', 2, { glow: true, speed: 1.5, as: 'thrust', to: Math.atan2(-d.vy, -d.vx) });
    const n = Math.hypot(d.vx, d.vy); if (d.trail !== undefined && (d.trail += moved) >= V.burn.gap) { d.trail = 0; cloud(G, p.x, p.y, V.burn.r, ((S.weapon.min + S.weapon.max) / 2) * S.weapon.pellets * d.k * V.burn.share, V.burn.t, 'heat'); }
    for (const m of foesIn(G, p.x, p.y, 0.8)) if (!d.hit.has(m)) { d.hit.add(m); hurtMonster(G, m, weaponHit(S, d.k), { src: 'player', weapon: true, stun: 0.4, knock: { x: d.vx / n, y: d.vy / n, d: 1 } }); G.shake = Math.max(G.shake, 4); }
    hitProps(G, p.x, p.y, 0.5, 0);
    if (moved < want * 0.3) hitProps(G, p.x + (d.vx / n) * 0.6, p.y + (d.vy / n) * 0.6, 0.5, 3); // ran into something solid
    if (d.t <= 0 || moved < want * 0.3) p.dash = null;
    return;
  }
  if (ctl.order !== undefined) { p.intent = ctl.order; if (!ctl.keepPath) p.path = null; }
  if (p.act?.fix) { // bent over a trap. Walking off, clicking elsewhere or attacking puts a stop to it
    const a = p.act, o = a.fix; if (o.off || !G.level.traps.includes(o) || dist(p, o) > o.r + REACH + 0.7 || ctl.order || (a.t > 0.35 && (ctl.move || ctl.held.some(Boolean)))) p.act = null;
    else { p.face = Math.atan2(o.y - p.y, o.x - p.x); if (Math.floor(a.t * 8) !== Math.floor((a.t + dt) * 8) && a.t < FIX) burst(G, o.x + (p.x - o.x) * 0.45, o.y + (p.y - o.y) * 0.45, '#ffd27a', 3, { glow: true, speed: 1.4 }); }
  }
  if (p.act?.set) { // putting a machine together. Walking off or doing something else puts a stop to it, and costs nothing. Keys that were already down get a moment to come up
    const a = p.act, busy = ctl.move || ctl.held.some((on, i) => on && i !== a.slot); if (!busy) a.still = true; if (ctl.order || (busy && (a.still || a.t > 0.6))) { p.act = null; float(G, p.x, p.y, 'Stopped', '#cfd8df', 12); }
    else { p.face = Math.atan2(a.set.y - p.y, a.set.x - p.x); if (Math.floor(a.t * 7) !== Math.floor((a.t + dt) * 7)) burst(G, a.set.x, a.set.y, '#ffd27a', 4, { glow: true, z: 4 + 18 * (a.t / a.dur), speed: 1.8 }); if (Math.floor(a.t / 0.62) !== Math.floor((a.t + dt) / 0.62) && a.t + 0.4 < a.dur) sfx('ratchet'); }
  }
  if (p.mark && !ctl.held[p.mark.slot]) p.mark.free = true;
  if (p.act?.charge && !p.act.fired && p.act.t + dt >= p.act.fireAt && p.act.k < 1 && ctl.held[p.act.slot]) { // held back while it grows, and aimed until you let go
    const a = p.act, { aim } = ctl; if (Math.hypot(aim.x - p.x, aim.y - p.y) > 0.3) { p.face = Math.atan2(aim.y - p.y, aim.x - p.x); a.aim = { x: aim.x, y: aim.y }; } a.k = Math.min(1, a.k + dt / a.charge); if ((a.beat = (a.beat || 0) - dt) <= 0) { a.beat = 0.09; const x = p.x + Math.cos(p.face) * 0.5, y = p.y + Math.sin(p.face) * 0.5; flash(G, x, y, 0.35 + a.k * 0.9, '#ff8a3c', 0.14); burst(G, x, y, '#ffb060', 1 + Math.round(a.k * 2), { glow: true, speed: 0.8 + a.k, z: 20, life: 0.3 }); } if (a.k >= 1) { ring(G, p.x, p.y, 0.7, '#ffd060', 0.25); sfx('charge_up', 0.5, 1.5, p); } shuffle(G, ctl.move, dt); return;
  }
  if (p.act) {
    const a = p.act; a.t += dt;
    if (!a.fired && a.t >= a.fireAt) { a.fired = true; a.fire(); if (p.act !== a) return; } // your own blast can put you down
    if (a.t >= a.dur) p.act = null; else { if (!a.fix && !a.set) shuffle(G, ctl.move, dt); return; }
  }
  if (p.swap) G.swapWeapons();
  for (let i = 5; i >= 0; i--) if (ctl.held[i]) { const r = tryUse(G, i, ctl.aim); if (r === 'ok') { shuffle(G, ctl.move, dt); return; } if (r === 'walk') break; }

  if (ctl.move) {
    p.intent = null; p.path = null;
    const m = Math.min(1, Math.hypot(ctl.move.x, ctl.move.y));
    if (m > 0.01) walk(G, dt, ctl.move.x / Math.hypot(ctl.move.x, ctl.move.y), ctl.move.y / Math.hypot(ctl.move.x, ctl.move.y), pace(G) * dt * clamp(m * 1.15, 0.35, 1));
    return;
  }
  const it = p.intent;
  if (!it) return;
  if (it.type === 'move') { if (!follow(G, dt, it.x, it.y, false)) p.intent = null; }
  else if (it.type === 'use') {
    const t = it.target;
    if (t.def ? !alive(t) : !stands(t)) { p.intent = null; return; }
    const sk = S.sk(G.hero.slots[it.slot] || 'attack'), reach = useReach(G, sk, t);
    if (dist(p, t) <= reach && open(G, sk, t)) { p.path = null; p.intent = null; tryUse(G, it.slot, { x: t.x, y: t.y, target: t }); }
    else if (!follow(G, dt, t.x, t.y, true)) p.intent = null;
  } else if (it.type === 'pick') {
    if (it.g.gone) { p.intent = null; return; }
    if (dist(p, it.g) < 0.9) { p.intent = null; p.path = null; G.pickUp(it.g); } else if (!follow(G, dt, it.g.x, it.g.y, false)) { p.intent = null; if (dist(p, it.g) < 1.6) G.pickUp(it.g); }
  } else if (it.type === 'talk') {
    const o = it.o;
    if (o.gone) { p.intent = null; return; }
    if (dist(p, o) < (o.type ? 1.5 + (o.r > 0.6 ? 0.3 : 0) : o.r + REACH)) { p.intent = null; p.path = null; p.face = Math.atan2(o.y - p.y, o.x - p.x); G.interact(o); return; }
    it.to ||= o.type ? standNear(G.level, p, o) : besideTrap(G.level, p, o);
    if (!it.to || !follow(G, dt, it.to.x, it.to.y, false)) p.intent = null;
  }
}
