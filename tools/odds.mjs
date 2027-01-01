// What the slot machine really pays: node tools/odds.mjs [rare tech %] [full clears]
// Counts drops from whole mines (every floor, every monster, chest and crate), not single rolls.
import { generateFloor, FLOORS } from '../src/game/mapgen.js';
import { spawnFloor } from '../src/game/monsters.js';
import { floorLevel, TIER_NAMES } from '../src/data/monsters.js';
import { rollDrops, tableFor } from '../src/game/loot.js';
import { rollItem, isCorker } from '../src/game/items.js';

const mf = +(process.argv[2] ?? 0), clears = +(process.argv[3] ?? 150);
const KINDS = ['normal', 'magic', 'rare', 'set', 'unique', 'chip'];
const line = (name, n, per) => console.log(name.padEnd(22) + KINDS.map((k) => (n[k] / per).toFixed(2).padStart(9)).join(''));

console.log(`Rare Tech ${mf}%, average items per full clear (${clears} clears)\n${''.padEnd(22)}${KINDS.map((k) => k.padStart(9)).join('')}`);
for (let tier = 1; tier < TIER_NAMES.length; tier++) {
  const n = Object.fromEntries(KINDS.map((k) => [k, 0])); let top = 0;
  for (let i = 0; i < clears; i++) for (let f = 1; f <= FLOORS; f++) {
    const L = generateFloor(f, (i * 31 + f) * 104729), lvl = floorLevel(f, tier); L.born = []; spawnFloor(L, lvl);
    const drops = [...L.mons.flatMap((m) => rollDrops(tableFor(m), m.lvl, { mf })), ...L.objs.flatMap((o) => (o.type === 'chest' || o.type === 'crate' ? rollDrops(o.type, lvl, { mf }) : []))];
    for (const d of drops) if (d.kind === 'item') { n[d.it.chip ? 'chip' : d.it.rarity]++; if (isCorker(d.it)) top++; }
  }
  line(TIER_NAMES[tier], n, clears); console.log(`${''.padEnd(22)}one of a kind: 1 in ${(clears / Math.max(1, top)).toFixed(1)} full clears`);
}
const g = Object.fromEntries(KINDS.map((k) => [k, 0]));
for (let i = 0; i < 40000; i++) { let it = rollItem({ ilvl: 20, type: 'helm', boost: 2, mf: 60 }); if (it.rarity === 'normal') it = rollItem({ ilvl: 20, type: 'helm', rarity: 'magic' }); g[it.rarity]++; }
console.log('\nMr. Finch, 100 spins'); line('', g, 400);
