// The roof of the Deep Seam. A pit prop holds up a patch of it: break the prop, and after a short warning the roof there comes down on whoever is under it.
// What falls blocks the way like a wall until it slumps, so it can shut a pack out, but never shuts you in for long. The numbers are in data/seam.js.
// Everyone hears that a prop has gone. The host's browser decides when the roof falls and where the stones land, and tells the others.
//   L.falls  roof about to come down: { x, y, r, t, worth, by }, t: seconds left. worth: clearing it earns something, if anybody is near. Only the host knows. by: a Hewer pulled it down, 1 plus which version of the skill, see bringDown in hewer.js
//   L.piles  what came down: { x, y, t, s, f, r, xp }, t: seconds until it slumps, and 0 or less once it has. s: its shape. f: which fall it belongs to. xp: worth something to a Hewer who clears it, which shows as ore in the stone. by: as for falls, see hewer.js. What you brought down yourself is darker
import { ROOF, PILE, span } from '../data/seam.js';
import { BRING, DIGOUT } from '../data/hewer.js';
import { V } from '../data/forms.js';
import { dusted, landsOn } from './hewer.js';
import { scale } from '../data/monsters.js';
import { hasLOS, nearestFree } from './path.js';
import { hurtPlayer, hurtPet, hurtMonster, hitProps, weaponHit, alive } from './combat.js';
import { burst, ring, smoke, chips, decal } from './fx.js';
import { flushed, wedged } from './crew.js';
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
export function creak(G, x, y, r, worth = false, warn = ROOF.warn, by = false) {
  const L = G.level; L.falls.push({ x, y, r, t: warn, worth, by }); L.areas.push({ x, y, r, t: warn, life: warn, marker: true, color: CREAK, team: 'm', dps: 0, harm: 0, tick: 0 });
  if (!G.here) return; sfx('creak', undefined, 1, { x, y }); if (!G.warned.roof && !by) { G.warned.roof = 1; G.message('That was holding the roof up. Get out from under it', '#ffcf8a'); }
}
/** A prop has gone, whoever broke it. One that somebody put back up is worth nothing, or two people could go on like that all day. */
export const propGone = (G, o) => creak(G, o.x, o.y, span(o), !o.again);
/** Roof that nobody saw a prop under: only the host knows it is going, so the others have to be told. worth: only if it was not a Hewer who pulled it down. */
export function giveWay(G, x, y, r, worth = false, warn = ROOF.warn, by = false) { G.wire?.('creak', x, y, r, warn, by); creak(G, x, y, r, worth, warn, by); }

/** Down it comes. Only where the monsters are decided. */
function comeDown(G, f) {
  const L = G.level, k = scale(L.mlvl);
  for (const m of [...L.mons]) {
    if (!alive(m) || !beneath(L, f, m, m.r * 0.5)) continue; const big = Boolean(m.def.boss); if (f.by) { wedged(G, m); continue; } flushed(G, m); // what a Hewer pulled down hurts them when it lands, see below
    hurtMonster(G, m, { phys: ROOF.foe * k.life * rng.range(0.85, 1.15) * (big ? ROOF.boss : 1) }, { src: 'env', stun: ROOF.stun, passed: true });
  }
  G.noise(ROOF.heard, f); const at = landing(G, f), id = ++G.ids.n, xp = Boolean(f.worth) && G.crew.some((p) => !p.dead && Math.hypot(p.x - f.x, p.y - f.y) < f.r + DIGOUT.near); G.wire?.('fall', f.x, f.y, f.r, at, id, f.by || 0, xp ? 1 : 0); land(G, f, at, id, xp);
}
/** The tiles the stones land on. Never on anybody, on a way out, on loot, or on anything else you might want to reach. A Cave-In leaves none. */
function landing(G, f) {
  if (f.by === 3) return [];
  const L = G.level, R = Math.ceil(f.r), bodies = [...G.crew, ...G.pets, ...G.allies.flatMap((a) => a.pets), ...L.mons.filter((m) => alive(m) && !m.hidden)], keep = L.objs.filter((o) => KEEP.includes(o.type)), track = L.task?.track || [], loot = [...L.items.filter((g) => g.kind === 'item'), ...(L.ground?.values() || [])], out = [];
  for (let y = (f.y | 0) - R; y <= (f.y | 0) + R; y++) for (let x = (f.x | 0) - R; x <= (f.x | 0) + R; x++) {
    const i = y * L.w + x, q = { x: x + 0.5, y: y + 0.5 }; if (x < 1 || y < 1 || x >= L.w - 1 || y >= L.h - 1 || !L.tiles[i] || L.block[i] || !beneath(L, f, q)) continue;
    if (bodies.some((b) => Math.hypot(b.x - q.x, b.y - q.y) < PILE.gap + (b.r > 0.42 ? b.r - 0.42 : 0)) || keep.some((o) => Math.hypot(o.x - q.x, o.y - q.y) < 1.6) || loot.some((g) => Math.hypot(g.x - q.x, g.y - q.y) < PILE.loot) || track.some(([a, b]) => a === x && b === y)) continue; out.push(i);
  }
  return rng.shuffle(out).slice(0, PILE.most);
}
const KEEP = ['up', 'down', 'lift', 'sealed', 'portal', 'chest', 'shrine', 'corpse', 'pump', 'box', 'haul', 'npc', 'crack'];
/** What everyone sees and feels of it. @param at the tiles the stones land on, by number @param id which fall this is @param xp see the top */
export function land(G, f, at, id = 0, xp = false) {
  const L = G.level, { p } = G, mine = G.here && p.pulled?.find((q) => Math.hypot(q.x - f.x, q.y - f.y) < 0.3), foes = mine ? L.mons.filter((m) => alive(m) && !m.hidden && beneath(L, f, m, m.r * 0.5)) : [], dmg = { phys: ROOF.hit * scale(L.mlvl).dmg }, got = !p.dead && beneath(L, f, p, p.r * 0.5), pets = G.pets.filter((t) => t.life > 0 && t.kind !== 'drone' && beneath(L, f, t, t.r * 0.5)); L.falls = L.falls.filter((q) => Math.hypot(q.x - f.x, q.y - f.y) > 0.3);
  // Who is under it was settled before the stones land, or they would hide behind them
  for (const i of at) { if (!L.tiles[i] || L.block[i]) continue; L.block[i] = 2; L.piles.push({ x: (i % L.w) + 0.5, y: Math.floor(i / L.w) + 0.5, t: PILE.time * (f.by === 2 ? V.prop.k : 1) * rng.range(0.92, 1.05), s: rng.next(), born: G.time, f: id, r: 0.5, xp, by: f.by || 0 }); }
  if (L.piles.length > KEPT) { const spare = L.piles.filter((q) => !standing(q)).slice(0, L.piles.length - KEPT); L.piles = L.piles.filter((q) => !spare.includes(q)); } settled(G);
  if (G.here) {
    smoke(quiet(G), f.x, f.y, 12, DUST); chips(quiet(G), f.x, f.y, 'stone', 16); burst(quiet(G), f.x, f.y, DUST, 26, { speed: 5, up: 90 }); ring(quiet(G), f.x, f.y, f.r, '#cdb99a', 0.35, { thick: true }); decal(quiet(G), f.x, f.y, '#15110d', 1.6);
    const d = Math.hypot(p.x - f.x, p.y - f.y); if (d < 16) { G.shake = Math.max(G.shake, 10 - d * 0.5); sfx('cave_in', Math.max(0.3, 1 - d / 18), 1, f); if (d < 7) G.rumble?.(0.9, 0.7, 320); }
  }
  if (mine || (G.auth && !f.by)) { G.spot = { x: f.x, y: f.y }; hitProps(G, f.x, f.y, f.r - 0.2, 9, false); } // whatever stood under it, apart from what holds up the rest of the roof
  if (mine) { p.pulled = p.pulled.filter((q) => q !== mine); landsOn(G, foes); for (const m of foes) hurtMonster(G, m, weaponHit(G.S, mine.k), { src: 'player', weapon: true, over: true, stun: BRING.stun }); }
  if (got && !(mine && dusted(G))) hurtPlayer(G, dmg, { name: 'the Roof', lvl: L.mlvl, def: {}, slow: 0, hazard: true }, { area: true });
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
  Object.assign(o, { type: 'timber', was: undefined, solid: true, hp: undefined, setT: G.time, again: true }); L.block[i] = 1; settled(G); if (G.here) smoke(quiet(G), o.x, o.y, 3, DUST); return true;
}
