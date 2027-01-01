// What falls out of things. Returns plain descriptions; world.js puts them on the floor.
import { rollItem, rollChip, makeRelic } from './items.js';
import { RELICS, relicChance } from '../data/relics.js';
import { TOP_ITEM } from '../data/overtime.js';
import { rng } from '../core/util.js';

// items: [min, max] guaranteed rolls, chance: extra chance of one item, boost: multiplies the top-tier odds
export const DROP_TABLES = {
  normal: { chance: 0.2, credits: 0.28, stim: 0.07, cell: 0.06, chip: 0.022, misc: 0.02, boost: 1, ilvl: 0 },
  champion: { items: [1, 1], chance: 0.35, credits: 0.7, stim: 0.2, cell: 0.15, chip: 0.08, misc: 0.05, boost: 2, ilvl: 2 },
  leader: { items: [2, 3], credits: 1, stim: 0.4, cell: 0.4, chip: 0.16, misc: 0.1, boost: 2.5, ilvl: 3, min: 'magic' },
  cutter: { items: [4, 4], credits: 1, stim: 1, cell: 1, chip: 1, misc: 0.5, boost: 7, ilvl: 3, min: 'magic', sure: 'rare' },
  boss: { items: [6, 7], credits: 1, stim: 1, cell: 1, chip: 1, chips: 2, misc: 1, boost: 10, ilvl: 3, min: 'magic', sure: 'rare' },
  chest: { items: [2, 3], credits: 0.8, stim: 0.3, cell: 0.3, chip: 0.1, misc: 0.25, boost: 1.4, ilvl: 1 },
  vault: { items: [3, 4], credits: 1, stim: 0.6, cell: 0.6, chip: 0.35, misc: 0.5, boost: 3.5, ilvl: 3, min: 'magic', sure: 'rare' },
  crate: { chance: 0.07, credits: 0.2, stim: 0.05, cell: 0.05, chip: 0.006, misc: 0.02, boost: 1, ilvl: 0 },
};

export const tableFor = (m) => (m.def.boss ? 'boss' : m.def.unique ? 'cutter' : ['normal', 'champion', 'leader'][m.elite]);

/** @param o what luck they have, cls: whose loot it is, and threat: on which Threat Level, see rollItem, and skip: paperwork they have no more use for. In co-op everybody rolls their own. */
export function rollDrops(table, lvl, { mf = 0, cf = 0, mult = 1, more = 0, r = rng, cls, threat = 1, skip = [] } = {}) {
  const t = DROP_TABLES[table], out = [], ilvl = Math.min(TOP_ITEM, lvl + t.ilvl);
  let n = t.items ? r.int(...t.items) : 0;
  if (t.chance && r.chance(t.chance)) n++;
  n = Math.round(n * mult) + more;
  for (let i = 0; i < n; i++) {
    let it = i === 0 && t.sure && !r.chance(0.25) ? rollItem({ ilvl, threat, mf, boost: t.boost, r, cls, rarity: r.chance(t.boost / 60) ? undefined : t.sure }) : rollItem({ ilvl, threat, mf, boost: t.boost, r, cls });
    if (t.min && it.rarity === 'normal' && r.chance(0.7)) it = rollItem({ ilvl, threat, r, cls, rarity: t.min });
    out.push({ kind: 'item', it });
  }
  for (let i = 0; i < (t.chips || 1); i++) if (r.chance(t.chip)) out.push({ kind: 'item', it: rollChip(ilvl, r) });
  if (r.chance(t.credits)) out.push({ kind: 'credits', n: Math.round((4 + lvl * 3.2) * r.range(0.6, 1.5) * (t.items ? 2.2 : 1) * (1 + cf / 100)) });
  if (r.chance(t.stim)) out.push({ kind: 'stim', n: 1 });
  if (r.chance(t.cell)) out.push({ kind: 'cell', n: 1 });
  if (r.chance(t.misc)) out.push({ kind: r.chance(0.6) ? 'scan' : 'beacon', n: 1 });
  for (const id in RELICS) { const p = skip.includes(id) ? 0 : relicChance(id, table, lvl); if (p && rng.chance(p)) out.push({ kind: 'item', it: makeRelic(id) }); } // dice of their own, so the same seed still drops the same things
  return out;
}
