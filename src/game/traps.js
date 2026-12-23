// Ground that hurts: burning vents, spikes and coolant leaks. They hurt anyone, so a pack can be led through them.
// In co-op each player's own browser decides what a hazard does to them and their machines. The host's decides for monsters.
import { hurtPlayer, hurtPet, hurtMonster, alive } from './combat.js';
import { scale } from '../data/monsters.js';

/** hit: to you, foe: to a monster, both at level 1. every: seconds between hits while you stand in it. */
export const HAZARDS = {
  fire: { name: 'Burning Vent', el: 'heat', color: '#ff7a2c', hit: 1.9, foe: 1.7, every: 0.4 },
  spikes: { name: 'Drill Spikes', el: 'phys', color: '#ffc24a', hit: 8, foe: 9 },
  ice: { name: 'Coolant Leak', el: 'cryo', color: '#7fd8ff', hit: 0.5, foe: 0.4, every: 0.4 },
};
/** What the trail of a Scorching leader does each second to a level-1 monster that is not in its pack. */
export const TRAIL = 3;
export const KINDS = Object.keys(HAZARDS);
/** Spikes sit below the floor, show their tips as a warning, then shoot up. Times in seconds. */
export const SPIKES = { cycle: 3.1, warn: 1.7, out: 2.25 };
/** Where a set of spikes is in its cycle. n counts the stabs, so each one hurts only once. */
export function spikes(o, time) {
  const t = time + o.beat * SPIKES.cycle, n = Math.floor(t / SPIKES.cycle), k = t - n * SPIKES.cycle;
  return { n, warn: k >= SPIKES.warn && k < SPIKES.out, out: k >= SPIKES.out, k };
}

/** Everything one body is standing in. hurt(amount per level-1 hit, hazard, its kind) does the damage. */
function tread(G, b, dt, hurt) {
  b.trod = Math.max(0, (b.trod || 0) - dt);
  for (const o of G.level.traps) {
    if (Math.hypot(o.x - b.x, o.y - b.y) > o.r + b.r * 0.4) continue;
    const h = HAZARDS[o.kind];
    if (o.kind === 'spikes') { const s = spikes(o, G.time), id = `${o.x},${o.y},${s.n}`; if (s.out && b.stab !== id) { b.stab = id; hurt(h, o); } } else if (b.trod <= 0) { b.trod = h.every; hurt(h, o); }
  }
}
/** You and your machines. */
export function trapsOnUs(G, dt) {
  const L = G.level; if (!L.traps.length) return; const k = scale(L.mlvl).dmg, { p } = G;
  if (!p.dead && !p.dash) tread(G, p, dt, (h, o) => hurtPlayer(G, { [h.el]: h.hit * k }, { name: h.name, lvl: L.mlvl, def: {}, slow: 0, hazard: true }, { dot: o.kind !== 'spikes', area: true }));
  for (const t of G.pets) if (t.life > 0 && t.kind !== 'drone' && !t.untargetable) tread(G, t, dt, (h) => hurtPet(G, t, { [h.el]: h.hit * k }));
}
/** Every awake monster on the floor, bosses too: what hurts you hurts them. Only a Scorching leader and its own pack are used to the fire it leaves. */
export function trapsOnThem(G, dt) {
  const L = G.level, k = scale(L.mlvl).life, trails = L.areas.filter((a) => a.foe); if (!L.traps.length && !trails.length) return;
  for (const m of L.mons) {
    if (!alive(m) || m.state === 'sleep' || m.state === 'leap' || !m.def.speed) continue;
    G.spot = m; tread(G, m, dt, (h, o) => hurtMonster(G, m, { [h.el]: h.foe * k }, { src: 'env', dot: o.kind !== 'spikes', slow: o.kind === 'ice' ? 1.2 : 0 }));
    m.seared = Math.max(0, (m.seared || 0) - dt); if (m.seared > 0 || !alive(m)) continue;
    const a = trails.find((q) => q.src !== m && !(q.src.pack !== undefined && q.src.pack === m.pack) && Math.hypot(q.x - m.x, q.y - m.y) < q.r + m.r * 0.4);
    if (a) { m.seared = 0.25; hurtMonster(G, m, { [a.el]: a.foe * 0.25 }, { src: 'env', dot: true }); }
  }
}
