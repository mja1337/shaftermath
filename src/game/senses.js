// How monsters notice you, and what they do about a noise. A monster is asleep, then perhaps searching, then after you.
// In co-op the host's browser decides all of this. The numbers are in data/senses.js.
import { NOTICE, GLOW, MUFFLE, LOUDEST, WEAPON_NOISE, SKILL_NOISE } from '../data/senses.js';
import { SKILLS } from '../data/classes.js';
import { hasLOS, findPath, nearestFree } from './path.js';
import { rule } from './memos.js';
import { lit as underStrip, working, late } from './office.js';
import { STRIP, TORCH, STAMP, NIGHT } from '../data/office.js';
import { rng, dist, angleDiff } from '../core/util.js';

/** True while its legs are moving. */
export const walking = (m) => (m.state === 'chase' || m.state === 'flee' || (m.state === 'search' && m.going)) && !(m.frozen > 0) && !(m.stun > 0);
/** True until a monster knows where you are. */
export const calm = (m) => m.state === 'sleep' || m.state === 'search';

/** How far off this player can be noticed, going by their own lamp and by what they stand next to. @param p lit: how far their lamp shines, 0 if it is out. mole: how much nearer monsters have to be, as a share (Moleskin) */
export const exposure = (L, p) => plain(L, p) * (1 - (p.mole || 0) / 100);
function plain(L, p) {
  if (p.stamped > 0) return Math.max(STAMP.reach, underStrip(L, p) ? STRIP.seen : 0);
  if (underStrip(L, p)) return Math.max(STRIP.seen, NOTICE.lamp + NOTICE.perLight * (p.lit || 0));
  const own = p.lit > 0 ? NOTICE.lamp + NOTICE.perLight * p.lit : NOTICE.dark; if (own >= NOTICE.glow) return own;
  const lit = (o, r) => Math.hypot(o.x - p.x, o.y - p.y) < r && hasLOS(L, o.x, o.y, p.x, p.y);
  const shaded = rule(L, 'cold')?.cert; return L.objs.some((o) => GLOW[o.type] && !(shaded && o.type === 'heater') && lit(o, GLOW[o.type])) || L.traps.some((o) => o.kind === 'fire' && lit(o, o.r + 1.5)) ? NOTICE.glow : own;
}
/** True After Hours, and wherever you stand with your lamp out and nothing else lighting you up. */
export const inDark = (G) => late(G.level) || (!G.p.lamp && G.p.shown <= NOTICE.dark);
/** True if a monster that is asleep or searching can see someone. */
export function spots(G, m) {
  if (m.hidden) return G.crew.some((p) => dist(m, p) < NOTICE.lure); // it waits until you reach for it
  if (m.def.staff && G.crew.some((p) => p.stamped > 0 && dist(m, p) < STAMP.reach && (!m.vault || hasLOS(G.level, m.x, m.y, p.x, p.y)))) return true; // it has your name, and where you are
  if (m.def.round) return G.crew.some((p) => { const d = dist(m, p); return p.shown > 0 && (d < TORCH.feel || (d < TORCH.reach && Math.abs(angleDiff(m.face, Math.atan2(p.y - m.y, p.x - m.x))) < TORCH.half)) && hasLOS(G.level, m.x, m.y, p.x, p.y); });
  if (m.def.staff && m.state === 'sleep' && working(G.level)) return G.crew.some((p) => dist(m, p) < Math.min(NOTICE.desk, p.shown) && hasLOS(G.level, m.x, m.y, p.x, p.y));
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
    if ((d > reach * MUFFLE || (m.vault && !m.vault.open)) && !hasLOS(L, x, y, m.x, m.y)) continue; // walled in with the treasure, it hears nothing until the wall is down
    near.push(m); if (m.pack) packs.add(m.pack);
  }
  if (packs.size) for (const m of L.mons) if (m.state === 'sleep' && packs.has(m.pack) && listens(m) && !near.includes(m)) near.push(m);
  for (const m of near) if (inView(G, m)) m.wake = true; else stir(G, m, x, y);
  return near.length;
}
/** Looking up at a noise, it can see who made it. Staff at their desks, Security on its round and whatever lies in wait have rules of their own. */
const inView = (G, m) => !m.hidden && !m.def.round && !(m.def.staff && working(G.level)) && G.crew.some((p) => dist(m, p) < p.shown * NOTICE.roused && hasLOS(G.level, m.x, m.y, p.x, p.y));
/** The wall of a hidden room is down. Everything in there heard that, and comes straight out if anyone is about. From now on it hears as well as the rest. */
export function rouse(G, o) {
  const L = G.level, v = L.vaults.find((q) => q.door.x === (o.x | 0) && q.door.y === (o.y | 0)); if (!v) return; v.open = true; if (!G.auth) return;
  const about = G.crew.some((p) => dist(o, p) < LOUDEST); for (const m of L.mons) if (m.vault === v && calm(m) && listens(m) && !m.hidden) { if (about) m.wake = true; else stir(G, m, o.x, o.y); }
}
/** Bosses wait where they are, and brood sacs have no legs. */
const listens = (m) => m.life > 0 && m.def.speed > 0 && !m.def.boss && !m.def.unique;
function stir(G, m, x, y) {
  const h = m.heard;
  if (m.state === 'search' && h) { if (Math.hypot(h.x - x, h.y - y) < 1.5) { h.look = undefined; return; } if (G.time - h.at < 0.6) return; } // more of the same noise keeps it looking
  if (m.state === 'sleep') { m.state = 'search'; m.t = 0; }
  m.heard = { x, y, at: G.time, wait: h ? 0 : rng.range(0.1, 0.35), path: null };
}

/** One step of a monster that has heard something. It listens, walks over, looks round, and settles down where it is. @param go walks it towards a point and says how far it got */
export function search(G, m, dt, go) {
  m.going = false; const h = m.heard ||= { x: m.x, y: m.y, at: G.time, wait: 0, path: [] }, pace = m.speed * 0.9; m.t += dt;
  if ((h.wait -= dt) > 0) { m.face += angleDiff(m.face, Math.atan2(h.y - m.y, h.x - m.x)) * Math.min(1, dt * 4); return; }
  if (!h.path) { const L = G.level, r = Math.min(m.r, 0.42), to = nearestFree(L, h.x + rng.range(-1.2, 1.2), h.y + rng.range(-1.2, 1.2), r, 3); h.path = (to && findPath(L, m.x, m.y, to.x, to.y, r)) || []; }
  while (h.path.length && Math.hypot(h.path[0].x - m.x, h.path[0].y - m.y) < 0.3) h.path.shift();
  if (h.path.length) { m.going = true; h.stuck = go(G, m, h.path[0].x, h.path[0].y, dt, pace) < pace * dt * 0.2 ? (h.stuck || 0) + dt : 0; if (h.stuck > 0.8) h.path = []; return; }
  h.look = (h.look ?? (m.def.round ? rng.range(0.8, 2) : rng.range(2.5, 4.5))) - dt; m.face += Math.sin(m.t * 1.9 + m.id) * dt * 1.6;
  if (h.look <= 0 && (m.def.round || (m.def.staff && late(G.level) && G.crew.some((p) => dist(m, p) < NIGHT.near)))) { m.heard = beatOf(G, m); return; } // nobody sits down After Hours, and Security never does
  if (h.look <= 0) Object.assign(m, { state: 'sleep', heard: null, wake: false, caught: undefined, rest: 1 }); // rest: teammates are told for a second that it has settled
}

/** Where it goes next when nothing in particular has been heard: another room for Security on its round, somewhere close by for the rest. */
function beatOf(G, m) {
  const L = G.level; if (m.def.round && L.rooms.length) { const near = L.rooms.filter((o) => !['start', 'boss', 'lift', 'exit'].includes(o.role)).sort((a, b) => Math.hypot(a.cx - m.x, a.cy - m.y) - Math.hypot(b.cx - m.x, b.cy - m.y)), o = near[1 + rng.int(0, Math.min(2, Math.max(0, near.length - 2)))] || near[0]; if (o) return { x: o.cx + 0.5, y: o.cy + 0.5, at: G.time, wait: 0.4, path: null }; }
  return { x: m.x + rng.range(-5, 5), y: m.y + rng.range(-5, 5), at: G.time, wait: rng.range(0.3, 1.5), path: null };
}
/** After Hours: staff get up. Those near someone come to where they are, more or less, and the others stretch their legs. Contract guards and whatever is walled in stay put. */
export function knockOff(G) {
  for (const m of G.level.mons) {
    if (m.state !== 'sleep' || !m.def.staff || !listens(m) || m.vault || m.post) continue; const p = G.crew.reduce((b, q) => (!b || dist(m, q) < dist(m, b) ? q : b), null), d = p ? dist(m, p) : 99; if (d > NIGHT.near) continue;
    m.state = 'search'; m.t = 0; m.heard = d < NIGHT.reach ? { x: p.x + rng.range(-3, 3), y: p.y + rng.range(-3, 3), at: G.time, wait: rng.range(0.5, 5), path: null } : beatOf(G, m);
  }
}
