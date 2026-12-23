// The player's body: orders, walking, and the timing of attacks and skills.
import { SKILLS } from '../data/classes.js';
import { EFFECT } from './skills.js';
import { findPath, moveBody, nearestFree, isFree, hasLOS, clearShot } from './path.js';
import { weaponHit, hurtMonster, foesIn, alive, hitProps } from './combat.js';
import { burst, smoke } from './fx.js';
import { clamp, dist, angleDiff } from '../core/util.js';

export const makePlayer = () => ({ x: 0, y: 0, r: 0.3, life: 1, energy: 1, face: 0.8, walk: 0, moving: false, act: null, intent: null, path: null, buffs: [], cds: {}, barrier: 0, barrierMax: 1, barrierT: 0, dash: null, hurt: 0, dead: false, safe: 0, stimT: 0, cellT: 0, chill: 0 });

const useReach = (G, sk, target) => {
  const w = G.S.weapon;
  if (sk.id === 'attack') return w.range + (target?.r || 0) + (w.melee ? 0 : -0.5);
  return sk.aim === 'melee' ? w.range + (target?.r || 0) : Infinity;
};

/** True if nothing is in the way of hitting the target from here. Scenery stops shots, but not blades and lightning. */
const open = (G, sk, t) => (G.S.weapon.ranged && sk.id === 'attack' ? clearShot : hasLOS)(G.level, G.p.x, G.p.y, t.x, t.y, t);

/** Starts the skill in a bar slot. Returns 'ok', 'walk' (closing in first) or null. */
export function tryUse(G, slot, aim) {
  const { p, S, hero } = G, id = hero.slots[slot];
  if (!id || p.act || p.dash || p.dead) return null;
  const sk = SKILLS[id], l = id === 'attack' ? 1 : S.skill(id), target = aim.target && (aim.target.def ? alive(aim.target) : !aim.target.gone) ? aim.target : null;
  if (!l || G.level.town) return null;
  if (sk.needs === 'gun' && !S.weapon.gun) return G.warn(`${sk.name} needs a gun`);
  if (sk.needs === 'melee' && !S.weapon.melee) return G.warn(`${sk.name} needs a melee weapon`);
  if (p.cds[id] > 0) return null;
  const cost = sk.cost(l);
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
    if (id !== 'blink' && id !== 'charge') while (d > 0.5 && !hasLOS(G.level, p.x, p.y, p.x + Math.cos(dir) * d, p.y + Math.sin(dir) * d)) d -= 0.25;
    x = p.x + Math.cos(dir) * d; y = p.y + Math.sin(dir) * d;
  }
  const dur = sk.weaponSpeed ? 1 / S.weapon.speed : sk.time / S.castMult;
  if (sk.aim !== 'self') p.face = dir;
  p.energy -= cost;
  if (sk.cd) p.cds[id] = sk.cd;
  p.path = null;
  if (p.intent && p.intent.type !== 'use') p.intent = null;
  p.act = { id, t: 0, dur, fireAt: dur * (sk.weaponSpeed && S.weapon.ranged ? 0.15 : 0.38), look: id === 'attack' || sk.weaponSpeed || sk.needs ? (S.weapon.melee ? 'swing' : 'shoot') : 'cast', fire: () => EFFECT[id](G, { l, S: G.S, p, x, y, dir, target }) };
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

/** Walking speed right now. Cold takes a third off it. */
const pace = (G) => G.S.moveSpeed * (G.p.chill > 0 ? 0.65 : 1);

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
  p.walk += moved * 3.4; p.moving = true;
  p.block = moved < step * 0.1 ? (p.block || 0) + dt : 0;
  if (p.block > 0.4) { p.block = 0; p.path = null; return false; }
  return true;
}

/** @param ctl { move: {x, y} | null, order, held: bool[6], aim: {x, y, target} } */
export function updatePlayer(G, ctl, dt) {
  const { p, S } = G;
  p.moving = false; p.hurt = Math.max(0, p.hurt - dt); p.safe = Math.max(0, p.safe - dt); p.chill = Math.max(0, p.chill - dt);
  if (p.dead) return;
  p.life = Math.min(S.maxLife, p.life + S.lifeRegen * dt * (G.level.town ? 8 : 1));
  p.energy = Math.min(S.maxEnergy, p.energy + S.energyRegen * dt * (G.level.town ? 5 : 1));
  if (p.stimT > 0) { p.stimT -= dt; p.life = Math.min(S.maxLife, p.life + p.stimRate * dt); }
  if (p.cellT > 0) { p.cellT -= dt; p.energy = Math.min(S.maxEnergy, p.energy + p.cellRate * dt); }
  if (p.barrier > 0 && (p.barrierT -= dt) <= 0) p.barrier = 0;
  for (const k in p.cds) if (p.cds[k] > 0) p.cds[k] -= dt;
  let expired = false;
  for (const b of p.buffs) if ((b.t -= dt) <= 0) expired = true;
  if (expired) { p.buffs = p.buffs.filter((b) => b.t > 0); G.refresh(); }

  if (p.dash) {
    const d = p.dash; d.t -= dt;
    const want = Math.hypot(d.vx, d.vy) * dt, moved = moveBody(G.level, p, d.vx * dt, d.vy * dt);
    smoke(G, p.x, p.y, 1, '#c87a3c'); burst(G, p.x, p.y, '#ff9a4c', 2, { glow: true, speed: 1.5 });
    const n = Math.hypot(d.vx, d.vy);
    for (const m of foesIn(G, p.x, p.y, 0.8)) if (!d.hit.has(m)) { d.hit.add(m); hurtMonster(G, m, weaponHit(S, d.k), { src: 'player', weapon: true, stun: 0.4, knock: { x: d.vx / n, y: d.vy / n, d: 1 } }); G.shake = Math.max(G.shake, 4); }
    hitProps(G, p.x, p.y, 0.5, 0);
    if (moved < want * 0.3) hitProps(G, p.x + (d.vx / n) * 0.6, p.y + (d.vy / n) * 0.6, 0.5, 3); // ran into something solid
    if (d.t <= 0 || moved < want * 0.3) p.dash = null;
    return;
  }
  if (ctl.order !== undefined) { p.intent = ctl.order; if (!ctl.keepPath) p.path = null; }
  if (p.act) {
    const a = p.act; a.t += dt;
    if (!a.fired && a.t >= a.fireAt) { a.fired = true; a.fire(); }
    if (a.t >= a.dur) p.act = null; else return;
  }
  if (p.swap) G.swapWeapons();
  for (let i = 5; i >= 0; i--) if (ctl.held[i]) { const r = tryUse(G, i, ctl.aim); if (r === 'ok') return; if (r === 'walk') break; }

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
    if (t.def ? !alive(t) : t.gone) { p.intent = null; return; }
    const sk = SKILLS[G.hero.slots[it.slot]] || SKILLS.attack, reach = useReach(G, sk, t);
    if (dist(p, t) <= reach && open(G, sk, t)) { p.path = null; p.intent = null; tryUse(G, it.slot, { x: t.x, y: t.y, target: t }); }
    else if (!follow(G, dt, t.x, t.y, true)) p.intent = null;
  } else if (it.type === 'pick') {
    if (it.g.gone) { p.intent = null; return; }
    if (dist(p, it.g) < 0.9) { p.intent = null; p.path = null; G.pickUp(it.g); } else if (!follow(G, dt, it.g.x, it.g.y, false)) { p.intent = null; if (dist(p, it.g) < 1.6) G.pickUp(it.g); }
  } else if (it.type === 'talk') {
    const o = it.o;
    if (o.gone) { p.intent = null; return; }
    if (dist(p, o) < 1.5 + (o.r > 0.6 ? 0.3 : 0)) { p.intent = null; p.path = null; p.face = Math.atan2(o.y - p.y, o.x - p.x); G.interact(o); return; }
    it.to ||= standNear(G.level, p, o);
    if (!it.to || !follow(G, dt, it.to.x, it.to.y, false)) p.intent = null;
  }
}
