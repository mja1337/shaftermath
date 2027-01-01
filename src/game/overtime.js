// How a floor of Overtime works: its quota, the way down, and the pay. The numbers are in data/overtime.js.
// L.quota is there until it is met: n, how many monsters count towards it, need, how many of them have to go, and boss, if it is only the one who runs the pit.
// Monsters that count are marked `quota`, so everyone in the game can work out what is left from the monsters they can see.
import { OVER, TOP_ITEM, STAND_IN } from '../data/overtime.js';
import { nth, bossOf } from '../data/depth.js';
import { rollItem } from './items.js';
import { goodChip } from './contract.js';
import { rng } from '../core/util.js';

/** Sets the quota on a fresh floor, or opens the way down if it was met before. Whatever is walled in does not count. */
export function setQuota(L, met) {
  if (L.floor <= met) { openShaft(L); return; }
  const boss = L.mons.filter((m) => m.def.boss), due = boss.length ? boss : L.mons.filter((m) => !m.vault); for (const m of due) m.quota = true;
  L.quota = { n: due.length, need: boss.length || Math.ceil(due.length * OVER.quota), boss: Boolean(boss.length) };
}
/** How many more have to go. */
export const owing = (L) => (L.quota ? Math.max(0, L.quota.need - L.quota.n + L.mons.filter((m) => m.quota && m.life > 0).length) : 0);
/** The sealed shaft becomes a way down. */
export function openShaft(L) { const o = L.objs.find((q) => q.type === 'sealed'); if (o) { o.type = 'down'; L.exit = { x: o.x, y: o.y + 1 }; L.mapDirty = true; } return o || null; }

/** What finishing a floor pays each player: an item, credits, and a good chip every other floor. */
export function overPay(n, lvl, r = rng, cls, threat = 1) {
  const rarity = r.chance(Math.min(0.6, 0.12 + n * 0.04)) ? (r.chance(0.5) ? 'unique' : 'set') : 'rare', cash = Math.round((60 + lvl * 9) * r.range(0.9, 1.1));
  return [{ kind: 'item', it: rollItem({ ilvl: Math.min(TOP_ITEM, lvl + 3), threat, rarity, r, cls }) }, ...(n % 2 ? [] : [{ kind: 'item', it: goodChip(lvl, r) }]), ...[1, 2, 3].map(() => ({ kind: 'credits', n: cash }))];
}
/** What the list under the map says. */
export function overLine(L) {
  const n = nth(L.floor), left = owing(L);
  return `Overtime ${n} · ${!L.quota ? 'The shaft is open' : L.quota.boss ? `Kill ${STAND_IN[bossOf(L.floor)]?.replace('The', 'the') || 'the boss'}` : `Quota: ${left} to go`}`;
}
