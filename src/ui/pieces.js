// Which pieces of a set you own, and where each one is: worn, in your bag, in which tab of the stash.
import { SLOTS } from '../data/bases.js';
import { SET } from '../data/named.js';
import { tabsOf } from '../core/save.js';
import { tabCalled } from '../game/tray.js';

/** Everything you own that could be part of a set, as [item, where it is, whether you wear it]. */
function* mine(hero) {
  for (const s of SLOTS) if (hero.equip[s]) yield [hero.equip[s], 'worn', true];
  for (const it of Object.values(hero.alt || {})) if (it) yield [it, 'with your other weapons'];
  if (hero.held) yield [hero.held, 'in your hand']; for (const e of hero.inv.items) yield [e.it, 'in your bag'];
  const tabs = tabsOf(hero); for (const [i, g] of tabs.entries()) for (const e of g.items) yield [e.it, tabs.length > 1 ? `in ${tabCalled(g, i)}` : 'in your stash'];
  for (const c of [...(hero.run?.corpses || []), ...(hero.away || [])]) for (const it of Object.values(c.items || {})) if (it) yield [it, 'on your body'];
}
/** Every set you own something of: { set: Map of piece to [{ at, on }] }. Nothing counts before it is scanned. */
export function piecesOf(hero) {
  const all = {}; for (const [it, at, on = false] of mine(hero)) if (it.set && it.known && SET[it.set]) { const m = (all[it.set] ||= new Map()); if (!m.has(it.piece)) m.set(it.piece, []); m.get(it.piece).push({ at, on }); } return all;
}
/** For an item card: where a piece is, in a few words, and whether you wear it. Worn comes first. */
export function placesOf(hero, id) { const out = {}; for (const [piece, l] of piecesOf(hero)[id] || []) out[piece] = { on: l.some((q) => q.on), at: [...new Set([...l].sort((a, b) => b.on - a.on).map((q) => q.at))].join(', ') }; return out; }
/** How many different pieces there are of what you own, as '2/4', or nothing while it is the only one. @param all from piecesOf */
export const kin = (all, it) => { const n = it?.known && it.set ? all[it.set]?.size || 0 : 0; return n > 1 ? `${n}/${SET[it.set].pieces.length}` : ''; };
/** Said when you find another piece of something: which set it is, and where the rest lies. */
export function joins(hero, it) {
  if (!it?.set || !it.known) return ''; const s = SET[it.set], at = placesOf(hero, it.set), rest = s.pieces.filter((p) => p.id !== it.piece && at[p.id]); if (!rest.length) return '';
  const where = [...new Set(rest.flatMap((p) => at[p.id].at.split(', ')))]; return `${s.name}: you have ${rest.length + 1} of ${s.pieces.length}. ${rest.length > 1 ? 'The others are' : 'The other one is'} ${where.length > 1 ? `${where.slice(0, -1).join(', ')} and ${where.at(-1)}` : where[0]}`;
}
