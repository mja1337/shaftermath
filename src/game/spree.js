// The kill count at the top of the screen. The longer it goes on, the faster you run, up to a point; the count itself never stops.
// Everybody on the floor counts the same kills, so friends stay together. It is forgotten when you die, and when nothing has died for a while.
import { sfx } from '../core/audio.js';
import { flash, ring } from './fx.js';

/** wait: seconds without a kill until it is over. fight: it does not run out while you fight something big. rest: after coming to a floor. */
export const SPREE = { wait: 8, rest: 5, show: 3 };
/** at: kills. move: how much faster you run, in per cent. The last four are only for the name. */
export const PACES = [
  { at: 5, name: 'Warming Up', move: 4, color: '#d8cdb4' }, { at: 12, name: 'Productive', move: 8, color: '#ffe0a0' }, { at: 25, name: 'Exceeding Targets', move: 13, color: '#ffc44d' },
  { at: 45, name: 'Overachiever', move: 18, color: '#ff9d3c' }, { at: 70, name: 'Unsafe Pace', move: 24, color: '#ff6a3a' }, { at: 100, name: 'Workplace Hazard', move: 30, color: '#ff3d4a' },
  { at: 150, name: 'Reportable Incident', move: 30, color: '#ff4fa8' }, { at: 250, name: 'Natural Disaster', move: 30, color: '#c77bff' }, { at: 500, name: 'Extinction Event', move: 30, color: '#7fb6ff' }, { at: 1000, name: 'Threat Level: You', move: 30, color: '#d9f6ff' },
];
/** Which pace a count has reached, from 0, or -1. */
export const paceOf = (n) => PACES.findLastIndex((q) => n >= q.at);
const fresh = () => ({ n: 0, t: 0 });
/** How much faster you run, in per cent. Not in town, and not in a duel. */
export const hurry = (G) => { const i = G.level.town || G.level.arena ? -1 : paceOf(G.spree?.n || 0); return i < 0 ? 0 : PACES[i].move; };

/** Something on your floor is dead. */
export function counted(G) {
  const s = (G.spree ||= fresh()), was = paceOf(s.n), { p } = G; if (G.level.town || G.level.arena || p.dead) return; s.n++; s.t = SPREE.wait; const i = paceOf(s.n); if (i <= was) return;
  const q = PACES[i], { wire } = G; G.wire = null; ring(G, p.x, p.y, 1.1 + i * 0.12, q.color, 0.45, { thick: true }); flash(G, p.x, p.y, 1.6, q.color, 0.3); G.wire = wire; sfx('pace', i);
}
/** Something big that you are fighting. Nobody loses their count because a boss takes long to die. */
const big = (G) => { const m = G.lastHit?.m; return Boolean(m && m.life > 0 && (m.def.boss || m.def.unique || m.star || m.elite === 2)); };
/** Once a frame. Time stands still in town, in a duel, and for a moment after you come to a floor. */
export function tickSpree(G, dt) {
  const s = G.spree; if (!s?.n) return; const { level: L } = G; if (G.p.dead) { over(G); return; } if (L.town || L.arena) return;
  if (s.on !== L) { s.on = L; s.t = Math.max(s.t, SPREE.rest) ; } if (!big(G) && (s.t -= dt) <= 0) over(G);
}
function over(G) {
  const { n } = G.spree, { hero } = G, best = hero.spree || 0; G.spree = fresh(); if (n > best) hero.spree = n; if (n < PACES[SPREE.show].at) return;
  G.message(`${n} kills in a row. ${n > best && best ? `Your best yet, up from ${best}` : n > best ? 'Your first record' : `Your record is ${best}`}`, PACES[paceOf(n)].color);
}
