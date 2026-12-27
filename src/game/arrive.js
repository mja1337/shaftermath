// Arriving on a floor. However you come in, nothing is on top of you or can see you yet, and whatever chased you out has gone back to where it lives.
// The host's browser does this for everyone, because it is the one that runs the monsters.
import { flowField, hasLOS, isFree, nearestFree } from './path.js';
import { late } from './office.js';
import { calm } from './senses.js';
import { walled } from './monsters.js';
import { alive } from './combat.js';

/** In tiles. near: kept clear even behind rock. seen: kept clear wherever there is a clear view, which is well beyond what an ordinary lamp gives away. step: that goes for a step or two from the door as well. pause: how long Security close by stops to look about before it goes on with its round, in seconds. hush: for this long nothing asleep notices anyone who still stands where they came in. */
export const ROOM = { near: 9, seen: 15, step: 1.6, safe: 2, pause: 8, hush: 10 };
const FULL = ['start', 'boss', 'den', 'show'], gap = (a, x, y) => Math.hypot(a.x - x, a.y - y), girth = (m) => Math.min(m.r, 0.42);

/** Where a way in brings you out. @param via 'start', 'exit' or 'lift', or a point. With a boss alive in the last room, the way up from below comes out at the start. */
export function doorOf(L, via) {
  if (via?.x) return via; if (via === 'exit' && L.exit && !(L.bossAt && L.mons.some((m) => m.def.boss && alive(m)))) return L.exit;
  const lift = via === 'lift' && L.objs.find((o) => o.type === 'lift'); return lift ? { x: lift.x, y: lift.y + 1.3 } : L.start;
}

/** It has lost you: back to where it lives and asleep, or on its round. It keeps the wounds it has. */
function goHome(L, m) {
  const up = !m.vault && !m.post && (m.def.round || (m.def.staff && late(L))), { x, y } = m.home && isFree(L, m.home.x, m.home.y, girth(m)) ? m.home : m;
  Object.assign(m, { x, y, state: up ? 'search' : 'sleep', t: 0, hop: 0, heard: null, wake: false, prey: null, caught: undefined, hidden: Boolean(m.def.lurks) && !up, rest: 1 });
}

/** Clears the way in before somebody arrives. @param via as for doorOf @param others players already on this floor, who must not see anything vanish. now: the game's clock */
export function makeRoom(L, via, others = [], now = 0) {
  if (L.town || L.arena || !L.mons.length) return 0;
  if (!others.length) for (const m of L.mons) if (alive(m) && m.state !== 'sleep') goHome(L, m);
  const at = doorOf(L, via), to = nearestFree(L, at.x, at.y, 0.32) || L.start, eyes = [to]; L.hush = { ...to, till: now + ROOM.hush }; for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x = to.x + i * ROOM.step, y = to.y + j * ROOM.step; if (isFree(L, x, y, 0.3)) eyes.push({ x, y }); }
  const seen = (x, y) => gap(to, x, y) < ROOM.seen && eyes.some((e) => hasLOS(L, e.x, e.y, x, y)), close = (x, y) => gap(to, x, y) < ROOM.near || seen(x, y);
  if (!others.length) for (const m of L.mons) if (m.state === 'search' && gap(to, m.x, m.y) < ROOM.seen * 2) m.heard = { x: m.x, y: m.y, at: 0, wait: ROOM.pause, path: [] };
  const tied = (m) => m.post || m.guards || m.show !== undefined || m.def.unique, packs = new Map(); // these belong where they are, so they only move if they would be looking at a lift, never for a beacon
  for (const m of L.mons) if (alive(m) && !m.vault && !m.def.boss) { const k = m.pack || m; if (!packs.has(k)) packs.set(k, []); packs.get(k).push(m); }
  const go = [...packs.values()].filter((g) => g.some((m) => (tied(m) ? !via?.x && seen(m.x, m.y) : close(m.x, m.y))) && g.every((m) => calm(m) && !others.some((p) => gap(p, m.x, m.y) < ROOM.seen))); if (!go.length) return 0;
  const from = flowField(L, to.x, to.y, null, 900), beds = [];
  for (const o of L.rooms) if (!FULL.includes(o.role) && !o.quiet) for (let y = o.y + 1; y < o.y + o.h - 1; y++) for (let x = o.x + 1; x < o.x + o.w - 1; x++) { const k = y * L.w + x, b = { x: x + 0.5, y: y + 0.5, d: from[k] }; if (b.d > 0 && isFree(L, b.x, b.y, 0.42) && !walled(L, b.x, b.y) && !close(b.x, b.y) && !others.some((p) => gap(p, b.x, b.y) < ROOM.seen)) beds.push(b); }
  let n = 0; for (const g of go) {
    const [a] = g, wet = a.def.swims?.[0] > 1.3, still = L.mons.filter((m) => alive(m) && !g.includes(m)); let bed = null, least = Infinity;
    for (const b of beds) { let v = b.d + (wet && !L.water?.[(b.y | 0) * L.w + (b.x | 0)] ? 40 : 0); if (v >= least) continue; for (const m of still) if (gap(m, b.x, b.y) < 5) v += 3; if (v < least) { least = v; bed = b; } } // near enough to matter, but not on top of the next pack
    if (!bed) break; const home = { x: a.x, y: a.y }; for (const m of g) {
      const put = (v) => Math.max(-1.6, Math.min(1.6, v)), s = nearestFree(L, bed.x + put(m.x - home.x), bed.y + put(m.y - home.y), girth(m), 3), ok = s && !close(s.x, s.y) && !walled(L, s.x, s.y); Object.assign(m, ok ? s : { x: bed.x, y: bed.y }, { home: { x: ok ? s.x : bed.x, y: ok ? s.y : bed.y }, rest: 1 }); if (m.heard) Object.assign(m.heard, { x: m.x, y: m.y, path: [] }); n++;
    }
  }
  return n;
}
/** True for somebody who has only just come in and not gone anywhere yet. Noise still brings things to look. */
export const hushed = (L, p, now) => Boolean(L.hush) && now < L.hush.till && gap(L.hush, p.x, p.y) < 2;
/** True while that goes for everybody on the floor, so nothing that happens by itself brings anything down on them. */
export const unseen = (G) => G.crew.length > 0 && G.crew.every((p) => hushed(G.level, p, G.time));
