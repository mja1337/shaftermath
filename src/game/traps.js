// Ground that hurts: burning vents, spikes and coolant leaks, in the waterworks live cables and steam, and in Head Office shredders. They hurt anyone, so a pack can be led through them.
// In co-op each player's own browser decides what a hazard does to them and their machines. The host's decides for monsters.
import { hurtPlayer, hurtPet, hurtMonster, alive } from './combat.js';
import { LURE, scale } from '../data/monsters.js';
import { MAX_LEVEL } from '../data/classes.js';
import { wetAt } from './water.js';
import { working } from './office.js';
import { burst, float, smoke } from './fx.js';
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
/** What a live cable and steam do to one of an Engineer's machines, as a share of the life it can have: each strike of a cable, each lick of steam from a vent (about six to a burst), and each second in any other steam. stop: seconds a shock stops it for. Drones are no safer for flying. */
export const RUIN = { live: 0.35, steam: 0.07, loose: 0.24, stop: 1.2 };
/** A Siege Walker standing still in water lets it in. after: seconds until it starts to tell. rate: the share of its life that goes each second then. dry: how much faster it runs out again once it moves or is on dry ground. */
export const SEEP = { after: 4, rate: 0.03, dry: 3 };
export function seep(G, t, still, dt) {
  const wet = still && wetAt(G.level, t.x, t.y); t.soak = wet ? (t.soak || 0) + dt : Math.max(0, (t.soak || 0) - dt * SEEP.dry); if (!wet || t.soak < SEEP.after) { if (!t.soak) t.leak = false; return; }
  t.life -= t.maxLife * SEEP.rate * dt * (1 - (G.S.knack?.ghost || 0) / 100); G.p.leaked = G.time; if (!t.leak) { t.leak = true; float(G, t.x, t.y - 0.4, 'Taking in water', '#9fd8ff', 13); sfx('slosh', undefined, 0.6, t); }
  if ((t.drip = (t.drip || 0) - dt) <= 0) { t.drip = 0.5; burst(G, t.x, t.y, '#bfe6f2', 4, { z: 12, speed: 1.2 }); smoke(G, t.x, t.y, 1, '#6a7278'); }
}
/** Water in the works, or worse. */
export function ruin(G, t, el, share) {
  hurtPet(G, t, { [el]: (t.maxLife * share) / LURE.hurt }); if (el === 'volt') { if (G.level.fuse > 0) return; t.cd = Math.max(t.cd, RUIN.stop); } if (G.time - (t.ruinT ?? -9) < 1.4) return; t.ruinT = G.time; G.p.ruined = G.time;
  float(G, t.x, t.y - 0.4, el === 'volt' ? 'Shorted' : 'Scalded', el === 'volt' ? '#9fd8ff' : '#dfeef0', 13); smoke(G, t.x, t.y, 2, '#5a6064'); burst(G, t.x, t.y, el === 'volt' ? '#9fd8ff' : '#e8f4f2', 10, { glow: el === 'volt', z: 14, speed: 3 }); sfx(el === 'volt' ? 'zap' : 'steam', undefined, 0.7, t);
}
/** Those with works in them, which an Engineer can switch off for good. Nobody has found the switch on a fire. */
export const SWITCHES = ['spikes', 'live', 'steam', 'shredder'];
/** How long that takes, in seconds, and how far from its edge you can stand. */
export const FIX = 1.1, REACH = 0.9;
export const canDisarm = (G, o) => G.hero.cls === 'engineer' && !G.level.arena && !G.level.town && !o.off && SWITCHES.includes(o.kind);
/** Gets the tools out. The rest happens in updatePlayer, which stops it if you walk off or attack. */
export function disarm(G, o) {
  const { p } = G; if (!canDisarm(G, o) || p.act?.fix || (p.act && !p.act.fired)) return; sfx('ratchet', undefined, 1, o);
  p.act = { id: 'fix', t: 0, dur: FIX, fireAt: FIX - 0.02, look: 'cast', fix: o, fire: () => { if (o.off) return; G.party?.wire('off', G.level.traps.indexOf(o)); switchOff(G, o); const n = G.hero.level < MAX_LEVEL && G.learn(FIX_XP * scale(G.level.mlvl).xp, G.level.mlvl); if (n) float(G, o.x, o.y - 0.5, `+${n} XP`, '#7dffb0', 13); } };
}
/** What a trap made safe is worth to the Engineer who did it, at level 1: about one ordinary monster. */
export const FIX_XP = 8;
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
  for (const t of G.pets) if (t.life > 0 && !t.untargetable) tread(G, t, dt, (h, o) => { if (RUIN[o.kind]) ruin(G, t, h.el, RUIN[o.kind]); else if (t.kind !== 'drone') hurtPet(G, t, { [h.el]: h.hit * k }); });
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
