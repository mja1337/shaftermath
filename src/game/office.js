// The clock in Head Office. L.clock counts seconds from the start of Office Hours, and is -1 on floors without one. In co-op it runs in the host's browser, and the others are told.
// L.glow is how bright the strip lights are now, from 0 to 1. One level for the whole floor.
import { power } from './memos.js';
import { HOURS, CYCLE, SHUTTER, STRIP } from '../data/office.js';
import { scale } from '../data/monsters.js';
import { hasLOS, nearestFree } from './path.js';
import { hurtPlayer, hurtPet, hurtMonster, alive } from './combat.js';
import { knockOff } from './senses.js';
import { burst, smoke } from './fx.js';
import { sfx } from '../core/audio.js';
import { clamp } from '../core/util.js';

/** True in Office Hours, and After Hours. Both are false on floors without a clock. */
export const working = (L) => L.clock >= 0 && L.clock < HOURS.open;
export const late = (L) => L.clock >= HOURS.open;
/** Seconds until the lights change. */
export const timeLeft = (L) => (L.clock < HOURS.open ? HOURS.open : CYCLE) - L.clock;
/** The bell is ringing. */
export const ringing = (L) => L.clock >= 0 && !L.held && timeLeft(L) <= HOURS.bell;
/** The time and what it means, for the list under the map: { name, say, bad }. Null on floors without a clock. */
export const clockLine = (L) => (L.clock < 0 ? null : { name: late(L) ? 'After Hours' : 'Office Hours', bad: late(L), say: L.held ? 'The clock has stopped for the meeting' : L.fuse > 0 ? 'The clock has stopped: no power' : `${late(L) ? 'Staff are hunting you, shutters are open. Lights on' : 'Staff stay at their desks if you keep away. Lights out'} in ${Math.ceil(timeLeft(L))} s` });

/** Where the light from a strip on the wall falls. */
export const under = (o) => (o.dir ? { x: o.x + 0.75, y: o.y } : { x: o.x, y: o.y + 0.75 });
/** How well the strips light each tile, from 0 to 1. Worked out again whenever one is shot out. */
export function brightness(L) {
  if (L.bright) return L.bright; const out = L.bright = new Float32Array(L.w * L.h), R = Math.ceil(STRIP.reach);
  for (const o of L.objs) if (o.type === 'strip') { const { x, y } = under(o); for (let b = Math.max(0, (y | 0) - R); b <= Math.min(L.h - 1, (y | 0) + R); b++) for (let a = Math.max(0, (x | 0) - R); a <= Math.min(L.w - 1, (x | 0) + R); a++) { const d = Math.hypot(a + 0.5 - x, b + 0.5 - y), i = b * L.w + a, v = clamp((STRIP.reach - d) / (STRIP.reach * 0.6), 0, 1); if (v > out[i] && L.tiles[i] && hasLOS(L, x, y, a + 0.5, b + 0.5)) out[i] = v; } }
  return out;
}
/** Whether someone here stands in the light of a strip that is on. */
export const lit = (L, p) => working(L) && !(L.fuse > 0) && brightness(L)[(p.y | 0) * L.w + (p.x | 0)] > 0;

/** Whether a shutter is not where the time says it should be: somebody arrived in the very moment the lights changed. */
const askew = (L) => L.objs.some((o) => o.type === 'shutter' && Boolean(o.open) !== late(L));
/** Sets the clock. Everyone on the floor hears the bell and sees the lights change. @param held true while something else decides the time */
export function setClock(G, t, held = false) { const L = G.level, was = late(L), rang = ringing(L); L.clock = t; L.held = held; G.wire?.('clock', t, held); if (late(L) !== was || askew(L)) turn(G); else if (ringing(L) && !rang) sfx('bell'); }
/** Catches up with the host, for somebody whose computer stopped for a moment. The lights only change when the host says so. */
export function keepTime(L, t) { if (!L.held && late(L) === t >= HOURS.open && Math.abs(L.clock - t) > 0.7) L.clock = t; }
/** Ends Office Hours early, after the bell. */
export function callTime(G) { const L = G.level; if (L.held || !working(L) || timeLeft(L) <= HOURS.bell) return false; setClock(G, HOURS.open - HOURS.bell); return true; }

/** The shutters go up or come down. Whatever is under one that comes down is hurt and pushed out, whichever side it is on. */
function turn(G) {
  const L = G.level, down = !late(L), { p } = G, k = scale(L.mlvl); L.mapDirty = true; L.bright = null; G.flowAt = ''; G.sightT = 0; sfx(down ? 'strips' : 'lights_out');
  if (!L.held && G.here !== false && !(L.told ||= {})[down]) { L.told[down] = true; G.banner(down ? 'Office Hours' : 'After Hours', down ? 'The staff go back to their desks. Keep away and they stay there' : 'The staff are hunting you, and the shutters are open', down ? '#ffe9a8' : '#ff8a7a'); } // once a floor each
  const caught = [], on = (e, o) => (e.x | 0) === (o.x | 0) && (e.y | 0) === (o.y | 0);
  for (const o of L.objs) {
    if (o.type !== 'shutter') continue; o.open = !down; o.solid = down; o.movedT = G.time; L.block[(o.y | 0) * L.w + (o.x | 0)] = down ? 2 : 0; if (Math.hypot(o.x - p.x, o.y - p.y) < 14) sfx('shutter', undefined, 1, o); if (!down) continue; smoke(G, o.x, o.y, 2, '#8a8f94');
    if (L.fuse > 0) { for (const e of [p, ...G.pets, ...(G.auth ? L.mons : [])]) if (on(e, o)) caught.push(e); continue; } // wound down by hand, and gently
    if (!p.dead && on(p, o)) { caught.push(p); hurtPlayer(G, { phys: SHUTTER.hit * k.dmg }, { name: 'a Shutter', lvl: L.mlvl, def: {}, slow: 0, hazard: true }, { area: true }); }
    for (const t of G.pets) if (t.life > 0 && t.kind !== 'drone' && on(t, o)) { caught.push(t); hurtPet(G, t, { phys: SHUTTER.hit * k.dmg }); }
    if (G.auth) for (const m of [...L.mons]) if (alive(m) && on(m, o)) { caught.push(m); burst(G, m.x, m.y, m.def.blood, 10, { up: 80 }); hurtMonster(G, m, { phys: SHUTTER.foe * k.life }, { src: 'env' }); }
  }
  if (G.auth && !down && !L.held) knockOff(G);
  for (const e of caught) { const to = nearestFree(L, e.x, e.y, Math.min(e.r || 0.3, 0.42), 3); if (to) Object.assign(e, to, { path: null }); }
}

/** One step of the clock, for whoever is on the floor. Only the host's goes round by itself. It is an electric clock, so it stops while the power is off. */
export function tickClock(G, dt) {
  const L = G.level; if (L.clock < 0) return; const rang = ringing(L);
  if (!L.held && !(L.fuse > 0)) { const end = L.clock + timeLeft(L); if (L.clock + dt >= end) { if (G.auth) setClock(G, end >= CYCLE ? 0 : end); else L.clock = end - 0.001; } else L.clock += dt; }
  if (ringing(L) && !rang) { sfx('bell'); if (G.auth) G.wire?.('clock', L.clock, false); }
}
/** The strips flicker while the bell rings, then settle. */
export function flicker(L, time, dt) {
  if (L.clock < 0) return; const on = working(L); if (L.fuse > 0 || L.surge > 0) { L.glow = on ? Math.min(1, power(L)) : 0; return; } const want = ringing(L) ? (Math.sin(time * 31) + Math.sin(time * 47 + 1) > (on ? -0.6 : 0.9) ? 1 : 0.12) : on ? 1 : 0;
  L.glow += clamp(want - L.glow, -dt * 9, dt * 9);
}
