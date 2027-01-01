// Mr. Finch's crates. There are three things in every crate, and you keep one of them.
import { rollItem, baseOf } from './items.js';

export const CRATE = { items: 3, mf: 60, boost: 2 };
/** What is in a crate. It is decided, and saved, before the reels start to turn: closing the game does not turn them again. */
export const openCrate = (level, type, cls, threat = 1) => ({
  type, items: Array.from({ length: CRATE.items }, () => { const it = rollItem({ ilvl: level + 3, threat, type, cls, boost: CRATE.boost, mf: CRATE.mf }); return Object.assign(it.rarity === 'normal' ? rollItem({ ilvl: level + 3, threat, type, cls, rarity: 'magic' }) : it, { known: true }); }),
});
/** An open crate from a save, or nothing if this version of the game cannot read it. */
export const cleanCrate = (c) => { const items = Array.isArray(c?.items) ? c.items.filter((it) => it && baseOf(it)).slice(0, CRATE.items) : []; return items.length ? { type: baseOf(items[0]).type, items } : null; };
