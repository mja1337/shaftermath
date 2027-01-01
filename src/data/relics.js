// Things that are used once, from the bag: notes for the Assayer's book, and the form that changes what you do for a living.
import { floorLevel } from './monsters.js';

/** lvl: nothing below this level drops it. floors: about how many floors there are between one and the next, for somebody who clears them. */
export const RELICS = {
  unique: { name: 'Assay Notes: Uniques', kind: 'Notes for the Assayer', color: '#ffb040', lvl: 36, floors: 25, book: true, does: 'Tolliver can show you every unique item there is', flavour: '“Weighed twice, because I did not believe it.”' },
  set: { name: 'Assay Notes: Sets', kind: 'Notes for the Assayer', color: '#3fdc5a', lvl: 40, floors: 40, book: true, does: 'Tolliver can show you every set, and what it does when it is whole', flavour: '“They are lighter together than apart. I have no column for that.”' },
  corker: { name: 'Assay Notes: One of a Kind', kind: 'Notes for the Assayer', color: '#ff7ad9', lvl: 45, floors: 400, book: true, does: 'Tolliver can show you everything there is only one of', flavour: '“I put it on the scales, and the scales apologised.”' },
  transfer: { name: 'Transfer Order', kind: 'Single-Use Form', color: '#8dffd0', lvl: 9, floors: 130, does: 'Changes your class. You keep your level, your gear and your credits, and get every skill and attribute point back', flavour: 'Signed, stamped and undated. The name has been left blank.' },
};
export const NOTES = Object.keys(RELICS).filter((k) => RELICS[k].book);
/** What falls them, and how much likelier than from the leader of a pack. */
const FROM = { champion: 0.25, leader: 1, cutter: 5, boss: 10, vault: 3, chest: 0.4 };
/** What all of that comes to on one floor, counted over many: 2.3 leaders, 5.8 champions, 0.7 of the ones with names, 1.3 hidden or sealed rooms, 1.5 chests, and a boss every sixth floor. */
const FLOOR = 13.4;
export const relicChance = (id, table, lvl) => (lvl >= RELICS[id].lvl && FROM[table] ? FROM[table] / (FLOOR * RELICS[id].floors) : 0);

/** The first floor on a Threat Level where an ordinary monster is of this level, or null if there is none. */
export function firstFloor(lvl, tier, last = 20, from = 1) { if (tier < from) return null; for (let f = 1; f <= last; f++) if (floorLevel(f, tier) >= lvl) return f; return null; }
