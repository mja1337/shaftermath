// Ground that hurts: burning vents, spikes and coolant leaks, in the waterworks live cables and steam, and in Head Office shredders. They hurt anyone, so a pack can be led through them.
// In co-op each player's own browser decides what a hazard does to them and their machines. The host's decides for monsters.
import { hurtPlayer, hurtPet, hurtMonster, alive } from './combat.js';
import { scale } from '../data/monsters.js';
import { wetAt } from './water.js';
import { working } from './office.js';
import { burst } from './fx.js';
import { sfx } from '../core/audio.js';

/**
 * hit: to you, foe: to a monster, both at level 1. every: seconds between hits while you stand in it.
 * hours: only runs in Office Hours. beat: for those that come and go. They are quiet, give a warning, then strike, and one without `every` hurts once each time. Times in seconds.
 */
export const HAZARDS = {
  fire: { name: 'Burning Vent', el: 'heat', color: '#ff7a2c', hit: 1.9, foe: 1.7, every: 0.4 },
  spikes: { name: 'Drill Spikes', el: 'phys', color: '#ffc24a', hit: 8, foe: 9, beat: { cycle: 3.1, warn: 1.7, out: 2.25 } },
  ice: { name: 'Coolant Leak', el: 'cryo', color: '#7fd8ff', hit: 0.5, foe: 0.4, every: 0.4 },
  live: { name: 'Live Cable', el: 'volt', color: '#9fd8ff', hit: 7, foe: 11, beat: { cycle: 3.4, warn: 1.9, out: 2.9 } },
  steam: { name: 'Steam Vent', el: 'heat', color: '#dfeef0', hit: 2.1, foe: 2.4, every: 0.25, beat: { cycle: 4, warn: 1.7, out: 2.4 } },
  shredder: { name: 'Shredder', el: 'phys', color: '#ffb0a0', hit: 2.6, foe: 2.6, every: 0.3, hours: true },
  gas: { name: 'Bad Air', el: 'toxin', color: '#b8e04a', hit: 1.5, foe: 1.5, every: 0.4 }, // only where a memo says there are masks
};
/** Those with works in them, which an Engineer can switch off for good. Nobody has found the switch on a fire. */
export const SWITCHES = ['spikes', 'live', 'steam', 'shredder'];
/** How long that takes, in seconds, and how far from its edge you can stand. */
export const FIX = 1.1, REACH = 0.9;
export const canDisarm = (G, o) => G.hero.cls === 'engineer' && !G.level.arena && !G.level.town && !o.off && SWITCHES.includes(o.kind);
/** Gets the tools out. The rest happens in updatePlayer, which stops it if you walk off or attack. */
export function disarm(G, o) {
  const { p } = G; if (!canDisarm(G, o) || p.act?.fix || (p.act && !p.act.fired)) return; sfx('ratchet', undefined, 1, o);
  p.act = { id: 'fix', t: 0, dur: FIX, fireAt: FIX - 0.02, look: 'cast', fix: o, fire: () => { G.party?.wire('off', G.level.traps.indexOf(o)); switchOff(G, o); } };
}
/** From now on it hurts nobody, and no monster either. */
export function switchOff(G, o) { if (!o || o.off || !SWITCHES.includes(o.kind)) return; o.off = true; sfx('disarm', undefined, 1, o); burst(G, o.x, o.y, '#7dffb0', 12, { glow: true }); }
/** What the trail of a Scorching leader does each second to a level-1 monster that is not in its pack. */
export const TRAIL = 3;
export const KINDS = Object.keys(HAZARDS);
/** Spikes sit below the floor, show their tips as a warning, then shoot up. */
export const SPIKES = HAZARDS.spikes.beat;
const OFF = { n: -1, warn: false, out: false, k: 0, rise: 0 };
/** Where one that comes and goes is in its cycle. n counts the strikes, so each one hurts only once. rise: 0 to 1 through the warning. fast: how much sooner it comes round, though the warning is as long as ever. */
export function pulse(o, time) {
  if (o.off || o.hush) return OFF; const b = (HAZARDS[o.kind] || HAZARDS.spikes).beat, less = o.fast > 1 ? b.cycle * (1 - 1 / o.fast) : 0, cycle = b.cycle - less, warn = b.warn - less, out = b.out - less, t = time + o.beat * cycle, n = Math.floor(t / cycle), k = t - n * cycle;
  return { n, warn: k >= warn && k < out, out: k >= out, k: k + less, rise: Math.min(1, Math.max(0, (k - warn) / (out - warn))) };
}
export const spikes = pulse;

/** Everything one body is standing in. hurt(amount per level-1 hit, hazard, its kind) does the damage. */
function tread(G, b, dt, hurt) {
  b.trod = Math.max(0, (b.trod || 0) - dt);
  for (const o of G.level.traps) {
    if (o.off || o.hush || Math.hypot(o.x - b.x, o.y - b.y) > o.r + b.r * 0.4) continue;
    const h = HAZARDS[o.kind];
    if (h.hours && !working(G.level)) continue; const s = h.beat && pulse(o, G.time); if ((s && !s.out) || (o.kind === 'live' && G.level.zone !== 4 && !wetAt(G.level, b.x, b.y))) continue;
    if (!h.every) { const id = `${o.x},${o.y},${s.n}`; if (b.stab !== id) { b.stab = id; hurt(h, o); } } else if (b.trod <= 0) { b.trod = h.every / (o.fast || 1); hurt(h, o); if (o.kind === 'shredder') sfx('shred', undefined, 0.8, o); }
  }
}
/** You and your machines. */
export function trapsOnUs(G, dt) {
  const L = G.level; if (!L.traps.length) return; const k = scale(L.mlvl).dmg, { p } = G;
  if (!p.dead && !p.dash) tread(G, p, dt, (h, o) => hurtPlayer(G, { [h.el]: h.hit * k }, { name: h.name, lvl: L.mlvl, def: {}, slow: 0, hazard: true }, { dot: Boolean(h.every), area: true }));
  for (const t of G.pets) if (t.life > 0 && t.kind !== 'drone' && !t.untargetable) tread(G, t, dt, (h) => hurtPet(G, t, { [h.el]: h.hit * k }));
}
/** Every awake monster on the floor, bosses too: what hurts you hurts them. Only a Scorching leader and its own pack are used to the fire it leaves. */
export function trapsOnThem(G, dt) {
  const L = G.level, k = scale(L.mlvl).life, trails = L.areas.filter((a) => a.foe); if (!L.traps.length && !trails.length) return;
  for (const m of L.mons) {
    if (!alive(m) || m.state === 'sleep' || m.state === 'leap' || !m.def.speed) continue;
    G.spot = m; tread(G, m, dt, (h, o) => hurtMonster(G, m, { [h.el]: h.foe * k }, { src: 'env', dot: Boolean(h.every), conducted: true, slow: o.kind === 'ice' ? 1.2 : 0 }));
    m.seared = Math.max(0, (m.seared || 0) - dt); if (m.seared > 0 || !alive(m)) continue;
    const a = trails.find((q) => !(q.src && (q.src === m || (q.src.pack !== undefined && q.src.pack === m.pack))) && Math.hypot(q.x - m.x, q.y - m.y) < q.r + m.r * 0.4);
    if (a) { m.seared = 0.25; hurtMonster(G, m, { [a.el]: a.foe * 0.25 }, { src: 'env', dot: true }); }
  }
}
