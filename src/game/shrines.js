// Where shrines stand, and what happens when somebody touches one.
import { SHRINE, SHRINES, shrineOf } from '../data/shrines.js';
import { bossOf } from '../data/depth.js';
import { shiftOf } from '../data/overtime.js';
import { add, middle, rooms } from './contract.js';
import { burst, flash, ring } from './fx.js';
import { RNG, dist } from '../core/util.js';
import { sfx } from '../core/audio.js';

/** Puts one on about every third floor, but never where a boss is. It has its own dice, so nothing else on the floor changes. */
export function placeShrine(L, run) {
  const r = new RNG((shiftOf(run) ^ Math.imul(L.floor + 31, 0x9e3779b1) ^ Math.imul(run.dig || 0, 0x2f6b)) >>> 0); if (!r.chance(SHRINE.chance) || bossOf(L.floor)) return null;
  const track = L.task?.track || [], clear = ([x, y]) => !track.some(([a, b]) => Math.abs(a - x) < 2 && Math.abs(b - y) < 2);
  for (const o of rooms(L, r).filter((q) => q.role !== 'start' && q.role !== 'boss')) { const s = middle(L, o, r); if (s && clear(s)) return add(L, 'shrine', ...s, { solid: true, r: 0.5, seed: (r.int(0, SHRINES.length - 1) + 0.5) / SHRINES.length }); }
  return null;
}
/** Somebody has touched it, you or a teammate. It works once, for everyone who is near enough. */
export function bless(G, o) {
  if (o.open) return; o.open = true; const s = shrineOf(o);
  const wire = G.wire; G.wire = null; // everyone on the floor sees and hears it for themselves
  sfx('shrine', undefined, 1, o); flash(G, o.x, o.y, 4, s.color, 0.7); ring(G, o.x, o.y, 3.4, s.color, 0.9, { thick: true, as: 'glad' }); burst(G, o.x, o.y, s.color, 34, { glow: true, up: 170, life: 1 });
  if (!G.p.dead && dist(o, G.p) <= SHRINE.near) {
    G.buff(s.id, SHRINE.time, s.stats); ring(G, G.p.x, G.p.y, 1.6, s.color, 0.6); G.banner(s.name, `${s.say[0].toUpperCase()}${s.say.slice(1)}, for a minute`, s.color); G.rumble(0.3, 0.6, 200);
  }
  G.wire = wire;
}
