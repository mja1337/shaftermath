// How the Employee of the Month is chosen, where it waits, and what beating it pays. The numbers and lines are in data/star.js.
import { STAR, TITLE, canHold, powersFor } from '../data/star.js';
import { MONSTERS, ELITE_MODS } from '../data/monsters.js';
import { locals, movers, marks, leaderName, put } from './monsters.js';
import { rollItem } from './items.js';
import { goodChip } from './contract.js';
import { FLOORS } from '../data/depth.js';
import { rng, uid } from '../core/util.js';

/**
 * Gives the job to whatever killed you.
 * @param m the killer @param at { floor, seed, lost } @param old whoever has the job now
 * @returns the new record and what to tell the player, or null if nothing that can hold a job did it (a trap, a barrel)
 */
export function hire(m, { floor: at, seed, lost }, old = null, r = rng) {
  const floor = Math.min(at, FLOORS); // from Overtime it moves up to the last floor above it
  if (!m?.def || !Object.hasOwn(MONSTERS, m.key)) return null;
  const where = `It will be waiting on floor ${floor} next shift.`;
  // It has done this before. It keeps the job and your credits, but it gets no stronger.
  if (old && m.star === old.id) return { star: { ...old, lost: old.lost + lost }, say: `${old.name} is still ${TITLE}. It has added your credits to its collection.` };
  const own = canHold(m.key), key = own ? m.key : r.weighted(locals(floor).filter((k) => canHold(k.key))).key, named = own && (m.elite === 2 || m.star), name = named ? m.name : leaderName(r);
  const mods = own ? m.mods.slice(0, STAR.mods) : [], left = r.shuffle(powersFor(key).filter((k) => !mods.includes(k))), want = m.star ? mods.length : Math.min(STAR.mods, Math.max(marks(m.lvl, floor), mods.length + 1)); let gain = null;
  while (mods.length < want && left.length) mods.push(gain = left.pop());
  const who = own ? (named ? `${name} is now ${TITLE}.` : `The ${m.def.name} that got you is now ${TITLE}. It goes by ${name}.`) : `${m.def.name} does not do awards, so it gave ${TITLE} to ${name}, ${/^[aeiou]/i.test(MONSTERS[key].name) ? 'an' : 'a'} ${MONSTERS[key].name}.`;
  return { star: { id: uid(), key, name, mods, gain, floor, seed, lost: lost + (old?.lost || 0) }, say: `${who}${gain ? ` New power: ${ELITE_MODS[gain].name}.` : ''} ${where}` };
}

/** Puts it to sleep in an ordinary room of a new floor, with a few colleagues. */
export function seat(L, mlvl, s, r = rng) {
  const d = MONSTERS[s.key], rooms = r.shuffle(L.rooms.filter((o) => !['start', 'boss', 'den'].includes(o.role) && !o.quiet)), pack = {};
  for (const o of [...rooms, ...rooms, ...rooms]) {
    const x = r.range(o.x + 1, o.x + o.w - 1), y = r.range(o.y + 1, o.y + o.h - 1), m = put(L, s.key, mlvl, x, y, { elite: 2, mods: s.mods, name: s.name, star: s.id }); if (!m) continue;
    m.pack = pack; const kin = { kin: true, mods: s.mods.filter((k) => ELITE_MODS[k].share).slice(0, 1) };
    for (let i = r.int(...d.pack); i > 0; i--) { const q = put(L, s.key, mlvl, x + r.range(-1.6, 1.6), y + r.range(-1.6, 1.6), kin); if (q) q.pack = pack; }
    return m;
  }
  return null;
}

/** What it drops on top of a leader's loot: a good chip, and an item that is better the deeper it was. */
export function starDrops(lvl, floor, r = rng, cls, threat = 1) {
  const rarity = r.chance(STAR.named[floor] ?? 0) ? (r.chance(0.5) ? 'unique' : 'set') : 'rare';
  return [{ kind: 'item', it: rollItem({ ilvl: lvl + 3, threat, rarity, r, cls }) }, { kind: 'item', it: goodChip(lvl, r) }];
}
