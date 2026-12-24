// The roof of the Deep Seam. A pit prop holds up a patch of it: break the prop, and after a short warning the roof there comes down on whoever is under it.
// What falls blocks the way like a wall until it slumps, so it can shut a pack out, but never shuts you in for long. The numbers are in data/seam.js.
// Everyone hears that a prop has gone. The host's browser decides when the roof falls and where the stones land, and tells the others.
//   L.falls  roof about to come down: { x, y, r, t }, t: seconds left
//   L.piles  what came down: { x, y, t, s }, t: seconds until it slumps, and 0 or less once it has. s: its shape
import { ROOF, PILE, span } from '../data/seam.js';
import { scale } from '../data/monsters.js';
import { hasLOS, nearestFree } from './path.js';
import { hurtPlayer, hurtPet, hurtMonster, alive } from './combat.js';
import { burst, ring, smoke, chips, decal } from './fx.js';
import { flushed } from './crew.js';
import { sfx } from '../core/audio.js';
import { rng } from '../core/util.js';

const CREAK = '#ffb45a', DUST = '#8a7a66';
/** The most slumped stones kept on a floor. The oldest go first. */
const KEPT = 60;
/** Whether this pile still stands. */
export const standing = (q) => q.t > 0;
/** The pile on a tile, if it still blocks the way. */
export const pileAt = (L, x, y) => L.piles.find((q) => standing(q) && (q.x | 0) === (x | 0) && (q.y | 0) === (y | 0)) || null;
/** Whether this spot is under a piece of roof, and not just near it with rock in between. */
export const beneath = (L, f, e, pad = 0) => Math.hypot(e.x - f.x, e.y - f.y) < f.r + pad && hasLOS(L, f.x, f.y, e.x, e.y);

/** The roof starts to go. Runs in everybody's browser, because everybody hears that the prop broke. */
export function creak(G, x, y, r) {
  const L = G.level; L.falls.push({ x, y, r, t: ROOF.warn }); L.areas.push({ x, y, r, t: ROOF.warn, life: ROOF.warn, marker: true, color: CREAK, team: 'm', dps: 0, harm: 0, tick: 0 });
  if (!G.here) return; sfx('creak', undefined, 1, { x, y }); if (!G.warned.roof) { G.warned.roof = 1; G.message('That was holding the roof up. Get out from under it', '#ffcf8a'); }
}
/** A prop has gone, whoever broke it. */
export const propGone = (G, o) => creak(G, o.x, o.y, span(o));
/** Roof that nobody saw a prop under: only the host knows it is going, so the others have to be told. */
export function giveWay(G, x, y, r) { G.wire?.('creak', x, y, r); creak(G, x, y, r); }

/** Down it comes. Only where the monsters are decided. */
function comeDown(G, f) {
  const L = G.level, k = scale(L.mlvl);
  for (const m of [...L.mons]) {
    if (!alive(m) || !beneath(L, f, m, m.r * 0.5)) continue; const big = Boolean(m.def.boss); flushed(G, m);
    hurtMonster(G, m, { phys: ROOF.foe * k.life * rng.range(0.85, 1.15) * (big ? ROOF.boss : 1) }, { src: 'env', stun: ROOF.stun, passed: true });
  }
  G.noise(ROOF.heard, f); const at = landing(G, f); G.wire?.('fall', f.x, f.y, f.r, at); land(G, f, at);
}
/** The tiles the stones land on. Never on anybody, on a way out, or on anything you might want to reach. */
function landing(G, f) {
  const L = G.level, R = Math.ceil(f.r), bodies = [...G.crew, ...G.pets, ...G.allies.flatMap((a) => a.pets), ...L.mons.filter((m) => alive(m) && !m.hidden)], keep = L.objs.filter((o) => KEEP.includes(o.type)), track = L.task?.track || [], out = [];
  for (let y = (f.y | 0) - R; y <= (f.y | 0) + R; y++) for (let x = (f.x | 0) - R; x <= (f.x | 0) + R; x++) {
    const i = y * L.w + x, q = { x: x + 0.5, y: y + 0.5 }; if (x < 1 || y < 1 || x >= L.w - 1 || y >= L.h - 1 || !L.tiles[i] || L.block[i] || !beneath(L, f, q)) continue;
    if (bodies.some((b) => Math.hypot(b.x - q.x, b.y - q.y) < PILE.gap + (b.r > 0.42 ? b.r - 0.42 : 0)) || keep.some((o) => Math.hypot(o.x - q.x, o.y - q.y) < 1.6) || track.some(([a, b]) => a === x && b === y)) continue; out.push(i);
  }
  return rng.shuffle(out).slice(0, PILE.most);
}
const KEEP = ['up', 'down', 'lift', 'sealed', 'portal', 'chest', 'shrine', 'corpse', 'pump', 'box', 'haul', 'npc', 'crack'];
/** What everyone sees and feels of it. @param at the tiles the stones land on, by number */
export function land(G, f, at) {
  const L = G.level, { p } = G, dmg = { phys: ROOF.hit * scale(L.mlvl).dmg }, got = !p.dead && beneath(L, f, p, p.r * 0.5), pets = G.pets.filter((t) => t.life > 0 && t.kind !== 'drone' && beneath(L, f, t, t.r * 0.5)); L.falls = L.falls.filter((q) => Math.hypot(q.x - f.x, q.y - f.y) > 0.3);
  // Who is under it was settled before the stones land, or they would hide behind them
  for (const i of at) { if (!L.tiles[i] || L.block[i]) continue; L.block[i] = 2; L.piles.push({ x: (i % L.w) + 0.5, y: Math.floor(i / L.w) + 0.5, t: PILE.time * rng.range(0.92, 1.05), s: rng.next(), born: G.time }); }
  if (L.piles.length > KEPT) { const spare = L.piles.filter((q) => !standing(q)).slice(0, L.piles.length - KEPT); L.piles = L.piles.filter((q) => !spare.includes(q)); } settled(G);
  if (G.here) {
    smoke(quiet(G), f.x, f.y, 12, DUST); chips(quiet(G), f.x, f.y, 'stone', 16); burst(quiet(G), f.x, f.y, DUST, 26, { speed: 5, up: 90 }); ring(quiet(G), f.x, f.y, f.r, '#cdb99a', 0.35, { thick: true }); decal(quiet(G), f.x, f.y, '#15110d', 1.6);
    const d = Math.hypot(p.x - f.x, p.y - f.y); if (d < 16) { G.shake = Math.max(G.shake, 10 - d * 0.5); sfx('cave_in', Math.max(0.3, 1 - d / 18), 1, f); if (d < 7) G.rumble?.(0.9, 0.7, 320); }
  }
  if (got) hurtPlayer(G, dmg, { name: 'the Roof', lvl: L.mlvl, def: {}, slow: 0, hazard: true }, { area: true });
  for (const t of pets) hurtPet(G, t, dmg);
  // On the others' screens somebody may have moved in the meantime
  for (const e of [p, ...G.pets]) if (at.includes((e.y | 0) * L.w + (e.x | 0))) { const to = nearestFree(L, e.x, e.y, Math.min(e.r || 0.3, 0.42), 3); if (to) Object.assign(e, to, { path: null }); }
}
/** Everyone draws this for themselves, so it is not passed on as well. */
const quiet = (G) => ({ fx: G.fx, floats: G.floats, level: G.level, time: G.time });
/** The way through has changed. */
function settled(G) { G.flowAt = ''; G.sightT = 0; G.level.mapDirty = true; }

/** A pile gives, and you can walk over what is left. */
export function slump(G, q) {
  const L = G.level, i = (q.y | 0) * L.w + (q.x | 0); q.t = 0; if (L.block[i] === 2) L.block[i] = 0; settled(G);
  if (G.here) { smoke(quiet(G), q.x, q.y, 2, DUST); chips(quiet(G), q.x, q.y, 'stone', 3); if (Math.hypot(q.x - G.p.x, q.y - G.p.y) < 11) sfx('slump', undefined, 0.7, q); }
}
/** The same, told to everyone else. */
export function dugOut(G, q) { if (!standing(q)) return; G.wire?.('slump', (q.y | 0) * G.level.w + (q.x | 0)); slump(G, q); }

/** One step of the roof on a floor. Only the host's falls and slumps by itself: the others wait to be told, unless the word never comes. */
export function tickRoof(G, dt) {
  const L = G.level; if (!L.falls.length && !L.piles.length) return;
  for (const f of [...L.falls]) { f.t -= dt; if (G.here && rng.chance(dt * 16)) { const a = rng.range(0, 6.28), d = Math.sqrt(rng.next()) * f.r; burst(quiet(G), f.x + Math.cos(a) * d, f.y + Math.sin(a) * d, DUST, 2, { z: 46, speed: 0.4, up: 0, size: 2.4 }); } if (f.t <= 0 && G.auth) comeDown(G, f); }
  if (!G.auth) L.falls = L.falls.filter((f) => f.t > -2);
  for (const q of L.piles) {
    if (!standing(q) || (q.t -= dt) > 0) continue; q.t = 0.001;
    if (G.auth) dugOut(G, q); else if ((q.late = (q.late || 0) + dt) > 12) slump(G, q); // the host says when. This is for when it cannot
  }
}

/** Somebody puts a broken prop back up, with the roof on it. False if something is in the way. */
export function raise(G, o) {
  const L = G.level, i = (o.y | 0) * L.w + (o.x | 0); if (o.type !== 'rubble' || o.was !== 'timber' || L.block[i]) return false;
  Object.assign(o, { type: 'timber', was: undefined, solid: true, hp: undefined, setT: G.time }); L.block[i] = 1; settled(G); if (G.here) smoke(quiet(G), o.x, o.y, 3, DUST); return true;
}
