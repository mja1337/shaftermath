// How monsters notice you, and what they do about a noise. A monster is asleep, then perhaps searching, then after you.
// In co-op the host's browser decides all of this. The numbers are in data/senses.js.
import { NOTICE, GLOW, MUFFLE, WEAPON_NOISE, SKILL_NOISE } from '../data/senses.js';
import { SKILLS } from '../data/classes.js';
import { hasLOS, findPath, nearestFree } from './path.js';
import { rng, dist, angleDiff } from '../core/util.js';

/** True while its legs are moving. */
export const walking = (m) => (m.state === 'chase' || (m.state === 'search' && m.going)) && !(m.frozen > 0) && !(m.stun > 0);
/** True until a monster knows where you are. */
export const calm = (m) => m.state === 'sleep' || m.state === 'search';

/** How far off this player can be noticed, going by their own lamp and by what they stand next to. @param p lit: how far their lamp shines, 0 if it is out */
export function exposure(L, p) {
  const own = p.lit > 0 ? NOTICE.lamp + NOTICE.perLight * p.lit : NOTICE.dark; if (own >= NOTICE.glow) return own;
  const lit = (o, r) => Math.hypot(o.x - p.x, o.y - p.y) < r && hasLOS(L, o.x, o.y, p.x, p.y);
  return L.objs.some((o) => GLOW[o.type] && lit(o, GLOW[o.type])) || L.traps.some((o) => o.kind === 'fire' && lit(o, o.r + 1.5)) ? NOTICE.glow : own;
}
/** True if a monster that is asleep or searching can see someone. */
export function spots(G, m) {
  if (m.hidden) return G.crew.some((p) => dist(m, p) < NOTICE.lure); // it waits until you reach for it
  const k = (m.def.boss ? NOTICE.boss : 1) * (m.state === 'search' ? NOTICE.searching : 1);
  return G.crew.some((p) => dist(m, p) < p.shown * k && hasLOS(G.level, m.x, m.y, p.x, p.y));
}

/** How far a skill is heard, in tiles. */
export function loudness(id, S) {
  if (id !== 'attack' && SKILL_NOISE[id] !== undefined) return SKILL_NOISE[id];
  return id === 'attack' || SKILLS[id].weaponSpeed || SKILLS[id].needs ? WEAPON_NOISE[S.weapon.type] || 0 : 0;
}

/** Everything asleep within reach of a noise gets up to look, and so does the rest of its pack. */
export function hear(G, x, y, reach) {
  const L = G.level, packs = new Set(), near = []; reach *= L.rules.noise;
  for (const m of L.mons) {
    if (!calm(m) || !listens(m)) continue; const d = Math.hypot(m.x - x, m.y - y); if (d > reach) continue;
    if ((d > reach * MUFFLE || m.vault) && !hasLOS(L, x, y, m.x, m.y)) continue; // walled in with the treasure, it hears nothing until the wall is down
    near.push(m); if (m.pack) packs.add(m.pack);
  }
  if (packs.size) for (const m of L.mons) if (m.state === 'sleep' && packs.has(m.pack) && listens(m) && !near.includes(m)) near.push(m);
  for (const m of near) stir(G, m, x, y);
  return near.length;
}
/** Bosses wait where they are, and brood sacs have no legs. */
const listens = (m) => m.life > 0 && m.def.speed > 0 && !m.def.boss && !m.def.unique;
function stir(G, m, x, y) {
  const h = m.heard;
  if (m.state === 'search' && h) { if (Math.hypot(h.x - x, h.y - y) < 1.5) { h.look = undefined; return; } if (G.time - h.at < 0.6) return; } // more of the same noise keeps it looking
  if (m.state === 'sleep') { m.state = 'search'; m.t = 0; }
  m.heard = { x, y, at: G.time, wait: h ? 0 : rng.range(0.25, 0.9), path: null };
}

/** One step of a monster that has heard something. It listens, walks over, looks round, and settles down where it is. @param go walks it towards a point and says how far it got */
export function search(G, m, dt, go) {
  m.going = false; const h = m.heard ||= { x: m.x, y: m.y, at: G.time, wait: 0, path: [] }, pace = m.speed * 0.75; m.t += dt;
  if ((h.wait -= dt) > 0) { m.face += angleDiff(m.face, Math.atan2(h.y - m.y, h.x - m.x)) * Math.min(1, dt * 4); return; }
  if (!h.path) { const L = G.level, r = Math.min(m.r, 0.42), to = nearestFree(L, h.x + rng.range(-1.2, 1.2), h.y + rng.range(-1.2, 1.2), r, 3); h.path = (to && findPath(L, m.x, m.y, to.x, to.y, r)) || []; }
  while (h.path.length && Math.hypot(h.path[0].x - m.x, h.path[0].y - m.y) < 0.3) h.path.shift();
  if (h.path.length) { m.going = true; h.stuck = go(G, m, h.path[0].x, h.path[0].y, dt, pace) < pace * dt * 0.2 ? (h.stuck || 0) + dt : 0; if (h.stuck > 0.8) h.path = []; return; }
  h.look = (h.look ?? rng.range(2.5, 4.5)) - dt; m.face += Math.sin(m.t * 1.9 + m.id) * dt * 1.6;
  if (h.look <= 0) Object.assign(m, { state: 'sleep', heard: null, wake: false, caught: undefined, rest: 1 }); // rest: teammates are told for a second that it has settled
}
